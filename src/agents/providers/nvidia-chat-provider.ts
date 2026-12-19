import "server-only";
import { z } from "zod";
import type { AIProvider, GenerateTextInput, GenerateTextResult, ModelMessage, ModelStreamEvent, RunInfo, StreamTurnInput, StructuredInput } from "../core/contracts";
import { AIProviderError, toAIProviderError } from "./errors";
import { NVIDIA_BASE_URL } from "./provider-options";
interface ToolDelta { index?: number; id?: string; function?: { name?: string; arguments?: string } }
interface Payload {
  id?: string;
  choices?: { delta?: { content?: string | null; tool_calls?: ToolDelta[] }; message?: { content?: string | null }; finish_reason?: string | null }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  error?: unknown;
}
const info = (payload: Payload): RunInfo => ({ providerRequestId: payload.id, ...(payload.usage && { usage: { input: payload.usage.prompt_tokens ?? 0, output: payload.usage.completion_tokens ?? 0 } }) });
const messagesFor = (system: string, messages: ModelMessage[]) => [
  { role: "system", content: system },
  ...messages.map((message) => {
    if (message.role === "tool_result") return { role: "tool", tool_call_id: message.callId, content: message.content };
    if (message.role === "tool_request") return { role: "assistant", content: message.content || null, tool_calls: message.calls.map((call) => ({ id: call.id, type: "function", function: { name: call.name, arguments: call.arguments } })) };
    return { role: message.role, content: message.content };
  }),
];

async function* events(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader(); const decoder = new TextDecoder(); let buffer = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
      if (buffer.length > 1_000_000) throw new AIProviderError("invalid_response");
      const blocks = buffer.split(/\r?\n\r?\n/); buffer = done ? "" : blocks.pop() ?? "";
      for (const block of blocks) {
        const data = block.split(/\r?\n/).filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trimStart()).join("\n");
        if (!data) continue;
        if (data === "[DONE]") { yield "done" as const; return; }
        try { yield JSON.parse(data) as Payload; }
        catch (error) { if (error instanceof SyntaxError) throw new AIProviderError("invalid_response"); throw error; }
      }
      if (done) return;
    }
  } finally { await reader.cancel().catch(() => undefined); }
}

