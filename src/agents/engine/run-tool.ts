/**
 * Executa uma ferramenta e conta o que acontece: a atividade começa junto com a execução e só muda de
 * estado com o resultado. É o único lugar que cria atividades.
 */
import { partSchema } from "@/features/interactive-ui/contracts";
import type { ChatActivity } from "@/features/conversation/activity";
import { ToolDelivery, ToolInputError, type ChatTool, type DeliveryEvent, type ToolProgress } from "./contracts";

const OUTPUT_LIMIT = 30_000;

export interface ToolRun {
  /** JSON lido pelo modelo. */
  content: string;
  ok: boolean;
  /** Frase exata sobre o resultado, para quando não há modelo. */
  headline: string;
}

export async function* executeTool(tool: ChatTool, input: unknown): AsyncGenerator<DeliveryEvent, ToolRun> {
  const queue: DeliveryEvent[] = [];
  let wake = () => {};
  const emit = (activity: ChatActivity) => { queue.push({ type: "activity", activity }); wake(); };

  async function track<T>(label: string, run: () => Promise<T> | T, settle: (value: T) => Partial<ChatActivity>): Promise<T> {
    const id = crypto.randomUUID();
    const started = Date.now();
    emit({ id, label, state: "running" });
    try {
      const value = await run();
      emit({ id, label, state: "done", ms: Date.now() - started, ...settle(value) });
      return value;
    } catch (error) {
      emit({ id, label, state: "error", ms: Date.now() - started, detail: error instanceof ToolInputError ? error.message.slice(0, 400) : "Falha ao executar esta etapa." });
      throw error;
    }
  }

  const progress: ToolProgress = { step: (label, run) => track(label, run, () => ({})) };
  let finished = false;
  const work = track(tool.label, () => tool.execute(input, progress), (value) => value instanceof ToolDelivery ? { state: value.state, detail: value.input.detail?.slice(0, 400) } : {})
    .then((value) => ({ ok: true as const, value }), (error: unknown) => ({ ok: false as const, error }))
    .finally(() => { finished = true; wake(); });

  while (!finished || queue.length) {
    const next = queue.shift();
    if (next) { yield next; continue; }
    await new Promise<void>((resolve) => { wake = resolve; });
  }

  const result = await work;
  if (!result.ok) {
    if (result.error instanceof ToolInputError) return { ok: false, headline: result.error.message, content: JSON.stringify({ erro: result.error.message }) };
    console.error(`[engine] ferramenta ${tool.name} falhou`, result.error);
    return {
      ok: false,
      headline: "Não consegui concluir por uma falha no servidor. Tente de novo em instantes.",
      content: JSON.stringify({ erro: "A ferramenta falhou. Diga ao gestor que não foi possível concluir agora; não responda com valores." }),
    };
  }

  const delivery = result.value instanceof ToolDelivery ? result.value : undefined;
  for (const raw of delivery?.parts ?? []) {
    const parsed = partSchema.safeParse(raw);
    // Bloco fora do contrato não some em silêncio: a conversa avisa e o log diz o motivo.
    if (!parsed.success) console.error(`[engine] bloco inválido de ${tool.name}`, parsed.error.issues[0]);
    yield { type: "part", part: parsed.success ? parsed.data : { id: raw.id, state: "error", kind: "text", message: "Não foi possível mostrar uma parte do resultado.", retryable: false } };
  }
  for (const approval of delivery?.approvals ?? []) yield { type: "approval", approval };

  const output = JSON.stringify(delivery ? delivery.input.output : result.value) ?? "null";
  return {
    ok: delivery?.state !== "error",
    headline: delivery?.input.headline ?? "",
    content: output.length > OUTPUT_LIMIT ? JSON.stringify({ erro: "Resultado grande demais. Use filtros mais específicos." }) : output,
  };
}
