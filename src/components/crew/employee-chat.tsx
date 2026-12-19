"use client";

import { useEffect, useRef, useState } from "react";
import { LoaderCircle, Paperclip, Send, X } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { useDemo } from "@/features/demo/demo-provider";
import { chatSuggestionsFor, useEmployeeChat } from "@/features/conversation/use-employee-chat";
import { chatHref } from "@/features/shell/navigation";
import type { Employee } from "@/types/domain";

export function EmployeeChat({ employee }: { employee: Employee }) {
  const { account } = useDemo();
  const { messages, replying, send } = useEmployeeChat(employee);
  const [message, setMessage] = useState("");
  const [attachment, setAttachment] = useState<File | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  async function sendMessage(text = message) {
    if ((!text.trim() && !attachment) || replying) return;
    const attachmentName = attachment?.name;
    setMessage("");
    setAttachment(null);
    await send(text, attachmentName);
  }

  const userInitials = account.name.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase();

  return (
    <section className="employee-chat">
      <header className="employee-chat-head">
        <Avatar initials={employee.initials} color={employee.color} size="md" status={employee.status} />
        <div><h2>{employee.name}</h2><p>{employee.role} · contexto e memória exclusivos</p></div>
        <span><i /> Disponível</span>
      </header>
      <div className="employee-chat-suggestions">
        {chatSuggestionsFor(employee.id).map((suggestion) => <button key={suggestion} onClick={() => void sendMessage(suggestion)} disabled={replying}>{suggestion}</button>)}
      </div>
      <div className="employee-chat-messages" aria-live="polite">
        {messages.map((item) => (
          <div className={`employee-chat-row ${item.from}`} key={item.id}>
            {item.from === "employee" ? <Avatar initials={employee.initials} color={employee.color} size="sm" /> : <span className="employee-chat-user-avatar">{userInitials}</span>}
            <div><strong>{item.from === "employee" ? employee.name : "Você"}</strong><p>{item.text || (item.streaming ? "Trabalhando no pedido…" : "")}{item.parts && item.parts.length > 0 && <> <Link href={chatHref(employee)}>Abrir a entrega na conversa</Link></>}</p></div>
          </div>
        ))}
        {replying && <div className="employee-chat-row employee typing"><Avatar initials={employee.initials} color={employee.color} size="sm" /><div><strong>{employee.name}</strong><p><i /><i /><i /></p></div></div>}
        <div ref={endRef} />
      </div>
      {attachment && <div className="attachment-preview"><Paperclip size={13} /><span>{attachment.name}</span><button onClick={() => setAttachment(null)} aria-label="Remover anexo"><X size={12} /></button></div>}
      <div className="employee-chat-compose">
        <input ref={fileInput} type="file" hidden onChange={(event) => setAttachment(event.target.files?.[0] ?? null)} />
        <button className="icon-button" aria-label="Anexar arquivo" onClick={() => fileInput.current?.click()}><Paperclip size={16} /></button>
        <textarea value={message} onChange={(event) => setMessage(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void sendMessage(); } }} placeholder={`Pergunte algo para ${employee.name}...`} rows={1} />
        <Button onClick={() => void sendMessage()} disabled={replying || (!message.trim() && !attachment)} aria-label="Enviar mensagem">{replying ? <LoaderCircle className="spin" size={15} /> : <Send size={15} />}</Button>
      </div>
      <footer>As respostas respeitam as permissões de {employee.name}. Ações externas continuam exigindo aprovação.</footer>
    </section>
  );
}
