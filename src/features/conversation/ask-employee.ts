/**
 * Pede a resposta de um funcionário e lê o streaming do Afterme Engine.
 * `fallback` só quando o servidor diz que o funcionário ainda não usa o motor: falha de rede ou do
 * modelo vira um aviso, nunca uma resposta pronta no lugar da IA.
 */
import type { ChatApproval, ChatEvent } from "@/agents/engine/contracts";
import type { MessagePart } from "@/features/interactive-ui/contracts";
import { settleActivities, upsertActivity, type ChatActivity } from "./activity";

/** O que já chegou da resposta: texto, etapas executadas e entregas. */
export interface ReplyProgress { text: string; activities: ChatActivity[]; parts: MessagePart[] }
export interface ReplyHandlers { onProgress?: (progress: ReplyProgress) => void; /** Pedido de autorização criado no servidor: vale mesmo que a resposta caia depois. */ onApproval?: (approval: ChatApproval) => void }

export type EmployeeReply =
  | ({ kind: "answer"; truncated: boolean } & ReplyProgress)
  /** `received`: entregas que chegaram antes da falha. */
  | { kind: "problem"; message: string; received?: ReplyProgress }
  | { kind: "fallback" };

const CONNECTION_LOST = "A conexão caiu antes de a resposta terminar. Tente de novo.";

/** Separa os eventos completos de um trecho de text/event-stream; o resto volta para o próximo. */
export function readChatEvents(buffer: string): { events: ChatEvent[]; rest: string } {
  const blocks = buffer.split("\n\n");
  const rest = blocks.pop() ?? "";
  return { rest, events: blocks.filter((block) => block.startsWith("data: ")).map((block) => JSON.parse(block.slice(6)) as ChatEvent) };
}

export async function askEmployee(employeeId: string, body: Record<string, unknown>, handlers: ReplyHandlers = {}): Promise<EmployeeReply> {
  let progress: ReplyProgress = { text: "", activities: [], parts: [] };
  const failed = (message: string): EmployeeReply => ({ kind: "problem", message, ...(progress.parts.length && { received: { ...progress, activities: settleActivities(progress.activities) } }) });
  try {
    const response = await fetch(`/api/employees/${encodeURIComponent(employeeId)}/chat`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!response.headers.get("content-type")?.includes("text/event-stream") || !response.body) {
      const payload = await response.json().catch(() => ({})) as { fallback?: boolean; error?: unknown };
      if (payload.fallback) return { kind: "fallback" };
      return { kind: "problem", message: typeof payload.error === "string" ? payload.error : "O servidor não respondeu como esperado." };
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) return failed(CONNECTION_LOST);
      const { events, rest } = readChatEvents(buffer + decoder.decode(value, { stream: true }));
      buffer = rest;
      for (const event of events) {
        if (event.type === "done") return { kind: "answer", ...progress, text: progress.text.trim(), truncated: event.truncated };
        if (event.type === "error") return failed(event.message);
        if (event.type === "approval") { handlers.onApproval?.(event.approval); continue; }
        if (event.type === "delta") progress = { ...progress, text: progress.text + event.text };
        else if (event.type === "activity") progress = { ...progress, activities: upsertActivity(progress.activities, event.activity) };
        else if (event.type === "part") progress = { ...progress, parts: [...progress.parts, event.part] };
        handlers.onProgress?.(progress);
      }
    }
  } catch {
    return failed(CONNECTION_LOST);
  }
}
