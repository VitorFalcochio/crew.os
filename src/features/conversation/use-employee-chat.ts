"use client";

/**
 * Conversa com um funcionário e conversa geral com a equipe.
 * - Individual: `interpretMessage` separa resposta e tarefa. Geral: Afterme Coordinator organiza
 *   uma única resposta; só uma @menção explícita chama um especialista diretamente.
 * - Responder: POST /api/employees/[id]/chat, com streaming, atividades reais, arquivos e pedidos de
 *   autorização. Sem modelo, as habilidades com ferramenta própria continuam funcionando; a Ana mostra
 *   o problema no resto e os demais usam as regras de features/crew/employee-chat.ts.
 * - Habilidade: escolhida na tela ou reconhecida no pedido. Se faltam dados, a conversa os pede em um
 *   formulário antes de chamar o servidor.
 * - Tarefa: continua sendo `delegateTask` do DemoProvider (POST /api/tasks no modo conectado).
 * - Histórico: navegador (chat-store) no modo local; banco no conectado.
 */
import { documentSummary } from "@/features/documents/contracts";
import { useCallback, useEffect, useRef, useState } from "react";
import { useDemo } from "@/features/demo/demo-provider";
import { anaFinancialEntries, answerEmployeeQuestion, employeeGreeting } from "@/features/crew/employee-chat";
import { todayInBrazil, type FinanceSnapshot } from "@/features/finance/finance-snapshot";
import type { MessagePart } from "@/features/interactive-ui/contracts";
import { missingRequirement, skillMessage, type Skill, type SkillValues } from "@/features/skills/registry";
import { fetchCapabilities, useCapabilities } from "@/features/skills/use-capabilities";
import { askEmployee, type ReplyProgress } from "./ask-employee";
import { mergeServerHistory, readChats, teamChatKey, writeChat, type StoredChatMessage } from "./chat-store";
import { interpretMessage } from "./understanding";
import { COORDINATOR_ID, consolidateSpecialistMessages, coordinatorFallback, coordinatorReplySchema, dispatchGeneralMessage } from "./coordinator";
import { skillFormMessage } from "./skill-form";
import type { Employee } from "@/types/domain";
import { isChatSessionCurrent, type ChatSession } from "./chat-cache";

export function chatSuggestionsFor(employeeId: string) {
  if (employeeId === "ana") return ["Quanto tenho para pagar?", "Quem está me devendo?", "Como está a projeção de caixa?"];
  if (employeeId === "carlos") return ["O que aguarda aprovação?", "Qual fornecedor você recomenda?", "Qual a economia estimada?"];
  return ["O que você pode fazer?", "Quais tarefas estão em andamento?", "Como você pode me ajudar?"];
}

const message = (from: StoredChatMessage["from"], text: string, extra: Partial<StoredChatMessage> = {}): StoredChatMessage =>
  ({ id: crypto.randomUUID(), from, text, at: new Date().toISOString(), ...extra });

const taskNote = (names: string) => `Entendi como tarefa para ${names}. O andamento e o que precisar da sua decisão aparecem aqui na conversa.`;

/** Histórico gravado no servidor, ou undefined quando ele vive só no navegador. */
async function loadServerHistory(employeeId: string): Promise<StoredChatMessage[] | undefined> {
  const response = await fetch(`/api/employees/${encodeURIComponent(employeeId)}/chat`, { cache: "no-store" });
  if (!response.ok) throw new Error("histórico indisponível");
  const payload = await response.json() as { stored: boolean; messages: StoredChatMessage[] };
  return payload.stored ? payload.messages : undefined;
}

