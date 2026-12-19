import { z } from "zod";
import type { EmployeeBrain } from "@/agents/brains/brain";
import { recorderFor, requireEngineAccess, type EngineAccess } from "@/agents/engine/access";
import { chatCapabilities, missingPart } from "@/agents/engine/capabilities";
import { buildConversationWindow } from "@/agents/engine/context";
import { listMessages, loadHistory, openConversation, saveEmployeeMessage, saveUserMessage } from "@/agents/engine/conversation-store";
import { loadEmployee, toolsFor, type LoadedEmployee } from "@/agents/engine/employee-directory";
import { runEmployeeTurn, type EngineEvent, type TurnInput } from "@/agents/engine/employee-engine";
import { buildEmployeeSystemPrompt, requiresModel } from "@/agents/engine/identity";
import { engineError, engineStream } from "@/agents/engine/responses";
import { runSkillTool } from "@/agents/engine/skill-run";
import { AIProviderError } from "@/agents/providers/errors";
import { createModelProvider } from "@/agents/providers/model-router";
import { AIUI_VERSION, partSchema } from "@/features/interactive-ui/contracts";
import { snapshotSchema, todayInBrazil } from "@/features/finance/finance-snapshot";
import { missingRequirement, skillMessage, skillsOf, unavailableReason, type Skill, type SkillValues } from "@/features/skills/registry";
import { rateLimit } from "@/lib/rate-limit";

/** Consultas, arquivos e streaming na mesma requisição. */
export const maxDuration = 120;

const MAX_BODY = 2_000_000;
const inputSchema = z.object({
  message: z.string().trim().max(4_000).default(""),
  /** Habilidade escolhida na tela. O servidor confere se ela é deste funcionário e se pode ser executada. */
  skill: z.object({ id: z.string().max(60), values: z.record(z.string().max(40), z.string().max(20_000)).default({}) }).optional(),
  channel: z.enum(["direct", "team"]).default("direct"),
  /** Só no modo local, em que os dados e o histórico vivem no navegador. No conectado são ignorados. */
  history: z.array(z.object({ from: z.enum(["user", "employee"]), text: z.string().max(40_000) })).max(60).default([]),
  snapshot: snapshotSchema.optional(),
}).refine((input) => Boolean(input.message || input.skill));
type ChatInput = z.infer<typeof inputSchema>;
type Context = { params: Promise<{ id: string }> };
type Employee = LoadedEmployee & { brain: EmployeeBrain };

const problem = (status: number, code: string, error: string) => Response.json({ code, error }, { status, headers: { "Cache-Control": "private, no-store" } });

export async function POST(request: Request, { params }: Context) {
  try {
    const access = await requireEngineAccess({ write: true });
    const raw = await request.text();
    if (raw.length > MAX_BODY) return problem(413, "invalid_input", "Dados demais para uma mensagem.");
    const input = inputSchema.parse(JSON.parse(raw));
    const employee = await loadEmployee(access, (await params).id);
    if (!employee) return problem(404, "not_found", "Funcionário não encontrado na sua empresa.");
    const { brain } = employee;
    const skill = input.skill && skillsOf(brain?.key).find((item) => item.id === input.skill!.id && item.stage === "active");
    if (input.skill && !skill) return problem(400, "invalid_input", "Esta habilidade não está disponível para este funcionário.");

    const capabilities = await chatCapabilities(access);
    if (!skill && !capabilities.ai) {
      if (requiresModel(brain)) throw new AIProviderError("not_configured");
      return Response.json({ fallback: true }, { status: 503 });
    }
    if (!brain) return Response.json({ fallback: true }, { status: 503 });
    if (!rateLimit(`employee-chat:${access.actor}:${employee.id}`, 30).allowed) return problem(429, "rate_limited", "Muitas mensagens. Aguarde um minuto.");
    // No modo local a empresa só existe no navegador.
    const identity: Employee = { ...employee, brain, organization: employee.organization ?? { name: input.snapshot?.company } };
    return await reply(request, access, identity, input, skill, capabilities);
  } catch (error) {
    return engineError(error);
  }
}

