"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChatComposer, ChatTopbar } from "@/components/conversation/chat-ui";
import { useDemo } from "@/features/demo/demo-provider";
import { TEAM_CHAT_ID, queueOutgoingMessage } from "@/features/conversation/chat-store";
import { buildPending } from "@/features/conversation/pending";
import { SkillChips, type SkillSuggestion } from "@/components/conversation/skill-chips";
import { isReady, skillsFor, suggestedSkills } from "@/features/skills/registry";
import { useCapabilities } from "@/features/skills/use-capabilities";
import { TEAM_CHAT_HREF, chatHref } from "@/features/shell/navigation";
import "@/components/conversation/chat.css";

/** Nova conversa: tela inicial da área autenticada (Chat First). */
export default function NewConversationPage() {
  const router = useRouter();
  const { ready, employees, approvals, tasks, integrations, chatSession } = useDemo();
  const pending = buildPending({ approvals, tasks, integrations }).total;

  // Uma habilidade por pessoa: primeiro quem já pode trabalhar agora.
  const { capabilities, loaded } = useCapabilities();
  const offers: SkillSuggestion[] = employees.flatMap((employee) => suggestedSkills(skillsFor(employee), capabilities, 1).map((skill) => ({ skill, employee })));
  const able = new Set(offers.filter(({ skill }) => isReady(skill, capabilities)));
  const suggestions = [...able, ...offers.filter((item) => !able.has(item))].slice(0, 4);

  function pick({ skill, employee }: SkillSuggestion) {
    const owner = employees.find((item) => item.id === employee?.id);
    if (!owner) return;
    queueOutgoingMessage(chatSession, { employeeId: owner.id, text: skill.title, skillId: skill.id });
    router.push(chatHref(owner));
  }

  function start(text: string) {
    queueOutgoingMessage(chatSession, { employeeId: TEAM_CHAT_ID, text });
    router.push(TEAM_CHAT_HREF);
  }

  return (
    <>
      <ChatTopbar>{ready ? <p className="am-chat-topbar__title">Nova conversa</p> : <h1>Nova conversa</h1>}</ChatTopbar>
      {!ready ? (
        <div className="am-chat-skeleton" aria-busy="true"><span /><span /><span /><span className="am-sr-only">Carregando</span></div>
      ) : (
        <section className="am-chat-new" aria-labelledby="am-chat-new-title">
          <div className="am-chat-new__inner">
            <p className="am-chat-new__eyebrow">O trabalho continua.</p>
            <h1 id="am-chat-new-title">O que precisa ser feito?</h1>
            <ChatComposer
              placeholder="Pergunte ou peça uma tarefa para a equipe…"
              mentions={employees}
              autoFocus
              attachments="Anexe arquivos na conversa com o Financeiro"
              onSubmit={start}
            />
            {loaded && <SkillChips items={suggestions} capabilities={capabilities} onPick={pick} />}
            <p className="am-chat-new__note">A mensagem vai para todos. Use @ para falar com uma pessoa só.</p>
            {pending > 0 && <p className="am-chat-new__note"><Link href={TEAM_CHAT_HREF}>{pending} {pending === 1 ? "pendência aguarda" : "pendências aguardam"} você na conversa geral</Link></p>}
          </div>
        </section>
      )}
    </>
  );
}
