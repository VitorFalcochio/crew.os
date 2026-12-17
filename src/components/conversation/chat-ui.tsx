"use client";

import { useRef, useState, type ReactNode } from "react";
import { ArrowUp, Menu, Paperclip, X } from "lucide-react";
import { IconButton } from "@/design-system/components/button";
import { CharacterPortrait } from "@/design-system/components/character";
import { useShellMenu } from "@/components/shell/app-shell";
import type { ChatIntent, StoredChatMessage } from "@/features/conversation/chat-store";

/* ------------------------------------------------------------------ barra superior */

export function ChatTopbar({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  const { openMenu, menuOpen } = useShellMenu();
  return (
    <header className="am-chat-topbar">
      <IconButton className="am-chat-topbar__menu" label="Abrir menu" icon={<Menu size={18} />} onClick={openMenu} aria-expanded={menuOpen} aria-controls="am-shell-drawer" />
      <div className="am-chat-topbar__main">{children}</div>
      {actions && <div className="am-chat-topbar__actions">{actions}</div>}
    </header>
  );
}

/* ------------------------------------------------------------------ campo de mensagem */

export interface ChatComposerProps {
  placeholder: string;
  onSubmit: (text: string, file?: File) => void;
  busy?: boolean;
  /** Anexo permitido? Uma string explica por que não (vira a dica do botão desativado). */
  attachments?: true | string;
  autoFocus?: boolean;
  /** Controles extras na barra do campo (destinatário, modo). */
  children?: ReactNode;
  submitLabel?: string;
  id?: string;
}

export function ChatComposer({ placeholder, onSubmit, busy, attachments = true, autoFocus, children, submitLabel = "Enviar", id = "am-chat-message" }: ChatComposerProps) {
  const [text, setText] = useState("");
  const [file, setFile] = useState<File>();
  const fileInput = useRef<HTMLInputElement>(null);
  const canSend = Boolean((text.trim() || file) && !busy);

  function submit(event?: { preventDefault(): void }) {
    event?.preventDefault();
    if (!canSend) return;
    onSubmit(text.trim(), file);
    setText("");
    setFile(undefined);
    if (fileInput.current) fileInput.current.value = "";
  }

  return (
    <form className="am-chat-composer" onSubmit={submit}>
      {file && (
        <p className="am-chat-composer__file">
          <Paperclip size={13} aria-hidden="true" />{file.name}
          <button type="button" onClick={() => setFile(undefined)} aria-label={`Remover ${file.name}`}><X size={12} /></button>
        </p>
      )}
      <label className="am-sr-only" htmlFor={id}>Mensagem</label>
      <textarea
        id={id} rows={1} value={text} placeholder={placeholder} autoFocus={autoFocus}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) submit(event); }}
      />
      <div className="am-chat-composer__bar">
        <input ref={fileInput} type="file" hidden onChange={(event) => setFile(event.target.files?.[0])} />
        <IconButton
          size="sm" icon={<Paperclip size={16} />}
          label={attachments === true ? "Anexar arquivo" : attachments}
          onClick={() => fileInput.current?.click()}
          disabled={attachments !== true}
        />
        {children}
        <IconButton type="submit" size="sm" variant="primary" className="am-chat-composer__send" label={submitLabel} icon={<ArrowUp size={16} />} disabled={!canSend} />
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------ mensagens */

const timeOf = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : undefined);

export function ChatMessages({ messages, employee, replying }: { messages: StoredChatMessage[]; employee: { name: string; status?: string }; replying?: boolean }) {
  return (
    <>
      {messages.map((message) => message.from === "system" ? (
        <li key={message.id} className="am-chat-msg" data-author="system"><p className="am-chat-msg__note">{message.text}</p></li>
      ) : (
        <li key={message.id} className="am-chat-msg" data-author={message.from}>
          {message.from === "employee"
            ? <header className="am-chat-msg__head"><CharacterPortrait name={employee.name} size="xs" /><strong>{employee.name}</strong>{timeOf(message.at) && <time dateTime={message.at}>{timeOf(message.at)}</time>}</header>
            : <span className="am-sr-only">Você{timeOf(message.at) ? `, ${timeOf(message.at)}` : ""}:</span>}
          <p className="am-chat-msg__text">{message.text}</p>
        </li>
      ))}
      {replying && (
        <li className="am-chat-msg" data-author="employee" aria-label={`${employee.name} está respondendo`}>
          <header className="am-chat-msg__head"><CharacterPortrait name={employee.name} size="xs" /><strong>{employee.name}</strong></header>
          <p className="am-chat-msg__typing" aria-hidden="true"><i /><i /><i /></p>
        </li>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ perguntar ou delegar */

/** Perguntar (resposta na conversa) ou Delegar (vira tarefa). */
export function IntentSwitch({ value, onChange }: { value: ChatIntent; onChange: (value: ChatIntent) => void }) {
  return (
    <fieldset className="am-chat-mode">
      <legend className="am-sr-only">Tipo de mensagem</legend>
      {([["ask", "Perguntar"], ["delegate", "Delegar"]] as const).map(([option, label]) => (
        <label key={option}>
          <input type="radio" name="am-chat-intent" value={option} checked={value === option} onChange={() => onChange(option)} />
          <span>{label}</span>
        </label>
      ))}
    </fieldset>
  );
}
