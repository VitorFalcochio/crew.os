"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ArrowUp, AtSign, Menu, Paperclip, X } from "lucide-react";
import { IconButton } from "@/design-system/components/button";
import { CharacterPortrait } from "@/design-system/components/character";
import { AftermeMark } from "@/design-system/components/identity";
import { CoordinatorPlan } from "./coordinator-plan";
import { COORDINATOR_ID } from "@/features/conversation/coordinator";
import { DocumentReview } from "./document-review";
import { MessageMarkdown } from "./message-markdown";
import { ActivityTrail } from "@/components/conversation/activity-trail";
import { MessageParts, type PartActions } from "@/components/interactive-ui/message-parts";
import { useShellMenu } from "@/components/shell/app-shell";
import type { StoredChatMessage } from "@/features/conversation/chat-store";
import { firstName, fold, mentionQueryAt } from "@/features/conversation/understanding";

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
  /** Quem pode ser marcado com @. Ausente: sem menções (conversa individual). */
  mentions?: { id: string; name: string; role: string }[];
  id?: string;
}

export function ChatComposer({ placeholder, onSubmit, busy, attachments = true, autoFocus, mentions, id = "am-chat-message" }: ChatComposerProps) {
  const [text, setText] = useState("");
  const [file, setFile] = useState<File>();
  const fileInput = useRef<HTMLInputElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const listId = useId();
  const [caret, setCaret] = useState(0);
  const [active, setActive] = useState(0);
  const [dismissed, setDismissed] = useState<number>();
  const canSend = Boolean((text.trim() || file) && !busy);

  const query = mentions ? mentionQueryAt(text, caret) : undefined;
  const options = query && query.start !== dismissed
    ? [...(mentions ?? []).map((person) => ({ id: person.id, handle: firstName(person.name), detail: person.role, name: person.name })), { id: "todos", handle: "todos", detail: "Toda a equipe", name: "" }]
        .filter((option) => fold(option.handle).startsWith(fold(query.query)))
    : [];
  const current = Math.min(active, options.length - 1);

  function change(value: string, position: number) {
    setText(value);
    setCaret(position);
    setActive(0);
    setDismissed(undefined);
  }

  /** Troca o trecho [start, caret) e devolve o cursor ao campo, depois do texto inserido. */
  function insert(start: number, value: string) {
    const next = text.slice(0, start) + value + text.slice(caret);
    const position = start + value.length;
    change(next, position);
    window.requestAnimationFrame(() => { field.current?.focus(); field.current?.setSelectionRange(position, position); });
  }

  const choose = (handle: string) => { if (query) insert(query.start, `@${handle} `); };

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing) return;
    if (options.length) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        setActive((current + (event.key === "ArrowDown" ? 1 : options.length - 1)) % options.length);
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        choose(options[current].handle);
        return;
      }
      if (event.key === "Escape") { event.preventDefault(); setDismissed(query?.start); return; }
    }
    if (event.key === "Enter" && !event.shiftKey) submit(event);
  }

  function submit(event?: { preventDefault(): void }) {
    event?.preventDefault();
    if (!canSend) return;
    onSubmit(text.trim(), file);
    change("", 0);
    setFile(undefined);
    if (fileInput.current) fileInput.current.value = "";
  }

  return (
    <form className="am-chat-composer" onSubmit={submit}>
      {options.length > 0 && (
        <ul className="am-chat-mentions" id={listId} role="listbox" aria-label="Marcar alguém">
          {options.map((option, index) => (
            <li
              key={option.id} id={`${listId}-${index}`} role="option" aria-selected={index === current}
              onMouseEnter={() => setActive(index)}
              onMouseDown={(event) => { event.preventDefault(); choose(option.handle); }}
            >
              {option.name ? <CharacterPortrait name={option.name} size="xs" /> : <AtSign size={16} aria-hidden="true" />}
              <strong>{option.handle}</strong><span>{option.detail}</span>
            </li>
          ))}
        </ul>
      )}
      {file && (
        <p className="am-chat-composer__file">
          <Paperclip size={13} aria-hidden="true" />{file.name}
          <button type="button" onClick={() => setFile(undefined)} aria-label={`Remover ${file.name}`}><X size={12} /></button>
        </p>
      )}
      <label className="am-sr-only" htmlFor={id}>Mensagem</label>
      <textarea
        ref={field} id={id} rows={1} value={text} placeholder={placeholder} autoFocus={autoFocus}
        onChange={(event) => change(event.target.value, event.target.selectionStart)}
        onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
        onBlur={() => setDismissed(query?.start)}
        onKeyDown={onKeyDown}
        {...(mentions && { "aria-autocomplete": "list" as const, "aria-controls": options.length ? listId : undefined, "aria-activedescendant": options.length ? `${listId}-${current}` : undefined })}
      />
      <div className="am-chat-composer__bar">
        <input ref={fileInput} type="file" accept="application/pdf,image/png,image/jpeg" hidden onChange={(event) => setFile(event.target.files?.[0])} />
        <IconButton
          size="sm" icon={<Paperclip size={16} />}
          label={attachments === true ? "Anexar arquivo" : attachments}
          onClick={() => fileInput.current?.click()}
          disabled={attachments !== true}
        />
        {mentions && (
          <IconButton
            size="sm" icon={<AtSign size={16} />} label="Marcar alguém da equipe"
            onClick={() => insert(caret, /[\p{L}\p{N}@._-]$/u.test(text.slice(0, caret)) ? " @" : "@")}
          />
        )}
        <IconButton type="submit" size="sm" variant="primary" className="am-chat-composer__send" label="Enviar" icon={<ArrowUp size={16} />} disabled={!canSend} />
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------ mensagens */

const timeOf = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : undefined);