/** Mensagens de uma conversa. `serverEmployeeId`: busca o histórico no servidor antes do navegador. */
function useStoredThread(session: ChatSession | null, chatKey: string, initial: () => StoredChatMessage[], serverEmployeeId?: string) {
  const [start] = useState(initial);
  const [messages, setMessages] = useState<StoredChatMessage[]>(start);
  const [loaded, setLoaded] = useState(false);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    let active = true;
    const load = async () => {
      let history: StoredChatMessage[] = [];
      try { history = readChats(session)[chatKey] ?? []; } catch { /* inicia uma conversa nova */ }
      if (serverEmployeeId) {
        try {
          const server = await loadServerHistory(serverEmployeeId);
          if (server) history = mergeServerHistory(server, history);
        } catch {
          history = [message("system", "Não foi possível carregar o histórico do servidor agora.")];
        }
      }
      if (!active || !isChatSessionCurrent(session)) return;
      // O que foi enviado enquanto o histórico carregava continua no fim.
      if (history.length) setMessages((current) => [...history, ...current.slice(start.length)]);
      setLoaded(true);
    };
    const timeout = window.setTimeout(() => void load(), 0);
    return () => { active = false; mounted.current = false; window.clearTimeout(timeout); };
  }, [session, chatKey, serverEmployeeId, start]);

  useEffect(() => {
    if (!session || !loaded || !messages.length) return;
    try {
      writeChat(session, chatKey, messages);
    } catch {
      /* histórico continua disponível durante a sessão */
    }
  }, [session, chatKey, loaded, messages]);

  const add = useCallback((...items: StoredChatMessage[]) => {
    if (!session || !isChatSessionCurrent(session)) return;
    if (mounted.current) { setMessages((current) => [...current, ...items]); return; }
    // A pessoa trocou de página antes de a resposta chegar: ela espera gravada na conversa.
    try { writeChat(session, chatKey, [...(readChats(session)[chatKey] ?? []), ...items]); } catch { /* armazenamento indisponível */ }
  }, [session, chatKey]);
  const markLocalOnly = useCallback((id: string) => setMessages((current) => current.map((item) => item.id === id ? { ...item, localOnly: true } : item)), []);
  /** Formulário enviado sai da conversa; o que foi informado fica na mensagem do gestor. */
  const closeForm = useCallback((skillId: string) => setMessages((current) => current.map((item) => item.parts?.some((part) => isFormOf(part, skillId)) ? { ...item, parts: item.parts.filter((part) => !isFormOf(part, skillId)) } : item)), []);
  return { messages, loaded, add, markLocalOnly, closeForm };
}

/* ------------------------------------------------------------------ habilidades */

const isFormOf = (part: MessagePart, skillId: string) => part.state === "ready" && part.block.kind === "form" && part.block.submit.type === "skill.run" && part.block.submit.skillId === skillId;

/** Explicit skill forms work without a model; free text never selects tools by regex. */
function useSkillForms() {
  const { capabilities, loaded } = useCapabilities();
  const read = useCallback(async () => loaded ? capabilities : fetchCapabilities(), [capabilities, loaded]);
  /** O formulário só aparece quando a habilidade pode mesmo ser executada; senão o servidor explica o que falta. */
  const needsForm = useCallback(async (skill: Skill) => Boolean(skill.form?.length) && !missingRequirement(skill, await read()), [read]);
  return { needsForm };
}

interface ReplyRequest { text: string; skill?: { skill: Skill; values: SkillValues } }
interface ReplyResult { messages: StoredChatMessage[]; /** Respondido por regras do navegador, sem passar pelo servidor. */ offline?: boolean }

