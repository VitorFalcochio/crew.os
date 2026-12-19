/**
 * Afterme Engine: um turno de conversa de um funcionário digital.
 * Chama o modelo, executa as consultas que ele pedir, devolve o texto em partes e registra cada
 * chamada ao provedor. Não conhece provedor, banco, HTTP nem funcionário específico.
 */
import { z } from "zod";
import type { AIProvider, ModelMessage, ModelToolCall, StreamTurnInput, TokenUsage } from "../core/contracts";
import { AIProviderError, toAIProviderError } from "../providers/errors";
import type { ChatTool, DeliveryEvent } from "./contracts";
import { executeTool, type ToolRun } from "./run-tool";
import type { UsageRecorder } from "./usage-recorder";

export const MAX_TOOL_ROUNDS = 4;
/** Um documento ou planilha inteira vem nos parâmetros de uma chamada; com pouco espaço ela chegaria cortada. */
const MAX_OUTPUT_TOKENS = 10_000;

export type EngineEvent =
  | { type: "delta"; text: string }
  | DeliveryEvent
  | { type: "done"; text: string; truncated: boolean; tools: string[] };

export interface TurnInput {
  provider: AIProvider;
  system: string;
  messages: ModelMessage[];
  tools: ChatTool[];
  recorder: UsageRecorder;
  reasoningEffort?: StreamTurnInput["reasoningEffort"];
  safetyIdentifier?: string;
  signal?: AbortSignal;
}

const parameters = (schema: z.ZodType) => {
  const json = z.toJSONSchema(schema) as Record<string, unknown>;
  delete json.$schema;
  return json;
};

async function* runCall(call: ModelToolCall, tools: ChatTool[]): AsyncGenerator<DeliveryEvent, ToolRun> {
  const refused = (erro: string): ToolRun => ({ ok: false, headline: "", content: JSON.stringify({ erro }) });
  const tool = tools.find((item) => item.name === call.name);
  if (!tool) return refused("Ferramenta inexistente ou sem permissão.");
  let input: unknown;
  try {
    input = tool.schema.parse(JSON.parse(call.arguments || "{}"));
  } catch {
    return refused("Parâmetros inválidos. Confira os campos e tente de novo.");
  }
  return yield* executeTool(tool, input);
}

export async function* runEmployeeTurn(input: TurnInput): AsyncGenerator<EngineEvent> {
  const messages = [...input.messages];
  const definitions = input.tools.map((tool) => ({ name: tool.name, description: tool.description, parameters: parameters(tool.schema) }));
  const used = new Set<string>();
  let answer = "";

  for (let round = 0; ; round += 1) {
    const last = round === MAX_TOOL_ROUNDS;
    const run = await input.recorder.start({ provider: input.provider.key, model: input.provider.model });
    const calls: ModelToolCall[] = [];
    let text = "";
    let usage: TokenUsage | undefined;
    let providerRequestId: string | undefined;
    let settled = false;
    let truncated = false;
    let providerState: unknown;
    try {
      const stream = input.provider.streamTurn({ system: input.system, messages, tools: definitions, toolChoice: last ? "none" : "auto", maxOutputTokens: MAX_OUTPUT_TOKENS, reasoningEffort: input.reasoningEffort, safetyIdentifier: input.safetyIdentifier, signal: input.signal });
      for await (const event of stream) {
        if (event.type === "text") {
          // Texto antes e depois de uma consulta são parágrafos diferentes.
          const delta = !text && answer ? `\n\n${event.delta}` : event.delta;
          text += event.delta;
          answer += delta;
          yield { type: "delta", text: delta };
        } else if (event.type === "tool_call") calls.push(event.call);
        else {
          usage = event.usage;
          providerRequestId = event.providerRequestId;
          truncated = event.truncated;
          providerState = event.providerState;
        }
      }
      if ((!calls.length || truncated) && !answer.trim()) throw new AIProviderError("invalid_response", "resposta sem texto");
      settled = true;
      await run.finish({ status: "succeeded", usage, providerRequestId });
    } catch (error) {
      settled = true;
      const failure = toAIProviderError(error, input.signal);
      await run.finish({ status: "failed", usage, providerRequestId, errorCode: failure.code });
      throw failure;
    } finally {
      // Quem consome parou no meio (aba fechada): o gasto parcial continua registrado.
      if (!settled) await run.finish({ status: "failed", usage, providerRequestId, errorCode: "aborted" });
    }

    if (!calls.length || truncated || last) {
      yield { type: "done", text: answer.trim(), truncated, tools: [...used] };
      return;
    }
    messages.push({ role: "tool_request", content: text, calls, providerState });
    for (const call of calls) {
      used.add(call.name);
      const { content } = yield* runCall(call, input.tools);
      messages.push({ role: "tool_result", callId: call.id, content });
    }
  }
}
