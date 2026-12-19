import "server-only";
import { documentReviewSchema, documentSummary, type DocumentReview } from "@/features/documents/contracts";
import type { EngineAccess } from "./access";
import { readActivities, type ChatActivity } from "@/features/conversation/activity";
import { readMessageMetadata, type MessagePart } from "@/features/interactive-ui/contracts";
import type { HistoryMessage } from "./contracts";
import { HISTORY_MESSAGE_LIMIT } from "./context";

type Connected = Extract<EngineAccess, { mode: "connected" }>;
export type ChatChannel = "direct" | "team";
export interface StoredMessage { id: string; from: "user" | "employee"; text: string; at: string; activities?: ChatActivity[]; parts?: MessagePart[]; documentReview?: DocumentReview }

/**
 * Conversas no banco: uma por pessoa, funcionário e canal. Leitura e mensagem do gestor usam a sessão
 * dele (RLS); a fala do funcionário só o servidor grava, para ninguém forjar o que a Ana disse.
 */
async function findConversation(access: Connected, employeeId: string, channel: ChatChannel) {
  const { data, error } = await access.db.from("conversations").select("id").eq("organization_id", access.organizationId).eq("employee_id", employeeId).eq("created_by", access.userId).eq("channel", channel).maybeSingle();
  if (error) throw error;
  return data?.id as string | undefined;
}

export async function openConversation(access: Connected, employee: { id: string; name: string }, channel: ChatChannel): Promise<string> {
  const existing = await findConversation(access, employee.id, channel);
  if (existing) return existing;
  const { error } = await access.db.from("conversations").insert({ organization_id: access.organizationId, employee_id: employee.id, created_by: access.userId, channel, title: channel === "team" ? `Geral · ${employee.name}` : employee.name });
  // 23505: outra aba criou a mesma conversa neste instante.
  if (error && error.code !== "23505") throw error;
  const created = await findConversation(access, employee.id, channel);
  if (!created) throw new Error("Conversa não encontrada após a criação");
  return created;
}

async function recentMessages(access: Connected, conversationId: string, limit: number): Promise<StoredMessage[]> {
  const { data, error } = await access.db.from("messages").select("id,sender_type,content,created_at,metadata").eq("conversation_id", conversationId).in("sender_type", ["user", "employee"]).order("created_at", { ascending: false }).limit(limit);
  if (error) throw error;
  return (data ?? []).reverse().map((row) => {
    const base = { id: String(row.id), from: row.sender_type === "user" ? "user" as const : "employee" as const, text: String(row.content), at: String(row.created_at) };
    if (base.from === "user") return base;
    const activities = readActivities((row.metadata as Record<string, unknown> | null)?.activities);
    const { parts } = readMessageMetadata(row.metadata);
    const review = documentReviewSchema.safeParse((row.metadata as Record<string, unknown> | null)?.documentReview);
    return { ...base, ...(review.success && { documentReview: review.data }), ...(activities.length && { activities }), ...(parts.length && { parts }) };
  });
}

export async function loadHistory(access: Connected, conversationId: string): Promise<HistoryMessage[]> {
  return (await recentMessages(access, conversationId, HISTORY_MESSAGE_LIMIT)).map(item => ({ from: item.from, text: item.text + (item.documentReview ? "\n" + documentSummary(item.documentReview) : "") }));
}

export async function listMessages(access: Connected, employeeId: string): Promise<StoredMessage[]> {
  const conversationId = await findConversation(access, employeeId, "direct");
  return conversationId ? recentMessages(access, conversationId, 60) : [];
}

export async function saveUserMessage(access: Connected, conversationId: string, text: string) {
  const { error } = await access.db.from("messages").insert({ conversation_id: conversationId, sender_type: "user", sender_id: access.userId, content: text });
  if (error) throw error;
}

export async function saveEmployeeMessage(access: Connected, conversationId: string, employeeId: string, text: string, metadata: Record<string, unknown>, messageId?: string) {
  const { data, error } = await access.admin.from("messages").insert({ ...(messageId && { id: messageId }), conversation_id: conversationId, sender_type: "employee", sender_id: employeeId, content: text, metadata }).select("id").single();
  if (messageId && error?.code === "23505") return messageId;
  if (error) throw error;
  return String(data.id);
}
