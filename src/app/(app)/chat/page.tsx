"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { UserPlus } from "lucide-react";
import { buttonClassName } from "@/design-system/components/button";
import { AftermeMark, EmptyState } from "@/design-system/components/identity";
import { CharacterFigure, characterAsset, characterIdFor } from "@/design-system/components/character";
import { ChatComposer, ChatTopbar, IntentSwitch } from "@/components/conversation/chat-ui";
import { useDemo } from "@/features/demo/demo-provider";
import { queueOutgoingMessage, type ChatIntent } from "@/features/conversation/chat-store";
import { buildPending } from "@/features/conversation/pending";
import { chatSuggestionsFor } from "@/features/conversation/use-employee-chat";
import { chatHref } from "@/features/shell/navigation";
import type { Employee } from "@/types/domain";
import "@/components/conversation/chat.css";

/** Nova conversa: tela inicial da área autenticada (Chat First). */
export default function NewConversationPage() {
  const router = useRouter();
  const { ready, employees, approvals, tasks, integrations } = useDemo();
  const hired = employees.filter((employee) => employee.hired);
  const [selected, setSelected] = useState<string>();
  const [intent, setIntent] = useState<ChatIntent>("ask");
  const target = hired.find((employee) => employee.id === selected) ?? hired[0];
  const pending = buildPending({ approvals, tasks, integrations }).total;

  function start(employee: Employee, text: string, as: ChatIntent = "ask") {
    queueOutgoingMessage({ employeeId: employee.id, text, intent: as });
    router.push(chatHref(employee));
  }

  return (
    <>
      <ChatTopbar>{ready && target ? <p className="am-chat-topbar__title">Nova conversa</p> : <h1>Nova conversa</h1>}</ChatTopbar>
      {!ready ? (
        <div className="am-chat-skeleton" aria-busy="true"><span /><span /><span /><span className="am-sr-only">Carregando</span></div>
      ) : !target ? (
        <div className="am-chat-state">
          <EmptyState
            icon={<UserPlus size={20} />}
            title="Sua equipe ainda está vazia"
            description="Contrate um funcionário digital para começar a conversar e delegar."
            action={<Link href="/catalogo" className={buttonClassName({ size: "sm" })}>Contratar funcionário</Link>}
          />
        </div>
      ) : (
        <section className="am-chat-new" aria-labelledby="am-chat-new-title">
          <div className="am-chat-new__inner">
            {characterAsset(characterIdFor(target.name), "waving") ? <CharacterFigure className="am-chat-new__figure" name={target.name} pose="waving" height={168} /> : <AftermeMark size={30} />}
            <h1 id="am-chat-new-title">O que precisa ser feito?</h1>
            <ChatComposer
              placeholder={intent === "delegate" ? `Descreva a tarefa para ${target.name}…` : `Pergunte algo para ${target.name}…`}
              submitLabel={intent === "delegate" ? "Delegar tarefa" : "Enviar"}
              autoFocus
              attachments="Anexe arquivos dentro da conversa com o funcionário"
              onSubmit={(text) => start(target, text, intent)}
            >
              <IntentSwitch value={intent} onChange={setIntent} />
              <label className="am-chat-select">
                <span>Para</span>
                <select value={target.id} onChange={(event) => setSelected(event.target.value)} aria-label="Funcionário">
                  {hired.map((employee) => <option key={employee.id} value={employee.id}>{employee.name}</option>)}
                </select>
              </label>
            </ChatComposer>
            <ul className="am-chat-chips" aria-label="Sugestões">
              {chatSuggestionsFor(target.id).map((suggestion) => <li key={suggestion}><button type="button" onClick={() => start(target, suggestion)}>{suggestion}</button></li>)}
            </ul>
            {pending > 0 && <p className="am-chat-new__note"><Link href="/pendencias">{pending} {pending === 1 ? "pendência aguarda" : "pendências aguardam"} você na Central de pendências</Link></p>}
          </div>
        </section>
      )}
    </>
  );
}
