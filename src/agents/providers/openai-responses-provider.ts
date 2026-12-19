import "server-only";
import { z } from "zod";
import type { AIProvider, GenerateImageInput, GenerateImageResult, GenerateTextInput, GenerateTextResult, ModelMessage, ModelStreamEvent, RunInfo, StreamTurnInput, StructuredInput } from "../core/contracts";
import { AIProviderError, toAIProviderError, type AIErrorCode } from "./errors";

interface OutputItem { type?: string; call_id?: string; name?: string; arguments?: string; content?: Array<{ type?: string; text?: string }> }
interface ResponsesPayload {
  id?: string; output_text?: string; output?: OutputItem[];
  usage?: { input_tokens?: number; output_tokens?: number; input_tokens_details?: { cached_tokens?: number }; output_tokens_details?: { reasoning_tokens?: number } };
  error?: { message?: string; code?: string | null; type?: string } | null;
  incomplete_details?: { reason?: string } | null;
}
interface StreamPayload { type?: string; delta?: string; item?: OutputItem; response?: ResponsesPayload; code?: string | null; message?: string }

const MAX_ATTEMPTS = 3;
/** Tempo máximo de uma chamada inteira, incluindo o streaming. */
const REQUEST_TIMEOUT_MS = 100_000;

function extractText(payload: ResponsesPayload) {
  if (payload.output_text) return payload.output_text;
  return payload.output?.flatMap((item) => item.content ?? []).filter((item) => item.type === "output_text").map((item) => item.text ?? "").join("") ?? "";
}

function runInfo(payload: ResponsesPayload): RunInfo {
  const usage = payload.usage;
  return {
    usage: usage ? {
      input: usage.input_tokens ?? 0, output: usage.output_tokens ?? 0,
      ...(usage.input_tokens_details?.cached_tokens !== undefined && { cachedInput: usage.input_tokens_details.cached_tokens }),
      ...(usage.output_tokens_details?.reasoning_tokens !== undefined && { reasoning: usage.output_tokens_details.reasoning_tokens }),
    } : undefined,
    providerRequestId: payload.id,
  };
}

function errorCode(status: number, code?: string | null): AIErrorCode {
  if (code === "insufficient_quota" || code === "billing_hard_limit_reached") return "quota";
  if (code === "context_length_exceeded") return "context_length";
  if (code === "model_not_found") return "model_not_found";
  if (code === "rate_limit_exceeded") return "rate_limited";
  if (status === 401 || status === 403) return "authentication";
  if (status === 404) return "model_not_found";
  if (status === 429) return "rate_limited";
  if (status === 408) return "timeout";
  if (status >= 400 && status < 500) return "invalid_request";
  return "unavailable";
}

/** Modelos com raciocínio aceitam `reasoning`; os demais devolvem 400 se o campo for enviado. */
const supportsReasoning = (model: string) => /^(gpt-([5-9]|\d{2})|o\d)/.test(model) && !model.includes("chat");

function toInput(messages: ModelMessage[]): unknown[] {
  return messages.flatMap<unknown>((message) => {
    if (message.role === "tool_result") return [{ type: "function_call_output", call_id: message.callId, output: message.content }];
    // Com store:false, os itens de raciocínio cifrados precisam voltar junto com as chamadas.
    if (message.role === "tool_request") {
      if (Array.isArray(message.providerState)) return message.providerState;
      return [
        ...(message.content ? [{ role: "assistant", content: message.content }] : []),
        ...message.calls.map((call) => ({ type: "function_call", call_id: call.id, name: call.name, arguments: call.arguments })),
      ];
    }
    return [{ role: message.role, content: message.content }];
  });
}

/** Lê um corpo text/event-stream e devolve cada evento JSON. */
async function* readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<StreamPayload> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = done ? "" : blocks.pop() ?? "";
      for (const block of blocks) {
        const data = block.split(/\r?\n/).filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trimStart()).join("\n");
        if (data && data !== "[DONE]") yield JSON.parse(data) as StreamPayload;
      }
      if (done) return;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

export class OpenAIResponsesProvider implements AIProvider {
  readonly key = "openai";
  constructor(readonly model: string, private readonly apiKey = process.env.OPENAI_API_KEY, private readonly fetcher: typeof fetch = fetch, private readonly baseUrl = process.env.OPENAI_BASE_URL || "https://api.openai.com/v1") {}

