"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { PanelRight, UserRoundX } from "lucide-react";
import { Badge } from "@/design-system/components/badge";
import { IconButton, buttonClassName } from "@/design-system/components/button";
import { CharacterPortrait } from "@/design-system/components/character";
import { EmptyState } from "@/design-system/components/identity";
import { ChatComposer, ChatMessages, ChatTopbar, IntentSwitch } from "@/components/conversation/chat-ui";
import { ContextPanel } from "@/components/conversation/context-panel";
import { MessageParts } from "@/components/interactive-ui/message-parts";
import { useDemo } from "@/features/demo/demo-provider";
import { takeOutgoingMessage, type ChatIntent } from "@/features/conversation/chat-store";
import { attachmentSupport, employeeWorkParts } from "@/features/conversation/work";
import { chatSuggestionsFor, useEmployeeChat } from "@/features/conversation/use-employee-chat";
import { useIntentFromUrl } from "@/features/conversation/use-intent-from-url";
import { findEmployeeBySlug } from "@/features/shell/navigation";
import type { Employee } from "@/types/domain";
import "@/components/conversation/conversation.css";
import "@/components/conversation/chat.css";
import "@/components/interactive-ui/aiui.css";

/** /chat/[funcionário]: conversa individual. O slug é o personagem (ana, carlos) ou o id. */
export default function EmployeeConversationPage() {
  const { employee: slug } = useParams<{ employee: string }>();
  const { ready, employees } = useDemo();
  const employee = findEmployeeBySlug(employees, slug);

  if (!ready) {
    return <><ChatTopbar><h1>Conversa</h1></ChatTopbar><div className="am-chat-skeleton" aria-busy="true"><span /><span /><span /><span className="am-sr-only">Carregando</span></div></>;
  }
  if (!employee || !employee.hired) {
    return (
      <>
        <ChatTopbar><h1>{employee?.name ?? "Conversa"}</h1></ChatTopbar>
        <div className="am-chat-state">
          <EmptyState
            icon={<UserRoundX size={20} />}
            title={employee ? `${employee.name} ainda não faz parte da sua equipe` : "Funcionário não encontrado"}
            description={employee ? "Contrate para começar a conversar." : "Este endereço não corresponde a ninguém da sua equipe."}
            action={<Link href={employee ? "/catalogo" : "/chat"} className={buttonClassName({ size: "sm" })}>{employee ? "Ver catálogo" : "Nova conversa"}</Link>}
          />
        </div>
      </>
    );
  }
  // A chave reinicia o estado ao trocar de funcionário (o histórico de um nunca vaza para outro).
  return <Conversation key={employee.id} employee={employee} />;
}

