/**
 * Cache de conversas por usuário, organização e geração revogável de sessão.
 * No modo conectado, conversations/messages são a fonte do histórico.
 * O formato legado sem identidade não é migrado; logout ou troca de principal
 * descartam o cache e impedem gravações por respostas da sessão anterior.
 */
import { useMemo, useSyncExternalStore } from "react";
import type { MessagePart } from "@/features/interactive-ui/contracts";
import type { ChatActivity } from "./activity";
import type { CoordinatorReply } from "./coordinator";
import { CHAT_CHANGE_EVENT, isChatSessionCurrent, readChatCache, writeChatCache, type ChatSession } from "./chat-cache";
export { CHAT_STORAGE_KEY, CHAT_CHANGE_EVENT } from "./chat-cache";


export interface StoredChatMessage {
  id: string;
  /** "system": aviso do produto (ex.: resultado de um processamento real), nunca fala do funcionário. */
  from: "user" | "employee" | "system";
  text: string;
  /** ISO. Ausente em mensagens gravadas antes do Chat First. */
  at?: string;
  /** Só na conversa geral: quem respondeu ou recebeu a tarefa. */
  employeeId?: string;
  /** Só na conversa geral: aviso pedindo para marcar quem faz a tarefa anterior. */
  needsRecipient?: boolean;
  /** Só na tela: resposta ainda chegando. Nunca é gravada. */
  streaming?: boolean;
  /** Etapas executadas pelo servidor e o que foi entregue (arquivos, tabelas, formulários). */
  activities?: ChatActivity[];
  parts?: MessagePart[];
  /** General chat coordination proposal; never an execution receipt. */
  coordination?: CoordinatorReply;
  documentReview?: import("@/features/documents/contracts").DocumentReview;
  /** Pedido que virou tarefa ou resposta por regras: não passa pelo modelo, então não está no histórico do servidor. */
  localOnly?: boolean;
}

/** Conversa com a equipe toda (/chat/geral). */
export const TEAM_CHAT_ID = "geral";

/**
 * Chave da conversa geral. No modo local o navegador tem uma empresa só; no conectado ela leva a
 * conta e a empresa, para a conversa de uma empresa nunca aparecer em outra.
 */
export function teamChatKey(input: { backendEnabled: boolean; email?: string; organization: string }) {
  return input.backendEnabled ? `${TEAM_CHAT_ID}:${input.email ?? ""}:${input.organization}` : TEAM_CHAT_ID;
}

export type StoredChats = Record<string, StoredChatMessage[]>;

export function parseChats(raw: string | null | undefined): StoredChats {
  if (!raw) return {};
  try {
    const value = JSON.parse(raw) as unknown;
    return value && typeof value === "object" && !Array.isArray(value) ? value as StoredChats : {};
  } catch {
    return {};
  }
}

export function readChats(session: ChatSession | null): StoredChats {
  return parseChats(readChatCache(session));
}

export function writeChat(session: ChatSession, chatKey: string, messages: StoredChatMessage[]) {
  const chats = readChats(session);
  chats[chatKey] = messages.slice(-60);
  writeChatCache(session, JSON.stringify(chats));
}

export interface ChatHistoryEntry {
  employeeId: string;
  /** Última pergunta do usuário, resumida. */
  title: string;
  at?: string;
}

/** Conversas com pelo menos uma mensagem do usuário, só de funcionários da empresa atual. */
export function buildChatHistory(chats: StoredChats, employees: { id: string }[]): ChatHistoryEntry[] {
  const allowed = new Set(employees.map((employee) => employee.id));
  const entries: ChatHistoryEntry[] = [];
  for (const [employeeId, messages] of Object.entries(chats)) {
    if (!allowed.has(employeeId) || !Array.isArray(messages)) continue;
    const userMessages = messages.filter((message) => message?.from === "user" && typeof message.text === "string" && message.text.trim());
    const last = userMessages[userMessages.length - 1];
    if (!last) continue;
    const text = last.text.trim().replace(/\s+/g, " ");
    const at = [...messages].reverse().find((message) => message?.at)?.at;
    entries.push({ employeeId, title: text.length > 60 ? `${text.slice(0, 59)}…` : text, at });
  }
  return entries.sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""));
}

/** Histórico do servidor mais o que só existe no navegador (avisos e pedidos de tarefa), em ordem. */
export function mergeServerHistory(server: StoredChatMessage[], local: StoredChatMessage[]): StoredChatMessage[] {
  if (!server.length) return [];
  const extra = local.filter((message) => message.at && (message.from === "system" || message.localOnly));
  return [...server, ...extra].sort((a, b) => Date.parse(a.at ?? "") - Date.parse(b.at ?? ""));
}

function subscribe(callback: () => void) {
  window.addEventListener(CHAT_CHANGE_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => { window.removeEventListener(CHAT_CHANGE_EVENT, callback); window.removeEventListener("storage", callback); };
}

export function useChatHistory(employees: { id: string }[], session: ChatSession | null) {
  const raw = useSyncExternalStore(subscribe, () => readChatCache(session) ?? "", () => "");
  return useMemo(() => buildChatHistory(parseChats(raw), employees), [raw, employees]);
}

/* ------------------------------------------------------------------ envio a partir de "Nova conversa" */

export type ChatIntent = "ask" | "delegate";
/** `employeeId` é o id da conversa de destino: um funcionário ou TEAM_CHAT_ID. */
export interface OutgoingMessage { employeeId: string; text: string; /** Habilidade escolhida em "Nova conversa". */ skillId?: string }

// Fila em memória: a mensagem escrita em /chat é entregue à conversa aberta em seguida.
// Não sobrevive a recarregar a página de propósito (nunca reenvia nada sozinha).
let outgoing: { message: OutgoingMessage; session: ChatSession } | undefined;

export function queueOutgoingMessage(session: ChatSession | null, message: OutgoingMessage) {
  if (session && isChatSessionCurrent(session)) outgoing = { message, session };
}

export function takeOutgoingMessage(session: ChatSession | null, employeeId: string) {
  if (!outgoing || !session || !isChatSessionCurrent(outgoing.session) || outgoing.session.scope !== session.scope || outgoing.session.epoch !== session.epoch) { outgoing = undefined; return undefined; }
  if (outgoing.message.employeeId !== employeeId) return undefined;
  const message = outgoing.message;
  outgoing = undefined;
  return message;
}