export interface ChatMessagesProps {
  messages: StoredChatMessage[];
  /** Conversa individual. */
  employee?: { name: string };
  /** Conversa geral: cada resposta mostra quem falou. */
  team?: { id: string; name: string }[];
  replying?: boolean;
  /** Na geral, quem ainda está respondendo. */
  replyingIds?: string[];
  /** Ações dos blocos (ex.: enviar o formulário de uma habilidade). */
  actions?: PartActions;
  onRoute?: (employeeId: string, text: string) => void;
}

export function ChatMessages({ messages, employee, team, replying, replyingIds = [], actions, onRoute }: ChatMessagesProps) {
  const authorOf = (id?: string) => id === COORDINATOR_ID ? "Afterme Coordinator" : team?.find((member) => member.id === id)?.name ?? employee?.name ?? "Funcionário";
  // Quem já começou a escrever aparece na própria mensagem, sem os pontinhos.
  const writing = messages.filter((message) => message.streaming);
  const waitingIds = replyingIds.filter((id) => !writing.some((message) => message.employeeId === id));
  const waiting = waitingIds.map(authorOf);
  const waitingLabel = waiting.length ? `${new Intl.ListFormat("pt-BR").format(waiting)} ${waiting.length === 1 ? "está" : "estão"} respondendo` : team ? "Lendo a sua mensagem" : `${authorOf()} está respondendo`;
  return (
    <>
      {messages.map((message) => message.from === "system" ? (
        <li key={message.id} className="am-chat-msg" data-author="system"><p className="am-chat-msg__note">{message.text}</p></li>
      ) : (
        <li key={message.id} className="am-chat-msg" data-author={message.from} aria-busy={message.streaming}>
          {/* Na individual o autor é só para leitores de tela; o horário aparece ao passar o mouse. */}
          {team && message.from === "employee"
            ? <p className="am-chat-msg__author">{message.employeeId === COORDINATOR_ID ? <AftermeMark size={20} /> : <CharacterPortrait name={authorOf(message.employeeId)} size="xs" />}{authorOf(message.employeeId)}</p>
            : <span className="am-sr-only">{message.from === "employee" ? authorOf() : "Você"}:</span>}
          {message.activities && <ActivityTrail activities={message.activities} live={message.streaming} />}
          {message.text && (message.from === "user" ? <p className="am-chat-msg__text">{message.text}</p> : <MessageMarkdown text={message.text} />)}
          {message.documentReview && <DocumentReview value={message.documentReview} />}
          {message.coordination && <CoordinatorPlan value={message.coordination} team={team ?? []} onRoute={onRoute} />}
          {message.parts && message.parts.length > 0 && <MessageParts parts={message.parts} actions={actions} />}
          {message.streaming && !message.text && !message.activities?.some((item) => item.state === "running") && <p className="am-chat-msg__typing" aria-hidden="true"><i /><i /><i /></p>}
          {timeOf(message.at) && <time className="am-chat-msg__time" dateTime={message.at}>{timeOf(message.at)}</time>}
        </li>
      ))}
      {replying && (waiting.length > 0 || !writing.length) && (
        <li className="am-chat-msg" data-author="employee" aria-label={waitingLabel}>
          {team && waiting.length > 0 && <p className="am-chat-msg__author" aria-hidden="true">{waitingLabel}</p>}
          <p className="am-chat-msg__typing" aria-hidden="true"><i /><i /><i /></p>
        </li>
      )}
    </>
  );
}
