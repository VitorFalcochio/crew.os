"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowUp, Inbox, Menu, Moon, PanelRight, Paperclip, Plus, Settings, Sun, UserPlus, X } from "lucide-react";
import { AftermeMark, Avatar, Badge, Button, CharacterPortrait, IconButton, Logo, StatusBadge, ThemeRoot, avatarStatusFor } from "@/design-system";
import { applyTheme, useProductTheme } from "@/components/layout/theme-toggle";
import { MessageBlocks } from "@/components/conversation/message-blocks";
import { CAPABILITY_STAGE_LABEL, type ConversationMessage } from "@/features/conversation/blocks";
import { getEmployeeCapabilities } from "@/features/crew/capabilities";
import { ANA_CONVERSATION, CARLOS_CONVERSATION, PROTOTYPE_HISTORY, PROTOTYPE_PENDING, PROTOTYPE_TEAM, type PrototypeEmployee } from "./fixtures";
import "@/components/conversation/conversation.css";
import "./prototype.css";

export type PrototypeView = "nova" | "conversa" | "pendencias";

const brl = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const PROTOTYPE_REPLY = "Protótipo: respostas não são geradas aqui. No produto, a mensagem segue para o runtime único da Fase 1.";

function employeeById(id: string) {
  return PROTOTYPE_TEAM.find((employee) => employee.id === id) ?? PROTOTYPE_TEAM[0];
}

/** <dialog> modal controlado: Esc e clique no fundo fecham. */
function useDialog(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const handleClose = () => onClose();
    const handleClick = (event: MouseEvent) => { if (event.target === dialog) dialog.close(); };
    dialog.addEventListener("close", handleClose);
    dialog.addEventListener("click", handleClick);
    return () => { dialog.removeEventListener("close", handleClose); dialog.removeEventListener("click", handleClick); };
  }, [onClose]);
  return ref;
}

export function ChatFirstPrototype({ initialView, initialPanel }: { initialView: PrototypeView; initialPanel: boolean }) {
  const theme = useProductTheme();
  const [view, setView] = useState<PrototypeView>(initialView);
  const [employeeId, setEmployeeId] = useState("ana");
  const [conversations, setConversations] = useState<Record<string, ConversationMessage[]>>({ ana: ANA_CONVERSATION, carlos: CARLOS_CONVERSATION });
  const [panelOpen, setPanelOpen] = useState(initialPanel);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerRef = useDialog(drawerOpen, () => setDrawerOpen(false));
  const employee = employeeById(employeeId);

  function openConversation(id: string) {
    setEmployeeId(id);
    setView("conversa");
    setDrawerOpen(false);
  }

  function go(next: PrototypeView) {
    setView(next);
    setDrawerOpen(false);
  }

  function send(id: string, text: string, fileName?: string) {
    const blocks: ConversationMessage["blocks"] = [];
    if (fileName) blocks.push({ kind: "attachment", files: [{ name: fileName }] });
    if (text) blocks.push({ kind: "text", text });
    const now = new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    setConversations((current) => ({
      ...current,
      [id]: [...(current[id] ?? []), { id: crypto.randomUUID(), author: "user", createdAt: now, blocks }, { id: crypto.randomUUID(), author: "system", createdAt: now, blocks: [{ kind: "text", text: PROTOTYPE_REPLY }] }],
    }));
    openConversation(id);
  }

  function decide(approvalId: string, decision: "aprovada" | "recusada" | "ajuste solicitado") {
    setConversations((current) => Object.fromEntries(Object.entries(current).map(([key, messages]) => [key, messages.map((message) => ({
      ...message,
      blocks: message.blocks.map((block) => block.kind === "approval" && block.approvalId === approvalId ? { ...block, status: decision } : block),
    }))])));
  }

  const sidebar = (
    <Sidebar
      view={view}
      employeeId={employeeId}
      theme={theme}
      onNew={() => go("nova")}
      onOpen={openConversation}
      onPending={() => go("pendencias")}
    />
  );

  const title = view === "conversa" ? employee.name : view === "pendencias" ? "Central de pendências" : "Nova conversa";

  return (
    <ThemeRoot className="cf" data-view={view} data-panel={view === "conversa" && panelOpen ? "open" : "closed"}>
      <p className="cf-ribbon">Protótipo isolado · dados ilustrativos · nenhuma ação é executada</p>
      <div className="cf-frame">
        <aside className="cf-sidebar" aria-label="Barra lateral">{sidebar}</aside>
        <dialog ref={drawerRef} className="cf-drawer" aria-label="Menu">
          {drawerOpen && <>{sidebar}<IconButton className="cf-drawer__close" label="Fechar menu" icon={<X size={16} />} onClick={() => setDrawerOpen(false)} /></>}
        </dialog>

        <main className="cf-main" id="conteudo">
          <header className="cf-topbar">
            <IconButton className="cf-topbar__menu" label="Abrir menu" icon={<Menu size={18} />} onClick={() => setDrawerOpen(true)} />
            {view === "conversa" ? (
              <div className="cf-topbar__who">
                <CharacterPortrait name={employee.name} size="sm" employeeStatus={employee.status} />
                <div><h1>{employee.name}</h1><p>{employee.role}</p></div>
              </div>
            ) : <h1 className="cf-topbar__title">{title}</h1>}
            {view === "conversa" && <IconButton label={panelOpen ? "Fechar contexto" : "Abrir contexto"} aria-expanded={panelOpen} aria-controls="cf-context" icon={<PanelRight size={17} />} onClick={() => setPanelOpen((open) => !open)} />}
          </header>

          {view === "nova" && <NewConversation onSend={send} />}
          {view === "conversa" && <Conversation employee={employee} messages={conversations[employeeId] ?? []} onSend={(text, file) => send(employeeId, text, file)} onDecide={decide} />}
          {view === "pendencias" && <PendingCenter onOpen={openConversation} />}
        </main>

        {view === "conversa" && panelOpen && <ContextPanel employee={employee} onClose={() => setPanelOpen(false)} />}
      </div>
    </ThemeRoot>
  );
}