/** NVIDIA's Chat Completions protocol behind the existing provider-neutral engine contract. */
export class NvidiaChatProvider implements AIProvider {
  readonly key = "nvidia";
  constructor(readonly model: string, private readonly apiKey = process.env.NVIDIA_API_KEY, private readonly fetcher: typeof fetch = fetch) {}
  private signal(input?: AbortSignal) { return AbortSignal.any([AbortSignal.timeout(100_000), ...(input ? [input] : [])]); }
  private async open(body: Record<string, unknown>, signal: AbortSignal) {
    if (!this.apiKey) throw new AIProviderError("not_configured");
    const response = await this.fetcher(`${NVIDIA_BASE_URL}/chat/completions`, {
      method: "POST", redirect: "error", cache: "no-store", signal,
      headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json" },
      // Nemotron's documented no-thinking mode keeps interpretation's small token budget usable.
      body: JSON.stringify({ model: this.model, reasoning_effort: "none", ...body }),
    });
    if (response.status !== 200) {
      // Never copy provider error bodies: they can echo credentials or private input.
      const code = response.status === 401 || response.status === 403 ? "authentication" : response.status === 404 ? "model_not_found" : response.status === 429 ? "rate_limited" : response.status === 400 || response.status === 422 ? "invalid_request" : "unavailable";
      await response.body?.cancel().catch(() => undefined);
      throw new AIProviderError(code);
    }
    return response;
  }
  private async generate(input: GenerateTextInput, responseFormat?: unknown): Promise<GenerateTextResult> {
    const signal = this.signal(input.signal);
    try {
      const response = await this.open({ messages: messagesFor(input.system, [{ role: "user", content: input.prompt }]), stream: false,
        max_tokens: input.maxOutputTokens ?? 2200, ...(input.temperature !== undefined && { temperature: input.temperature }),
        ...(responseFormat ? { response_format: responseFormat } : {}),
      }, signal);
      const payload = await response.json() as Payload;
      input.onRun?.(info(payload));
      const choice = payload.choices?.[0];
      if (payload.error || choice?.finish_reason !== "stop" || typeof choice.message?.content !== "string" || !choice.message.content.trim()) throw new AIProviderError("invalid_response");
      return { text: choice.message.content, ...info(payload) };
    } catch (error) { throw toAIProviderError(error, signal); }
  }
  generateText(input: GenerateTextInput) { return this.generate(input); }
  async generateStructured<T>(input: StructuredInput<T>): Promise<T> {
    const result = await this.generate(input, { type: "json_schema", json_schema: { name: input.schemaName ?? "afterme_result", strict: true, schema: z.toJSONSchema(input.schema) } });
    try { return input.schema.parse(JSON.parse(result.text)); }
    catch { throw new AIProviderError("invalid_response"); }
  }
  async *streamTurn(input: StreamTurnInput): AsyncGenerator<ModelStreamEvent> {
    const signal = this.signal(input.signal);
    try {
      const response = await this.open({ messages: messagesFor(input.system, input.messages), stream: true, stream_options: { include_usage: true }, max_tokens: input.maxOutputTokens ?? 4000,
        ...(input.tools?.length && { tools: input.tools.map((tool) => ({ type: "function", function: tool })), tool_choice: input.toolChoice ?? "auto" }),
      }, signal);
      if (!response.body) throw new AIProviderError("invalid_response");
      const calls = new Map<number, { id: string; name: string; arguments: string }>();
      let run: RunInfo = {}; let finished: string | undefined; let done = false;
      for await (const event of events(response.body)) {
        if (event === "done") { done = true; break; }
        if (event.error) throw new AIProviderError("unavailable");
        run = { ...run, ...info(event), providerRequestId: event.id ?? run.providerRequestId };
        const choice = event.choices?.[0];
        if (choice?.delta?.content) yield { type: "text", delta: choice.delta.content };
        // reasoning_content is intentionally never presented as the employee's response.
        for (const item of choice?.delta?.tool_calls ?? []) {
          if (!Number.isInteger(item.index) || item.index! < 0 || item.index! >= 32) throw new AIProviderError("invalid_response");
          const call = calls.get(item.index!) ?? { id: "", name: "", arguments: "" };
          call.id += item.id ?? ""; call.name += item.function?.name ?? ""; call.arguments += item.function?.arguments ?? "";
          if (call.arguments.length > 256_000) throw new AIProviderError("invalid_response");
          calls.set(item.index!, call);
        }
        if (choice?.finish_reason) finished = choice.finish_reason;
      }
      if (!done || !finished) throw new AIProviderError("unavailable");
      if (!["stop", "tool_calls", "length", "content_filter"].includes(finished)) throw new AIProviderError("invalid_response");
      if (finished === "tool_calls") {
        if (!calls.size || input.toolChoice === "none") throw new AIProviderError("invalid_response");
        // Validate every call before yielding any: partial/incomplete calls cannot invoke a tool.
        const ordered = [...calls.entries()].sort(([a], [b]) => a - b).map(([, call]) => call);
        if (new Set(ordered.map((call) => call.id)).size !== ordered.length) throw new AIProviderError("invalid_response");
        for (const call of ordered) {
          if (!call.id || !call.name) throw new AIProviderError("invalid_response");
          try { JSON.parse(call.arguments); } catch { throw new AIProviderError("invalid_response"); }
        }
        for (const call of ordered) yield { type: "tool_call", call };
      } else if (calls.size && finished === "stop") throw new AIProviderError("invalid_response");
      yield { type: "completed", ...run, truncated: finished === "length" || finished === "content_filter" };
    } catch (error) { throw toAIProviderError(error, signal); }
  }
}