  /** Abre a chamada, repetindo falhas passageiras. Só repete antes de qualquer conteúdo chegar. */
  private async open(body: Record<string, unknown>, signal: AbortSignal, endpoint: "responses" | "images/generations" = "responses"): Promise<Response> {
    if (!this.apiKey) throw new AIProviderError("not_configured");
    for (let attempt = 1; ; attempt += 1) {
      let failure: AIProviderError;
      let wait = 400 * 2 ** (attempt - 1);
      try {
        const response = await this.fetcher(`${this.baseUrl.replace(/\/$/, "")}/${endpoint}`, { method: "POST", signal, headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json" }, body: JSON.stringify({ model: this.model, ...(endpoint === "responses" && { store: false }), ...body }) });
        if (response.ok) return response;
        const payload = await response.json().catch(() => ({})) as ResponsesPayload;
        failure = new AIProviderError(errorCode(response.status, payload.error?.code), `HTTP ${response.status} ${payload.error?.code ?? ""} ${payload.error?.message ?? ""}`.trim());
        wait = Math.min(5_000, Math.max(wait, (Number(response.headers.get("retry-after")) || 0) * 1_000));
      } catch (error) {
        failure = toAIProviderError(error, signal);
      }
      if (!failure.retryable || failure.code === "timeout" || attempt >= MAX_ATTEMPTS) throw failure;
      await new Promise((resolve) => setTimeout(resolve, wait));
      if (signal.aborted) throw toAIProviderError(undefined, signal);
    }
  }

  private signal(signal?: AbortSignal) {
    const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
    return signal ? AbortSignal.any([signal, timeout]) : timeout;
  }

  private tuning(input: Pick<GenerateTextInput, "reasoningEffort" | "safetyIdentifier">, format?: Record<string, unknown>) {
    const reasoning = supportsReasoning(this.model);
    return {
      ...(reasoning ? { reasoning: { effort: input.reasoningEffort ?? "low" } } : {}),
      ...(reasoning || format ? { text: { ...(format ? { format } : {}), ...(reasoning ? { verbosity: "low" } : {}) } } : {}),
      ...(input.safetyIdentifier ? { safety_identifier: input.safetyIdentifier } : {}),
    };
  }

  private async request(body: Record<string, unknown>, input: GenerateTextInput) {
    const signal = this.signal(input.signal);
    try {
      const payload = await (await this.open(body, signal)).json() as ResponsesPayload;
      input.onRun?.(runInfo(payload));
      return payload;
    } catch (error) {
      throw toAIProviderError(error, signal);
    }
  }

  async generateText(input: GenerateTextInput): Promise<GenerateTextResult> {
    const payload = await this.request({ instructions: input.system, input: input.prompt, max_output_tokens: input.maxOutputTokens ?? 1600, ...this.tuning(input) }, input);
    return { text: extractText(payload), ...runInfo(payload) };
  }

  async generateStructured<T>(input: StructuredInput<T>): Promise<T> {
    const format = { type: "json_schema", name: input.schemaName ?? "crewos_result", strict: true, schema: z.toJSONSchema(input.schema) };
    const payload = await this.request({ instructions: input.system, input: input.prompt, max_output_tokens: input.maxOutputTokens ?? 2200, ...this.tuning(input, format) }, input);
    try {
      return input.schema.parse(JSON.parse(extractText(payload)));
    } catch (error) {
      throw toAIProviderError(error);
    }
  }

  async generateImage(input: GenerateImageInput): Promise<GenerateImageResult> {
    const signal = this.signal(input.signal);
    try {
      const response = await this.open({ prompt: input.prompt, size: input.size, n: 1, ...(input.safetyIdentifier && { user: input.safetyIdentifier }) }, signal, "images/generations");
      const payload = await response.json() as { data?: { b64_json?: string }[]; usage?: { input_tokens?: number; output_tokens?: number } };
      const bytes = Buffer.from(payload.data?.[0]?.b64_json ?? "", "base64");
      if (bytes.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") throw new AIProviderError("invalid_response", "imagem ausente ou fora do formato PNG");
      return { bytes, usage: payload.usage && { input: payload.usage.input_tokens ?? 0, output: payload.usage.output_tokens ?? 0 } };
    } catch (error) {
      throw toAIProviderError(error, signal);
    }
  }

  async *streamTurn(input: StreamTurnInput): AsyncGenerator<ModelStreamEvent> {
    const signal = this.signal(input.signal);
    try {
      const response = await this.open({
        stream: true, instructions: input.system, input: toInput(input.messages), max_output_tokens: input.maxOutputTokens ?? 4000,
        ...(input.tools?.length ? { tools: input.tools.map((tool) => ({ type: "function", ...tool, strict: true })), tool_choice: input.toolChoice ?? "auto" } : {}),
        ...(supportsReasoning(this.model) ? { include: ["reasoning.encrypted_content"] } : {}),
        ...this.tuning(input),
      }, signal);
      if (!response.body) throw new AIProviderError("invalid_response", "corpo vazio");
      for await (const event of readEvents(response.body)) {
        if (event.type === "response.output_text.delta" || event.type === "response.refusal.delta") {
          if (event.delta) yield { type: "text", delta: event.delta };
        } else if (event.type === "response.output_item.done" && event.item?.type === "function_call") {
          yield { type: "tool_call", call: { id: event.item.call_id ?? "", name: event.item.name ?? "", arguments: event.item.arguments ?? "{}" } };
        } else if (event.type === "response.completed" || event.type === "response.incomplete") {
          const payload = event.response ?? {};
          yield { type: "completed", ...runInfo(payload), truncated: event.type === "response.incomplete", providerState: payload.output };
          return;
        } else if (event.type === "response.failed" || event.type === "error") {
          const code = event.response?.error?.code ?? event.code;
          throw new AIProviderError(errorCode(500, code), `${code ?? ""} ${event.response?.error?.message ?? event.message ?? ""}`.trim());
        }
      }
      // A conexão caiu antes do fim: a resposta está incompleta e não pode passar por inteira.
      throw new AIProviderError("unavailable", "stream encerrado sem response.completed");
    } catch (error) {
      throw toAIProviderError(error, signal);
    }
  }
}
