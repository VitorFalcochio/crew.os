"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/design-system/components/badge";
import { ChatComposer, ChatMessages, ChatTopbar } from "@/components/conversation/chat-ui";
import { ChatWork, useChatWork } from "@/components/conversation/chat-work";
import { useDemo } from "@/features/demo/demo-provider";
import { TEAM_CHAT_ID, takeOutgoingMessage, queueOutgoingMessage } from "@/features/conversation/chat-store";
import { isChatSessionCurrent } from "@/features/conversation/chat-cache";
import { chatHref } from "@/features/shell/navigation";
import { useTeamChat } from "@/features/conversation/use-employee-chat";
import { skillsFor } from "@/features/skills/registry";
import type { Employee } from "@/types/domain";
import "@/components/conversation/conversation.css";
import "@/components/conversation/chat.css";
import "@/components/interactive-ui/aiui.css";

/** /chat/geral: one coordination thread, with explicit specialist routing. */
export default function TeamConversationPage() {
  const { ready, employees } = useDemo();

  if (!ready) {
    return <><ChatTopbar><h1>Geral</h1></ChatTopbar><div className="am-chat-skeleton" aria-busy="true"><span /><span /><span /><span className="am-sr-only">Carregando</span></div></>;
  }
  return <TeamConversation team={employees} />;
}

function TeamConversation({ team }: { team: Employee[] }) {
  const router = useRouter();
  const { backendEnabled, chatSession } = useDemo();
  const { messages, loaded, replying, busy, send, runSkill } = useTeamChat();
  const threadRef = useRef<HTMLOListElement>(null);
  const work = useChatWork(team, true);

  // Mensagem escrita em "Nova conversa": entregue uma única vez, depois que o histórico carregou.
  useEffect(() => {
    if (!loaded) return;
    const outgoing = takeOutgoingMessage(chatSession, TEAM_CHAT_ID);
    if (outgoing) void send(outgoing.text);
  }, [chatSession, loaded, send]);

  useEffect(() => {
    const thread = threadRef.current;
    if (thread && !new URLSearchParams(window.location.search).has("revisar")) thread.scrollTop = thread.scrollHeight;
  }, [busy, messages.length, work.count]);

  // Acompanha o texto chegando só se a pessoa já está no fim da conversa.
  const last = messages.at(-1);
  const partialLength = last?.streaming ? last.text.length + 20 * ((last.activities?.length ?? 0) + (last.parts?.length ?? 0)) : 0;
  useEffect(() => {
    const thread = threadRef.current;
    if (thread && partialLength && thread.scrollHeight - thread.scrollTop - thread.clientHeight < 160) thread.scrollTop = thread.scrollHeight;
  }, [partialLength]);

  return (
    <>
      <ChatTopbar actions={!backendEnabled && <Badge tone="warning" dot className="am-chat-topbar__mode">Ambiente local</Badge>}>
        <div><h1>Geral</h1><p>Coordenação da equipe</p></div>
      </ChatTopbar>
      <div className="am-chat-body" data-context="closed">
        <div className="am-chat-column">
          <ol ref={threadRef} className="am-chat-thread" aria-label="Conversa com a equipe" aria-live="polite">
            {loaded && !messages.length && <li className="am-chat-msg" data-author="system"><p className="am-chat-msg__note">Conte o que você precisa. Organizo os próximos passos e indico quem pode ajudar.</p></li>}
            <ChatMessages messages={messages} team={team} replying={busy} replyingIds={replying} onRoute={(id, text) => {
              const employee = team.find((member) => member.id === id);
              if (!employee || !isChatSessionCurrent(chatSession) || busy) return;
              queueOutgoingMessage(chatSession, { employeeId: employee.id, text });
              router.push(chatHref(employee));
            }} actions={{
              run: (ref, input) => {
                if (ref.type !== "skill.run" || input.type !== "skill.run") return;
                const employee = team.find((member) => member.id === ref.employeeId);
                const skill = employee && skillsFor(employee).find((item) => item.id === ref.skillId);
                if (employee && skill) void runSkill(employee, skill, input.values);
              },
            }} />
            {work.count > 0 && <li className="am-chat-msg" data-author="system"><details className="am-coordinator-work">
              <summary>Atividades e aprovações já registradas · {work.count}</summary>
              <ol aria-label="Trabalho já registrado da equipe"><ChatWork work={work} /></ol>
            </details></li>}
          </ol>
          <div className="am-chat-dock">
            <ChatComposer
              placeholder="O que você precisa organizar?"
              mentions={team}
              busy={busy}
              attachments="Anexe arquivos na conversa com o Financeiro"
              onSubmit={(text) => void send(text)}
            />
            <p className="am-chat-dock__note">Uma solicitação, uma resposta. Use @ para falar diretamente com uma pessoa.</p>
          </div>
        </div>
      </div>
    </>
  );
}