/** Resposta de um funcionário, como mensagens prontas para a conversa. `onProgress` recebe o que já chegou. */
export function useEmployeeReply() {
  const { account, backendEnabled, chatSession, registerChatApproval, tasks, approvals, financialAccounts, financialBalances, financialEntries, financialDocuments, procurementRequests, supplierQuotes } = useDemo();
  return useCallback(async (employee: Employee, request: ReplyRequest, history: StoredChatMessage[], options: { channel?: "direct" | "team"; onProgress?: (progress: ReplyProgress) => void } = {}): Promise<ReplyResult> => {
    if (!isChatSessionCurrent(chatSession)) return { messages: [] };
    const chatState = { tasks, approvals, financialAccounts, financialBalances, financialEntries, financialDocuments, procurementRequests, supplierQuotes };
    const from = options.channel === "team" ? { employeeId: employee.id } : {};
    const body: Record<string, unknown> = { channel: options.channel ?? "direct", ...(request.skill ? { skill: { id: request.skill.skill.id, values: request.skill.values } } : { message: request.text }) };
    // No modo conectado, dados e histórico saem do banco: o servidor não confia no navegador.
    if (!backendEnabled) {
      // Sem `at` é a saudação da tela, que o funcionário não disse.
      body.history = history.filter((item) => item.from !== "system" && item.at && item.text).slice(-40).map((item) => ({ from: item.from, text: (item.text + (item.documentReview ? "\n" + documentSummary(item.documentReview) : "")).slice(0, 40_000) }));
      const finance = employee.id === "ana";
      const today = todayInBrazil();
      body.snapshot = {
        company: account.organization,
        entries: finance ? anaFinancialEntries(chatState) : [],
        balances: finance ? financialBalances : [],
        documents: finance || employee.id === "marta" ? financialDocuments.slice(0, 500) : [],
        tasks: tasks.filter((task) => task.employeeId === employee.id).slice(0, 20),
        approvals: approvals.filter((approval) => approval.employeeId === employee.id).slice(0, 20),
        ...(finance && { receivables: financialAccounts.filter((item) => (item.direction ?? "receivable") === "receivable" && ["open", "overdue"].includes(item.status) && item.amount > 0 && /^\d{4}-\d{2}-\d{2}$/.test(item.dueDate) && item.dueDate < today).slice(0, 200) }),
      } satisfies FinanceSnapshot;
    }
    const reply = await askEmployee(employee.id, body, {
      onProgress: (progress) => { if (isChatSessionCurrent(chatSession)) options.onProgress?.(progress); },
      onApproval: backendEnabled ? undefined : (approval) => { if (isChatSessionCurrent(chatSession)) registerChatApproval(approval); },
    });
    if (!isChatSessionCurrent(chatSession)) return { messages: [] };
    if (reply.kind === "fallback") return { offline: true, messages: [message("employee", answerEmployeeQuestion(employee, request.text, chatState), { ...from, localOnly: true })] };
    const received = reply.kind === "answer" ? reply : reply.received;
    const answer = received ? [message("employee", received.text, { ...from, ...(received.activities.length && { activities: received.activities }), ...(received.parts.length && { parts: received.parts }) })] : [];
    // Dado recusado pela ferramenta: o formulário volta preenchido, para corrigir sem digitar tudo de novo.
    const failed = reply.kind === "problem" || reply.activities.some((item) => item.state === "error");
    const again = failed && request.skill?.skill.form?.length ? [skillFormMessage(employee, request.skill.skill, request.skill.values, from)] : [];
    const note = reply.kind === "problem" ? `${employee.name} não conseguiu ${received ? "terminar a resposta" : "responder"}. ${reply.message}` : reply.truncated ? `A resposta de ${employee.name} foi cortada antes do fim. Peça para continuar.` : undefined;
    return { messages: [...answer, ...(note ? [message("system", note)] : []), ...again] };
  }, [account.organization, approvals, backendEnabled, chatSession, financialAccounts, financialBalances, financialDocuments, financialEntries, procurementRequests, registerChatApproval, supplierQuotes, tasks]);
}

function useDelegate() {
  const { delegateTask, chatSession } = useDemo();
  return useCallback((employee: Employee, text: string) => {
    if (!isChatSessionCurrent(chatSession)) return;
    delegateTask({ employeeId: employee.id, title: text.slice(0, 90), description: text, priority: "média", requiresApproval: true });
  }, [delegateTask, chatSession]);
}

/* ------------------------------------------------------------------ conversa individual */

export function useEmployeeChat(employee: Employee) {
  const reply = useEmployeeReply();
  const delegate = useDelegate();
  const { backendEnabled, chatSession } = useDemo();
  const { needsForm } = useSkillForms();
  const { messages, loaded, add, markLocalOnly, closeForm } = useStoredThread(chatSession, employee.id, () => [{ id: crypto.randomUUID(), from: "employee", text: employeeGreeting(employee) }], backendEnabled ? employee.id : undefined);
  const [partial, setPartial] = useState<ReplyProgress>();
  const [replying, setReplying] = useState(false);
  const busy = useRef(false);

  /** Registra uma mensagem sem pedir resposta (ex.: resultado de um anexo). */
  const append = useCallback((text: string, from: StoredChatMessage["from"] = "user", extra: Partial<StoredChatMessage> = {}) => add(message(from, text, extra)), [add]);

  const send = useCallback(async (text: string, attachmentName?: string) => {
    const trimmed = text.trim();
    if ((!trimmed && !attachmentName) || busy.current) return;
    busy.current = true;
    setReplying(true);
    const sent = `${trimmed}${attachmentName ? `${trimmed ? " · " : ""}Anexo: ${attachmentName}` : ""}`;
    const own = message("user", sent);
    add(own);
    try {
      const { intent } = attachmentName ? { intent: "ask" } : await interpretMessage({ text: sent, team: [employee], messages });
      if (intent === "delegate") {
        delegate(employee, sent);
        markLocalOnly(own.id);
        add(message("system", taskNote(employee.name)));
      } else {
        const answer = await reply(employee, { text: sent }, messages, { onProgress: setPartial });
        if (answer.offline) markLocalOnly(own.id);
        setPartial(undefined);
        add(...answer.messages);
      }
    } finally {
      busy.current = false;
      setPartial(undefined);
      setReplying(false);
    }
  }, [add, delegate, employee, markLocalOnly, messages, reply]);

  /** Começa uma habilidade; sem `values`, pede primeiro o que ela precisa. */
  const runSkill = useCallback(async (skill: Skill, values?: SkillValues) => {
    if (busy.current) return;
    busy.current = true;
    setReplying(true);
    try {
      if (!values && await needsForm(skill)) { add(message("user", skill.title, { localOnly: true }), skillFormMessage(employee, skill)); return; }
      closeForm(skill.id);
      const text = skillMessage(skill, values);
      add(message("user", text));
      const answer = await reply(employee, { text, skill: { skill, values: values ?? {} } }, messages, { onProgress: setPartial });
      setPartial(undefined);
      add(...answer.messages);
    } finally {
      busy.current = false;
      setPartial(undefined);
      setReplying(false);
    }
  }, [add, closeForm, employee, messages, needsForm, reply]);

  const shown: StoredChatMessage[] = partial ? [...messages, { id: "parcial", from: "employee", ...partial, streaming: true }] : messages;
  return { messages: shown, loaded, replying, send, append, runSkill };
}