async function reply(request: Request, access: EngineAccess, employee: Employee, input: ChatInput, skill: Skill | undefined, capabilities: Awaited<ReturnType<typeof chatCapabilities>>) {
  const abort = new AbortController();
  if (request.signal.aborted) abort.abort();
  request.signal.addEventListener("abort", () => abort.abort(), { once: true });

  const values = skill ? cleanValues(skill, input.skill!.values) : {};
  const missing = skill && missingRequirement(skill, capabilities);
  const absent = missing ? [] : skill?.form?.filter((field) => field.required && !values[field.name]);
  if (absent?.length) return problem(400, "invalid_input", `Faltou informar: ${absent.map((field) => field.label.toLowerCase()).join(", ")}.`);
  const message = skill ? skillMessage(skill, values) : input.message;

  const conversationId = access.mode === "connected" ? await openConversation(access, employee, input.channel) : "";
  const history = access.mode === "connected" ? await loadHistory(access, conversationId) : input.history;
  // Gravada antes de executar: se algo falhar, o que o gestor escreveu não se perde.
  if (access.mode === "connected") await saveUserMessage(access, conversationId, message);

  const tools = await toolsFor(access, employee, input.snapshot, { conversationId: conversationId || undefined, signal: abort.signal });
  const provider = capabilities.ai ? createModelProvider("chat") : undefined;
  const turn: TurnInput | undefined = provider && {
    provider, tools,
    system: buildEmployeeSystemPrompt({ identity: employee, organization: employee.organization, today: todayInBrazil(), tools, channel: input.channel, capabilities, guidance: skill?.guidance }),
    messages: buildConversationWindow(history, message),
    recorder: recorderFor(access, { operation: "chat", route: "chat", employeeId: employee.id, conversationId: conversationId || undefined }),
    reasoningEffort: "low", safetyIdentifier: access.actor, signal: abort.signal,
  };
  return engineStream(eventsFor(), abort, async (done) => access.mode === "connected"
    ? saveEmployeeMessage(access, conversationId, employee.id, done.text, {
        engine: { provider: provider?.key ?? "none", model: provider?.model ?? "none", tools: done.tools, truncated: done.truncated, ...(skill && { skill: skill.id }) },
        activities: done.activities, aiui: AIUI_VERSION, parts: done.parts.slice(0, 24),
      })
    : undefined);

  async function* eventsFor(): AsyncGenerator<EngineEvent> {
    if (skill && missing) {
      const text = unavailableReason(skill, missing);
      yield { type: "delta", text };
      yield { type: "part", part: partSchema.parse(await missingPart(access, missing)) };
      yield { type: "done", text, truncated: false, tools: [] };
      return;
    }
    if (skill?.tool) {
      const tool = tools.find((item) => item.name === skill.tool);
      if (tool) { yield* runSkillTool({ tool, turn, values: Object.fromEntries((skill.form ?? []).map((field) => [field.name, values[field.name] || null])) }); return; }
      const text = `Não executei "${skill.title}": ${employee.name} está sem permissão para os dados que ela usa. Revise em Configurações, Autonomia e permissões.`;
      yield { type: "delta", text };
      yield { type: "done", text, truncated: false, tools: [] };
      return;
    }
    if (!turn) throw new AIProviderError("not_configured");
    yield* runEmployeeTurn(turn);
  }
}

/** Só os campos que a habilidade declara, sem espaços sobrando e com quebra de linha única. */
const cleanValues = (skill: Skill, values: SkillValues): SkillValues =>
  Object.fromEntries((skill.form ?? []).map((field) => [field.name, (values[field.name] ?? "").replace(/\r\n?/g, "\n").trim()]));

/** Histórico do próprio usuário. `stored: false` quando ele vive só no navegador. */
export async function GET(_request: Request, { params }: Context) {
  try {
    const access = await requireEngineAccess({ write: false });
    const employee = await loadEmployee(access, (await params).id);
    if (!employee) return problem(404, "not_found", "Funcionário não encontrado na sua empresa.");
    const stored = access.mode === "connected" && Boolean(employee.brain);
    return Response.json({ stored, messages: stored ? await listMessages(access, employee.id) : [] }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return engineError(error);
  }
}
