"use client";

/**
 * Conversa com um funcionário: o MESMO mecanismo de antes (extraído de components/crew/employee-chat.tsx).
 * - Resposta: POST /api/employees/[id]/chat (cérebro do funcionário + OpenAI); sem resposta, a
 *   inteligência local de features/crew/employee-chat.ts. O prompt proíbe alegar ações executadas.
 * - Histórico: chat-store (armazenamento já existente).
 * Nenhum runtime novo: delegar continua sendo `delegateTask` do DemoProvider (POST /api/tasks).
 */
import { useCallback, useEffect, useState } from "react";
import { useDemo } from "@/features/demo/demo-provider";
import { answerEmployeeQuestion, buildEmployeeChatContext, employeeGreeting } from "@/features/crew/employee-chat";
import { readChats, writeChat, type StoredChatMessage } from "./chat-store";
import type { Employee } from "@/types/domain";

export function chatSuggestionsFor(employeeId: string) {
  if (employeeId === "ana") return ["Quanto tenho para pagar?", "Quem está me devendo?", "Como está a projeção de caixa?"];
  if (employeeId === "carlos") return ["O que aguarda aprovação?", "Qual fornecedor você recomenda?", "Qual a economia estimada?"];
  return ["O que você pode fazer?", "Quais tarefas estão em andamento?", "Como você pode me ajudar?"];
}

function greeting(employee: Employee): StoredChatMessage[] {
  return [{ id: crypto.randomUUID(), from: "employee", text: employeeGreeting(employee) }];
}

export function useEmployeeChat(employee: Employee) {
  const { account, tasks, approvals, financialAccounts, financialBalances, financialEntries, financialDocuments, procurementRequests, supplierQuotes } = useDemo();
  const [messages, setMessages] = useState<StoredChatMessage[]>(() => greeting(employee));
  const [loaded, setLoaded] = useState(false);
  const [replying, setReplying] = useState(false);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      try {
        const stored = readChats()[employee.id];
        if (stored?.length) setMessages(stored);
      } catch {
        /* inicia uma conversa nova */
      }
      setLoaded(true);
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [employee.id]);

  useEffect(() => {
    if (!loaded || !messages.length) return;
    try {
      writeChat(employee.id, messages);
    } catch {
      /* histórico continua disponível durante a sessão */
    }
  }, [employee.id, loaded, messages]);

  /** Registra uma mensagem sem pedir resposta (ex.: "Tarefa delegada: ..."). */
  const append = useCallback((text: string, from: StoredChatMessage["from"] = "user") => {
    setMessages((current) => [...current, { id: crypto.randomUUID(), from, text, at: new Date().toISOString() }]);
  }, []);

  const send = useCallback(async (text: string, attachmentName?: string) => {
    const trimmed = text.trim();
    if ((!trimmed && !attachmentName) || replying) return;
    const sent = `${trimmed}${attachmentName ? `${trimmed ? " · " : ""}Anexo: ${attachmentName}` : ""}`;
    const userMessage: StoredChatMessage = { id: crypto.randomUUID(), from: "user", text: sent, at: new Date().toISOString() };
    const recentHistory = messages.filter((item) => item.from !== "system").slice(-12).map(({ from, text: historyText }) => ({ from, text: historyText }));
    setMessages((current) => [...current, userMessage]);
    setReplying(true);
    const chatState = { tasks, approvals, financialAccounts, financialBalances, financialEntries, financialDocuments, procurementRequests, supplierQuotes };
    let responseText = "";
    try {
      const response = await fetch(`/api/employees/${employee.id}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: sent, history: recentHistory, context: buildEmployeeChatContext(employee, chatState, account.organization) }),
      });
      const payload = await response.json() as { text?: string };
      if (response.ok && payload.text) responseText = payload.text;
    } catch {
      /* usa a inteligência local abaixo */
    }
    if (!responseText) responseText = answerEmployeeQuestion(employee, sent, chatState);
    setMessages((current) => [...current, { id: crypto.randomUUID(), from: "employee", text: responseText, at: new Date().toISOString() }]);
    setReplying(false);
  }, [account.organization, approvals, employee, financialAccounts, financialBalances, financialDocuments, financialEntries, messages, procurementRequests, replying, supplierQuotes, tasks]);

  return { messages, loaded, replying, send, append };
}