/* ------------------------------------------------------------------ conversa geral */

/** General chat coordinates first. Only one explicit @mention can call a specialist directly. */
export function useTeamChat() {
  const { account, backendEnabled, employees, chatSession } = useDemo();
  const reply = useEmployeeReply();
  const { messages, loaded, add, closeForm } = useStoredThread(chatSession, teamChatKey({ backendEnabled, email: account.email, organization: account.organization }), () => []);
  const [replying, setReplying] = useState<string[]>([]);
  const [partials, setPartials] = useState<Record<string, ReplyProgress>>({});
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);

  const answerFrom = useCallback(async (employee: Employee, request: ReplyRequest) => {
    const own = messages.filter((item) => item.from === "user" || item.employeeId === employee.id);
    const answer = await reply(employee, request, own, { channel: "team", onProgress: (partial) => setPartials((current) => ({ ...current, [employee.id]: partial })) });
    setPartials((current) => Object.fromEntries(Object.entries(current).filter(([id]) => id !== employee.id)));
    add(...consolidateSpecialistMessages(answer.messages));
    setReplying((current) => current.filter((id) => id !== employee.id));
    return answer;
  }, [add, messages, reply]);

  const send = useCallback(async (raw: string) => {
    if (!raw.trim() || !employees.length || locked.current || !isChatSessionCurrent(chatSession)) return;
    locked.current = true;
    setBusy(true);
    const own = message("user", raw.trim());
    add(own);
    setReplying([COORDINATOR_ID]);
    try {
      const result = await dispatchGeneralMessage({ text: raw.trim(), team: employees }, {
        specialist: async (id, text) => {
          const employee = employees.find((member) => member.id === id)!;
          setReplying([id]);
          return answerFrom(employee, { text });
        },
        coordinate: async (text) => {
          try {
            const response = await fetch("/api/chat/coordinator", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
              message: text, teamIds: employees.map((member) => member.id),
              history: messages.filter((item) => !item.streaming && (item.from === "user" || item.employeeId === COORDINATOR_ID)).slice(-6).map((item) => ({ role: item.from === "user" ? "user" : "assistant", text: item.text.slice(0, 600) })),
            }) });
            if (!response.ok) throw new Error("Coordenação indisponível");
            const reply = coordinatorReplySchema.parse(await response.json());
            if (reply.participants.some((participant) => !employees.some((member) => member.id === participant.employeeId))) throw new Error("Equipe inválida");
            return reply;
          } catch { return coordinatorFallback(text); }
        },
      });
      if (result.kind === "coordinator" && isChatSessionCurrent(chatSession)) add(message("employee", result.value.text, { employeeId: COORDINATOR_ID, coordination: result.value }));
    } finally {
      locked.current = false;
      setReplying([]);
      setPartials({});
      setBusy(false);
    }
  }, [add, answerFrom, chatSession, employees, messages]);

  /** Formulário respondido na conversa geral. */
  const runSkill = useCallback(async (employee: Employee, skill: Skill, values: SkillValues) => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setReplying([employee.id]);
    closeForm(skill.id);
    const text = skillMessage(skill, values);
    add(message("user", text));
    try {
      await answerFrom(employee, { text, skill: { skill, values } });
    } finally {
      locked.current = false;
      setReplying([]);
      setPartials({});
      setBusy(false);
    }
  }, [add, answerFrom, closeForm]);

  const shown: StoredChatMessage[] = [...messages, ...Object.entries(partials).map(([employeeId, partial]) => ({ id: `parcial-${employeeId}`, from: "employee" as const, ...partial, employeeId, streaming: true }))];
  return { messages: shown, loaded, replying, busy, send, runSkill };
}
