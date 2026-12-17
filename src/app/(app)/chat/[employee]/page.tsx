"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { UserRoundX } from "lucide-react";
import { buttonClassName } from "@/design-system/components/button";
import { CharacterPortrait } from "@/design-system/components/character";
import { EmptyState } from "@/design-system/components/identity";
import { ChatComposer, ChatMessages, ChatTopbar } from "@/components/conversation/chat-ui";
import { useDemo } from "@/features/demo/demo-provider";
import { takeOutgoingMessage } from "@/features/conversation/chat-store";
import { chatSuggestionsFor, useEmployeeChat } from "@/features/conversation/use-employee-chat";
import { findEmployeeBySlug } from "@/features/shell/navigation";
import type { Employee } from "@/types/domain";
import "@/components/conversation/chat.css";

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
  const { messages, loaded, replying, send } = useEmployeeChat(employee);
  const threadRef = useRef<HTMLOListElement>(null);

  // Mensagem escrita em "Nova conversa": entregue uma única vez, depois que o histórico carregou.
  useEffect(() => {
    if (!loaded) return;
    const outgoing = takeOutgoingMessage(employee.id);
    if (outgoing) void send(outgoing.text);
  }, [employee.id, loaded, send]);

  useEffect(() => {
    const thread = threadRef.current;
    if (thread) thread.scrollTop = thread.scrollHeight;
  }, [messages.length, replying]);

  const onlyGreeting = !messages.some((message) => message.from === "user");

  return (
    <>
      <ChatTopbar>
        <CharacterPortrait name={employee.name} size="sm" employeeStatus={employee.status} />
        <div><h1>{employee.name}</h1><p>{employee.role}</p></div>
      </ChatTopbar>
      <div className="am-chat-body">
        <div className="am-chat-column">
          <ol ref={threadRef} className="am-chat-thread" aria-label={`Conversa com ${employee.name}`} aria-live="polite">
            <ChatMessages messages={messages} employee={employee} replying={replying} />
          </ol>
          <div className="am-chat-dock">
            {onlyGreeting && (
              <ul className="am-chat-chips" aria-label="Sugestões">
                {chatSuggestionsFor(employee.id).map((suggestion) => <li key={suggestion}><button type="button" onClick={() => void send(suggestion)} disabled={replying}>{suggestion}</button></li>)}
              </ul>
            )}
            <ChatComposer placeholder={`Mensagem para ${employee.name}…`} busy={replying} attachments="Anexos chegam na próxima etapa" onSubmit={(text) => void send(text)} />
            <p className="am-chat-dock__note">As respostas usam os dados da sua empresa. Ações externas sempre pedem a sua aprovação.</p>
          </div>
        </div>
      </div>
    </>
  );
}