function Conversation({ employee }: { employee: Employee }) {
  const { backendEnabled, tasks, approvals, activities, delegateTask, resolveApproval, runAnaAnalysis, processFinancialDocuments } = useDemo();
  const { messages, loaded, replying, send, append } = useEmployeeChat(employee);
  const [intent, setIntent] = useState<ChatIntent>("ask");
  useIntentFromUrl(setIntent);
  const [contextOpen, setContextOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const threadRef = useRef<HTMLOListElement>(null);
  const work = employeeWorkParts(employee.id, tasks, approvals);
  const attachments = attachmentSupport(employee, backendEnabled);

  // Delegar = o mecanismo de sempre (delegateTask → POST /api/tasks no modo conectado).
  const delegate = useCallback((text: string) => {
    delegateTask({ employeeId: employee.id, title: text.slice(0, 90), description: text, priority: "média", requiresApproval: true });
    append(`Tarefa delegada: ${text}`);
  }, [append, delegateTask, employee.id]);

  // Mensagem escrita em "Nova conversa": entregue uma única vez, depois que o histórico carregou.
  useEffect(() => {
    if (!loaded) return;
    const outgoing = takeOutgoingMessage(employee.id);
    if (!outgoing) return;
    if (outgoing.intent === "delegate") delegate(outgoing.text);
    else void send(outgoing.text);
  }, [delegate, employee.id, loaded, send]);

  useEffect(() => {
    const thread = threadRef.current;
    if (thread) thread.scrollTop = thread.scrollHeight;
  }, [messages.length, replying, work.length]);

  async function submit(text: string, file?: File) {
    if (file) {
      if (attachments !== true) return;
      append(`Anexo: ${file.name}${text ? ` · ${text}` : ""}`);
      setUploading(true);
      try {
        const result = await processFinancialDocuments([file]);
        append(`Documento processado pela Ana: ${result.processed} organizado(s), ${result.reviews} para revisão, ${result.duplicates} duplicado(s). O arquivo original não foi armazenado. Detalhes na área de trabalho do Financeiro.`, "system");
      } catch (error) {
        append(`O documento não foi processado: ${error instanceof Error ? error.message : "erro desconhecido"}.`, "system");
      } finally {
        setUploading(false);
      }
      return;
    }
    if (intent === "delegate") delegate(text);
    else void send(text);
  }

  const onlyGreeting = !messages.some((message) => message.from === "user");
  const anaLocalAnalysis = !backendEnabled && employee.id === "ana";

  return (
    <>
      <ChatTopbar
        actions={<>
          {!backendEnabled && <Badge tone="warning" dot className="am-chat-topbar__mode">Modo local · simulado</Badge>}
          <IconButton label={contextOpen ? "Fechar contexto" : "Abrir contexto"} icon={<PanelRight size={17} />} aria-expanded={contextOpen} aria-controls="am-chat-context" onClick={() => setContextOpen((open) => !open)} />
        </>}
      >
        <CharacterPortrait name={employee.name} size="sm" employeeStatus={employee.status} />
        <div><h1>{employee.name}</h1><p>{employee.role}</p></div>
      </ChatTopbar>
      <div className="am-chat-body" data-context={contextOpen ? "open" : "closed"}>
        <div className="am-chat-column">
          <ol ref={threadRef} className="am-chat-thread" aria-label={`Conversa com ${employee.name}`} aria-live="polite">
            <ChatMessages messages={messages} employee={employee} replying={replying} />
            {work.length > 0 && (
              <li className="am-chat-work" aria-labelledby="am-chat-work-label">
                <p className="am-chat-work__label" id="am-chat-work-label">Em andamento com {employee.name} · estado atual</p>
                <MessageParts parts={work} actions={{ onApprovalDecision: resolveApproval }} />
              </li>
            )}
          </ol>
          <div className="am-chat-dock">
            {(onlyGreeting || anaLocalAnalysis) && (
              <ul className="am-chat-chips" aria-label="Sugestões">
                {anaLocalAnalysis && <li><button type="button" onClick={() => { if (runAnaAnalysis()) append("Pedi à Ana: analisar as contas a receber e preparar cobranças."); }}>Analisar contas a receber</button></li>}
                {onlyGreeting && chatSuggestionsFor(employee.id).map((suggestion) => <li key={suggestion}><button type="button" onClick={() => void send(suggestion)} disabled={replying}>{suggestion}</button></li>)}
              </ul>
            )}
            <ChatComposer
              placeholder={intent === "delegate" ? `Descreva a tarefa para ${employee.name}…` : `Mensagem para ${employee.name}…`}
              busy={replying || uploading}
              attachments={attachments}
              submitLabel={intent === "delegate" ? "Delegar tarefa" : "Enviar"}
              onSubmit={(text, file) => void submit(text, file)}
            >
              <IntentSwitch value={intent} onChange={setIntent} />
            </ChatComposer>
            <p className="am-chat-dock__note">{intent === "delegate" ? "A tarefa entra na fila da equipe. Ações externas sempre pedem a sua aprovação." : "As respostas usam os dados da sua empresa. Ações externas sempre pedem a sua aprovação."}</p>
          </div>
        </div>
        {contextOpen && <ContextPanel employee={employee} tasks={tasks} activities={activities} onClose={() => setContextOpen(false)} />}
      </div>
    </>
  );
}
