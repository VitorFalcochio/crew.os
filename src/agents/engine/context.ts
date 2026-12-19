import type { ModelMessage } from "../core/contracts";
import type { HistoryMessage } from "./contracts";

/** ~4 caracteres por token em português: perto de 6 mil tokens de histórico por resposta. */
export const HISTORY_CHARACTER_BUDGET = 24_000;
export const HISTORY_MESSAGE_LIMIT = 40;

/**
 * Janela de contexto: as mensagens mais recentes que cabem no orçamento, em ordem, começando por uma
 * do gestor (resposta sem a pergunta confunde o modelo). A mensagem atual sempre entra inteira.
 */
export function buildConversationWindow(history: HistoryMessage[], current: string, budget = HISTORY_CHARACTER_BUDGET): ModelMessage[] {
  const window: HistoryMessage[] = [];
  let used = current.length;
  for (const message of history.slice(-HISTORY_MESSAGE_LIMIT).reverse()) {
    if (!message.text.trim()) continue;
    if (used + message.text.length > budget) break;
    used += message.text.length;
    window.unshift(message);
  }
  while (window.length && window[0].from !== "user") window.shift();
  return [...window.map((message): ModelMessage => ({ role: message.from === "user" ? "user" : "assistant", content: message.text })), { role: "user", content: current }];
}
