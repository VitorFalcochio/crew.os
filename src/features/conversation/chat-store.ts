/**
 * Histórico das conversas com funcionários, no armazenamento que JÁ existia
 * (`crewos-employee-chats-v1`, uma conversa por funcionário, no navegador).
 *
 * Não é a persistência definitiva: a etapa D (Fase 1) leva as conversas para as tabelas
 * `conversations`/`messages`. Até lá não se cria outro armazenamento nem ids de conversa
 * artificiais; por isso não existe /chat/[funcionário]/[conversationId] ainda.
 *
 * Isolamento entre empresas: as chaves são ids de funcionário (UUIDs por organização no modo
 * Supabase). O histórico só lista conversas de funcionários da empresa atual.
 */
import { useMemo, useSyncExternalStore } from "react";

export const CHAT_STORAGE_KEY = "crewos-employee-chats-v1";
export const CHAT_CHANGE_EVENT = "crewos:chats-change";

export interface StoredChatMessage {
  id: string;
  /** "system": aviso do produto (ex.: resultado de um processamento real), nunca fala do funcionário. */
  from: "user" | "employee" | "system";
  text: string;
  /** ISO. Ausente em mensagens gravadas antes do Chat First. */
  at?: string;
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

export function readChats(): StoredChats {
  return parseChats(window.localStorage.getItem(CHAT_STORAGE_KEY));
}

export function writeChat(employeeId: string, messages: StoredChatMessage[]) {
  const chats = readChats();
  chats[employeeId] = messages.slice(-60);
  window.localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(chats));
  window.dispatchEvent(new Event(CHAT_CHANGE_EVENT));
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

function subscribe(callback: () => void) {
  window.addEventListener(CHAT_CHANGE_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => { window.removeEventListener(CHAT_CHANGE_EVENT, callback); window.removeEventListener("storage", callback); };
}

export function useChatHistory(employees: { id: string }[]) {
  const raw = useSyncExternalStore(subscribe, () => window.localStorage.getItem(CHAT_STORAGE_KEY) ?? "", () => "");
  return useMemo(() => buildChatHistory(parseChats(raw), employees), [raw, employees]);
}

/* ------------------------------------------------------------------ envio a partir de "Nova conversa" */

export type ChatIntent = "ask" | "delegate";
export interface OutgoingMessage { employeeId: string; text: string; intent: ChatIntent }

// Fila em memória: a mensagem escrita em /chat é entregue à conversa aberta em seguida.
// Não sobrevive a recarregar a página de propósito (nunca reenvia nada sozinha).
let outgoing: OutgoingMessage | undefined;

export function queueOutgoingMessage(message: OutgoingMessage) {
  outgoing = message;
}

export function takeOutgoingMessage(employeeId: string) {
  if (outgoing?.employeeId !== employeeId) return undefined;
  const message = outgoing;
  outgoing = undefined;
  return message;
}
