"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { PanelRight, UserRoundX } from "lucide-react";
import { Badge } from "@/design-system/components/badge";
import { IconButton, buttonClassName } from "@/design-system/components/button";
import { CharacterPortrait } from "@/design-system/components/character";
import { EmptyState } from "@/design-system/components/identity";
import { ChatComposer, ChatMessages, ChatTopbar } from "@/components/conversation/chat-ui";
import { SkillChips } from "@/components/conversation/skill-chips";
import { ContextPanel } from "@/components/conversation/context-panel";
import { ChatWork, useChatWork } from "@/components/conversation/chat-work";
import { useDemo } from "@/features/demo/demo-provider";
import { takeOutgoingMessage } from "@/features/conversation/chat-store";
import { attachmentSupport } from "@/features/conversation/work";
import { useEmployeeChat } from "@/features/conversation/use-employee-chat";
import { skillsFor, suggestedSkills } from "@/features/skills/registry";
import { useCapabilities } from "@/features/skills/use-capabilities";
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
  if (!employee) {
    return (
      <>
        <ChatTopbar><h1>Conversa</h1></ChatTopbar>
        <div className="am-chat-state">
          <EmptyState
            icon={<UserRoundX size={20} />}
            title="Funcionário não encontrado"
            description="Este endereço não corresponde a ninguém da sua equipe."
            action={<Link href="/chat" className={buttonClassName({ size: "sm" })}>Nova conversa</Link>}
          />
        </div>
      </>
    );
  }
  // A chave reinicia o estado ao trocar de funcionário (o histórico de um nunca vaza para outro).
  return <Conversation key={employee.id} employee={employee} />;
}

function Conversation({ employee }: { employee: Employee }) {
  const { backendEnabled, tasks, activities, processFinancialDocuments, chatSession } = useDemo();
  const { messages, loaded, replying, send, append, runSkill } = useEmployeeChat(employee);
  const { capabilities, loaded: capabilitiesLoaded } = useCapabilities();
  const [contextOpen, setContextOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const threadRef = useRef<HTMLOListElement>(null);
  const work = useChatWork([employee]);
  const attachments = attachmentSupport(employee, backendEnabled);

  // Mensagem escrita em "Nova conversa": entregue uma única vez, depois que o histórico carregou.
  useEffect(() => {
    if (!loaded) return;
    const outgoing = takeOutgoingMessage(chatSession, employee.id);
    if (!outgoing) return;
    const skill = outgoing.skillId && skillsFor(employee).find((item) => item.id === outgoing.skillId);
    void (skill ? runSkill(skill) : send(outgoing.text));
  }, [chatSession, employee, loaded, runSkill, send]);

  useEffect(() => {
    const thread = threadRef.current;
    if (thread && !new URLSearchParams(window.location.search).has("revisar")) thread.scrollTop = thread.scrollHeight;
  }, [messages.length, replying, work.count]);

  // Acompanha o texto chegando só se a pessoa já está no fim da conversa.
  const last = messages.at(-1);
  const partialLength = last?.streaming ? last.text.length + 20 * ((last.activities?.length ?? 0) + (last.parts?.length ?? 0)) : 0;
  useEffect(() => {
    const thread = threadRef.current;
    if (thread && partialLength && thread.scrollHeight - thread.scrollTop - thread.clientHeight < 160) thread.scrollTop = thread.scrollHeight;
  }, [partialLength]);

  async function submit(text: string, file?: File) {
    if (file) {
      if (attachments !== true) return;
      append(`Anexo: ${file.name}${text ? ` · ${text}` : ""}`);
      setUploading(true);
      try {
        const result = await processFinancialDocuments([file], employee.id);
        for (const documentReview of result.documents ?? []) append("Confira os dados extraídos antes de aprovar o lançamento.", "employee", { documentReview });
      } catch (error) {
        append(`O documento não foi processado: ${error instanceof Error ? error.message : "erro desconhecido"}.`, "system");
      } finally {
        setUploading(false);
      }
      return;
    }
    void send(text);
  }

  const onlyGreeting = !messages.some((message) => message.from === "user");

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
            <ChatMessages messages={messages} employee={employee} replying={replying} actions={{
              run: (ref, input) => {
                const skill = ref.type === "skill.run" && skillsFor(employee).find((item) => item.id === ref.skillId);
                if (skill && input.type === "skill.run") void runSkill(skill, input.values);
              },
            }} />
            <ChatWork work={work} />
          </ol>
          <div className="am-chat-dock">
            <ChatComposer
              placeholder={`Mensagem para ${employee.name}…`}
              busy={replying || uploading}
              attachments={attachments}
              onSubmit={(text, file) => void submit(text, file)}
            />
            {onlyGreeting && capabilitiesLoaded && <SkillChips items={suggestedSkills(skillsFor(employee), capabilities).map((skill) => ({ skill }))} capabilities={capabilities} disabled={replying} onPick={({ skill }) => void runSkill(skill)} />}
            <p className="am-chat-dock__note">Pergunte ou peça uma tarefa. Ações externas sempre pedem a sua aprovação.</p>
          </div>
        </div>
        {contextOpen && <ContextPanel employee={employee} tasks={tasks} activities={activities} capabilities={capabilities} onClose={() => setContextOpen(false)} />}
      </div>
    </>
  );
}