/* ------------------------------------------------------------------ sidebar */

function Sidebar({ view, employeeId, theme, onNew, onOpen, onPending }: {
  view: PrototypeView; employeeId: string; theme: "light" | "dark";
  onNew: () => void; onOpen: (id: string) => void; onPending: () => void;
}) {
  const pendingCount = PROTOTYPE_PENDING.approvals.length + PROTOTYPE_PENDING.failed.length;
  return (
    <div className="cf-side">
      <div className="cf-side__brand"><Logo /></div>
      <Button variant="secondary" size="sm" block leadingIcon={<Plus size={15} />} onClick={onNew} aria-current={view === "nova" ? "page" : undefined}>Nova conversa</Button>

      <nav className="cf-side__nav" aria-label="Conversas">
        <h2 className="cf-side__label">Minha equipe</h2>
        <ul>
          {PROTOTYPE_TEAM.map((member) => (
            <li key={member.id}>
              <button type="button" className="cf-side__item" onClick={() => onOpen(member.id)} aria-current={view === "conversa" && employeeId === member.id ? "page" : undefined}>
                <CharacterPortrait name={member.name} size="xs" employeeStatus={member.status} />
                <span>{member.name}</span>
                {avatarStatusFor(member.status) === "waiting" && <span className="cf-side__dot" aria-label="aguarda você" />}
              </button>
            </li>
          ))}
          <li><Link href="/store" className="cf-side__item cf-side__item--muted"><UserPlus size={15} aria-hidden="true" /><span>Contratar funcionário</span></Link></li>
        </ul>

        <h2 className="cf-side__label">Histórico</h2>
        {PROTOTYPE_HISTORY.map((group) => (
          <div key={group.group} className="cf-side__group">
            <h3>{group.group}</h3>
            <ul>{group.items.map((item) => <li key={item.id}><button type="button" className="cf-side__item cf-side__item--thread" onClick={() => onOpen(item.employeeId)}><span>{item.title}</span></button></li>)}</ul>
          </div>
        ))}
      </nav>

      <div className="cf-side__foot">
        <button type="button" className="cf-side__item" onClick={onPending} aria-current={view === "pendencias" ? "page" : undefined}>
          <Inbox size={15} aria-hidden="true" /><span>Central de pendências</span><Badge tone="warning" className="cf-side__count">{pendingCount}</Badge>
        </button>
        <Link href="/configuracoes" className="cf-side__item"><Settings size={15} aria-hidden="true" /><span>Configurações</span></Link>
        <div className="cf-side__user">
          <Avatar name="Seu nome" size="sm" />
          <div><strong>Seu nome</strong><small>Sua empresa</small></div>
          <IconButton size="sm" label={theme === "light" ? "Usar tema escuro" : "Usar tema claro"} icon={theme === "light" ? <Moon size={15} /> : <Sun size={15} />} onClick={() => applyTheme(theme === "light" ? "dark" : "light")} />
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ composer */

function Composer({ placeholder, onSend, children, autoFocus }: { placeholder: string; onSend: (text: string, fileName?: string) => void; children?: ReactNode; autoFocus?: boolean }) {
  const [text, setText] = useState("");
  const [file, setFile] = useState<string>();
  const fileInput = useRef<HTMLInputElement>(null);
  const canSend = Boolean(text.trim() || file);

  function submit(event?: { preventDefault(): void }) {
    event?.preventDefault();
    if (!canSend) return;
    onSend(text.trim(), file);
    setText("");
    setFile(undefined);
  }

  return (
    <form className="cf-composer" onSubmit={submit}>
      {file && <p className="cf-composer__file"><Paperclip size={13} aria-hidden="true" />{file}<button type="button" onClick={() => setFile(undefined)} aria-label={`Remover ${file}`}><X size={12} /></button></p>}
      <label className="am-sr-only" htmlFor="cf-message">Mensagem</label>
      <textarea
        id="cf-message" rows={1} value={text} placeholder={placeholder} autoFocus={autoFocus}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) submit(event); }}
      />
      <div className="cf-composer__bar">
        <input ref={fileInput} type="file" hidden onChange={(event) => setFile(event.target.files?.[0]?.name)} />
        <IconButton size="sm" label="Anexar arquivo" icon={<Paperclip size={16} />} onClick={() => fileInput.current?.click()} />
        {children}
        <IconButton type="submit" size="sm" variant="primary" className="cf-composer__send" label="Enviar" icon={<ArrowUp size={16} />} disabled={!canSend} />
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------ nova conversa */

function NewConversation({ onSend }: { onSend: (employeeId: string, text: string, fileName?: string) => void }) {
  const [to, setTo] = useState("ana");
  const pending = PROTOTYPE_PENDING.approvals.length + PROTOTYPE_PENDING.failed.length;
  return (
    <section className="cf-new" aria-labelledby="cf-new-title">
      <div className="cf-new__inner">
        <AftermeMark size={30} />
        <h2 id="cf-new-title">O que precisa ser feito?</h2>
        <Composer placeholder="Peça, pergunte ou delegue…" onSend={(text, file) => onSend(to, text, file)} autoFocus>
          <label className="cf-composer__to">
            <span>Para</span>
            <select value={to} onChange={(event) => setTo(event.target.value)} aria-label="Funcionário">
              {PROTOTYPE_TEAM.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
            </select>
          </label>
        </Composer>
        <ul className="cf-new__suggestions" aria-label="Sugestões">
          {["Quais clientes estão com pagamento atrasado?", "Quais contas vencem esta semana?", "Cotar material de escritório"].map((suggestion) => (
            <li key={suggestion}><button type="button" onClick={() => onSend(suggestion.startsWith("Cotar") ? "carlos" : "ana", suggestion)}>{suggestion}</button></li>
          ))}
        </ul>
        {pending > 0 && <p className="cf-new__pending">{pending} {pending === 1 ? "pendência aguarda" : "pendências aguardam"} você na Central de pendências.</p>}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ conversa */

function Conversation({ employee, messages, onSend, onDecide }: {
  employee: PrototypeEmployee; messages: ConversationMessage[];
  onSend: (text: string, fileName?: string) => void; onDecide: (approvalId: string, decision: "aprovada" | "recusada" | "ajuste solicitado") => void;
}) {
  const listRef = useRef<HTMLOListElement>(null);
  useEffect(() => { const list = listRef.current; if (list) list.scrollTop = list.scrollHeight; }, [messages.length]);
  return (
    <section className="cf-thread" aria-label={`Conversa com ${employee.name}`}>
      <ol ref={listRef} className="cf-thread__messages" aria-live="polite">
        {messages.map((message) => (
          <li key={message.id} className="cf-msg" data-author={message.author}>
            {message.author === "employee" && (
              <header className="cf-msg__head"><CharacterPortrait name={employee.name} size="xs" /><strong>{employee.name}</strong><time>{message.createdAt}</time></header>
            )}
            {message.author === "user" && <span className="am-sr-only">Você, {message.createdAt}:</span>}
            <MessageBlocks blocks={message.blocks} actions={{ onApprovalDecision: onDecide }} />
          </li>
        ))}
      </ol>
      <div className="cf-thread__composer">
        <Composer placeholder={`Mensagem para ${employee.name}…`} onSend={onSend} />
        <p className="cf-thread__note">Ações externas sempre pedem a sua aprovação.</p>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ painel contextual */

function ContextPanel({ employee, onClose }: { employee: PrototypeEmployee; onClose: () => void }) {
  const catalog = getEmployeeCapabilities({ id: employee.id, name: employee.name, role: employee.role, department: "" });
  const byStage = (["available", "validation", "planned"] as const).map((stage) => ({ stage, items: catalog.capabilities.filter((capability) => capability.stage === stage) })).filter((group) => group.items.length > 0);
  return (
    <aside className="cf-context" id="cf-context" aria-label={`Contexto de ${employee.name}`}>
      <header className="cf-context__head">
        <h2>Contexto</h2>
        <IconButton size="sm" label="Fechar contexto" icon={<X size={15} />} onClick={onClose} />
      </header>
      <div className="cf-context__who">
        <CharacterPortrait name={employee.name} size="xl" employeeStatus={employee.status} />
        <div><strong>{employee.name}</strong><span>{employee.role}</span><StatusBadge status={employee.status} /></div>
      </div>
      <section className="cf-context__section">
        <h3>Competências</h3>
        <p className="cf-context__hint">Catálogo real de {employee.name}. Nada aqui está marcado como disponível em produção.</p>
        {byStage.map((group) => (
          <details key={group.stage}>
            <summary>{CAPABILITY_STAGE_LABEL[group.stage]} <span>{group.items.length}</span></summary>
            <ul>{group.items.map((capability) => <li key={capability.key}>{capability.title}</li>)}</ul>
          </details>
        ))}
      </section>
      <section className="cf-context__section">
        <h3>Em andamento</h3>
        <div className="cf-context__task"><span>Cobrança · Metalúrgica Exemplo</span><StatusBadge status="aguardando aprovação" /></div>
        <p className="cf-context__row"><span>Valor aguardando decisão</span><strong>{brl(9870)}</strong></p>
      </section>
      <section className="cf-context__section cf-context__links">
        <h3>Configurar</h3>
        <Link href={`/equipe/${employee.id}`}>Perfil completo, memória e ferramentas</Link>
        <Link href="/configuracoes?tab=operacao">Autonomia e permissões</Link>
        <Link href="/configuracoes?tab=integracoes">Integrações</Link>
      </section>
    </aside>
  );
}

/* ------------------------------------------------------------------ central de pendências */

function PendingCenter({ onOpen }: { onOpen: (employeeId: string) => void }) {
  return (
    <section className="cf-pending" aria-label="Central de pendências">
      <div className="cf-pending__inner">
        <p className="cf-pending__lead">O que depende de você, de todas as conversas.</p>
        <h2 className="cf-pending__label">Aguardando sua aprovação</h2>
        <ul>
          {PROTOTYPE_PENDING.approvals.map((item) => (
            <li key={item.approvalId} className="cf-pending__item">
              <CharacterPortrait name={employeeById(item.employeeId).name} size="sm" />
              <div><strong>{item.title}</strong><span>{employeeById(item.employeeId).name} · {item.conversation} · {brl(item.amount)}</span></div>
              <Badge tone="warning">Risco {item.risk}</Badge>
              <Button size="sm" variant="secondary" onClick={() => onOpen(item.employeeId)}>Abrir conversa</Button>
            </li>
          ))}
        </ul>
        <h2 className="cf-pending__label">Precisa de atenção</h2>
        <ul>
          {PROTOTYPE_PENDING.failed.map((item) => (
            <li key={item.title} className="cf-pending__item">
              <CharacterPortrait name={employeeById(item.employeeId).name} size="sm" />
              <div><strong>{item.title}</strong><span>{item.reason}</span></div>
              <StatusBadge status="falhou" />
              <Button size="sm" variant="secondary" onClick={() => onOpen(item.employeeId)}>Abrir conversa</Button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
