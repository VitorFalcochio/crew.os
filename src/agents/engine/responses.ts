import "server-only";
import { ZodError } from "zod";
import { apiError } from "@/lib/api/responses";
import { AIProviderError, toAIProviderError } from "../providers/errors";
import { settleActivities, upsertActivity, type ChatActivity } from "@/features/conversation/activity";
import type { MessagePart } from "@/features/interactive-ui/contracts";
import type { ChatEvent } from "./contracts";
import type { EngineEvent } from "./employee-engine";

const STATUS: Partial<Record<AIProviderError["code"], number>> = { not_configured: 503, rate_limited: 429, timeout: 504 };
const NO_STORE = { "Cache-Control": "private, no-store" };

/** Erro antes do streaming, em JSON. O detalhe do provedor fica só no log do servidor. */
export function engineError(error: unknown) {
  if (error instanceof AIProviderError) {
    if (error.detail) console.error(`[engine] ${error.code}: ${error.detail}`);
    return Response.json({ code: error.code, error: error.message }, { status: STATUS[error.code] ?? 502, headers: NO_STORE });
  }
  if (error instanceof ZodError || error instanceof SyntaxError) return Response.json({ code: "invalid_input", error: "Mensagem ou dados inválidos." }, { status: 400, headers: NO_STORE });
  return apiError(error);
}

type Done = Extract<EngineEvent, { type: "done" }>;
export interface FinishedReply extends Done { activities: ChatActivity[]; parts: MessagePart[] }

/**
 * Entrega os eventos do motor como text/event-stream. `onDone` grava a resposta antes do "done".
 * Se a IA falhar depois de algo já ter sido entregue (arquivo, tabela, pedido de autorização), a
 * entrega vale e a mensagem diz o que faltou; sem entrega, é erro.
 */
export function engineStream(events: AsyncGenerator<EngineEvent>, abort: AbortController, onDone: (reply: FinishedReply) => Promise<string | undefined>) {
  const encoder = new TextEncoder();
  const frame = (event: ChatEvent) => encoder.encode(`data: ${JSON.stringify(event)}\n\n`);

  async function run(send: (event: ChatEvent) => void) {
    let activities: ChatActivity[] = [];
    const parts: MessagePart[] = [];
    let text = "";
    let delivered = false;
    const finish = async (done: Done) => send({ type: "done", truncated: done.truncated, messageId: await onDone({ ...done, activities: settleActivities(activities), parts }) });
    let interrupted: AIProviderError;
    try {
      for await (const event of events) {
        if (event.type === "done") { await finish(event); return; }
        if (event.type === "delta") text += event.text;
        else if (event.type === "activity") activities = upsertActivity(activities, event.activity);
        else delivered = true;
        if (event.type === "part") parts.push(event.part);
        send(event);
      }
      return;
    } catch (error) {
      interrupted = toAIProviderError(error, abort.signal);
    }
    if (!delivered || interrupted.code === "aborted") throw interrupted;
    console.error(`[engine] ${interrupted.code} após entrega: ${interrupted.detail ?? interrupted.message}`);
    const note = `${text ? "\n\n" : ""}O que está abaixo foi concluído, mas não consegui terminar a explicação. ${interrupted.message}`;
    send({ type: "delta", text: note });
    await finish({ type: "done", text: text + note, truncated: false, tools: [] });
  }

  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: ChatEvent) => { if (!abort.signal.aborted) controller.enqueue(frame(event)); };
      try {
        await run(send);
      } catch (error) {
        const failure = toAIProviderError(error, abort.signal);
        if (failure.code !== "aborted") console.error(`[engine] ${failure.code}: ${failure.detail ?? failure.message}`);
        send({ type: "error", code: failure.code, message: failure.message });
      } finally {
        try { controller.close(); } catch { /* o navegador já saiu */ }
      }
    },
    cancel() { abort.abort(); },
  });
  return new Response(body, { headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "private, no-store, no-transform", "X-Accel-Buffering": "no" } });
}
