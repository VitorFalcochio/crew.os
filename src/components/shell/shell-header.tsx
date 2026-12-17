"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, CheckCircle2, Clock3, Menu, Plus, Search, X } from "lucide-react";
import { Breadcrumbs } from "@/design-system/components/navigation";
import { Badge } from "@/design-system/components/badge";
import { buttonClassName } from "@/design-system/components/button";
import { CharacterPortrait } from "@/design-system/components/character";
import { AftermeMark } from "@/design-system/components/identity";
import { useDemo } from "@/features/demo/demo-provider";
import { chatHref, shellBreadcrumbs } from "@/features/shell/navigation";
import { usePopover } from "./use-popover";

const ACTIVE_TASK = ["executando", "planejando", "aguardando aprovação"];

export function ShellHeader({ onOpenMenu, menuOpen }: { onOpenMenu: () => void; menuOpen: boolean }) {
  const pathname = usePathname();
  const { employees, account, ready, backendEnabled } = useDemo();
  const crumbs = shellBreadcrumbs(pathname, {
    organization: ready ? account.organization : "Empresa",
    employeeName: (id) => ready ? employees.find((employee) => employee.id === id)?.name : undefined,
  });

  return (
    <header className="am-shell-header">
      <button type="button" className="am-shell-header__menu" onClick={onOpenMenu} aria-label="Abrir menu" aria-expanded={menuOpen} aria-controls="am-shell-drawer">
        <Menu size={18} aria-hidden="true" />
      </button>
      <Link href="/chat" className="am-shell-header__mark" aria-label="Afterme, nova conversa"><AftermeMark size={22} /></Link>
      <Breadcrumbs items={crumbs} className="am-shell-header__crumbs" />
      <div className="am-shell-header__actions">
        {ready && !backendEnabled && <Badge tone="warning" dot className="am-shell-header__mode" title="Dados locais de validação; nenhuma ação externa é executada">Modo local · simulado</Badge>}
        <GlobalSearch />
        <Notifications />
        <Link href="/chat?delegar=1" className={buttonClassName({ size: "sm", className: "am-shell-header__cta" })} aria-label="Nova delegação">
          <Plus size={15} aria-hidden="true" /><span className="am-shell-header__cta-text">Nova delegação</span>
        </Link>
      </div>
    </header>
  );
}

function GlobalSearch() {
  const { employees, tasks, integrations, ready } = useDemo();
  const taskHref = (employeeId: string) => { const employee = employees.find((item) => item.id === employeeId); return employee ? chatHref(employee) : "/pendencias"; };
  const { open, toggle, close: closePopover, triggerRef, panelRef } = usePopover();
  const [query, setQuery] = useState("");
  const normalized = query.trim().toLocaleLowerCase("pt-BR");
  const results = useMemo(() => normalized && ready ? {
    employees: employees.filter((employee) => `${employee.name} ${employee.role} ${employee.department}`.toLocaleLowerCase("pt-BR").includes(normalized)).slice(0, 4),
    tasks: tasks.filter((task) => `${task.title} ${task.description}`.toLocaleLowerCase("pt-BR").includes(normalized)).slice(0, 4),
    integrations: integrations.filter((integration) => `${integration.name} ${integration.description}`.toLocaleLowerCase("pt-BR").includes(normalized)).slice(0, 3),
  } : null, [employees, integrations, normalized, ready, tasks]);
  const count = results ? results.employees.length + results.tasks.length + results.integrations.length : 0;
  const close = () => { closePopover(); setQuery(""); };

  return (
    <div className="am-shell-header__anchor">
      <button ref={triggerRef} type="button" className="am-shell-header__icon" aria-label="Buscar" aria-expanded={open} aria-controls="am-shell-search" onClick={toggle}>
        <Search size={17} aria-hidden="true" />
      </button>
      {open && (
        <div ref={panelRef} id="am-shell-search" className="am-shell-popover am-shell-popover--wide" role="search">
          <div className="am-shell-search__field">
            <Search size={15} aria-hidden="true" />
            <input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar pessoas, tarefas ou integrações" aria-label="Busca global" />
          </div>
          <div aria-live="polite">
            {!normalized ? <p className="am-shell-popover__empty">Digite para buscar em toda a empresa.</p>
              : count === 0 ? <p className="am-shell-popover__empty">Nenhum resultado para “{query}”.</p>
                : <ul className="am-shell-popover__list">
                  {results?.employees.map((employee) => <li key={employee.id}><Link href={employee.hired ? chatHref(employee) : `/equipe/${employee.id}`} onClick={close}><CharacterPortrait name={employee.name} size="xs" /><span><strong>{employee.name}</strong><small>{employee.role}</small></span></Link></li>)}
                  {results?.tasks.map((task) => <li key={task.id}><Link href={taskHref(task.employeeId)} onClick={close}><Clock3 size={15} aria-hidden="true" /><span><strong>{task.title}</strong><small>{task.status}</small></span></Link></li>)}
                  {results?.integrations.map((integration) => <li key={integration.id}><Link href="/configuracoes?tab=integracoes" onClick={close}><span className="am-shell-search__mark" aria-hidden="true">{integration.initials}</span><span><strong>{integration.name}</strong><small>{integration.connected ? "Conectada" : "Disponível"}</small></span></Link></li>)}
                </ul>}
          </div>
        </div>
      )}
    </div>
  );
}

function Notifications() {
  const { approvals, tasks, employees, ready } = useDemo();
  const { open, toggle, close, triggerRef, panelRef } = usePopover();
  const taskHref = (employeeId: string) => { const employee = employees.find((item) => item.id === employeeId); return employee ? chatHref(employee) : "/pendencias"; };
  const pending = ready ? approvals.filter((approval) => approval.status === "pendente") : [];
  const active = ready ? tasks.filter((task) => ACTIVE_TASK.includes(task.status)) : [];
  const label = pending.length ? `Notificações, ${pending.length} ${pending.length === 1 ? "aprovação pendente" : "aprovações pendentes"}` : "Notificações";

  return (
    <div className="am-shell-header__anchor">
      <button ref={triggerRef} type="button" className="am-shell-header__icon" aria-label={label} aria-expanded={open} aria-controls="am-shell-notifications" onClick={toggle}>
        <Bell size={17} aria-hidden="true" />
        {pending.length > 0 && <span className="am-shell-header__dot" aria-hidden="true">{pending.length}</span>}
      </button>
      {open && (
        <div ref={panelRef} id="am-shell-notifications" className="am-shell-popover am-shell-popover--wide" role="group" aria-label="Notificações">
          <div className="am-shell-popover__head am-shell-popover__head--row">
            <strong>Notificações</strong>
            <button type="button" className="am-shell-header__icon am-shell-header__icon--sm" onClick={() => close(true)} aria-label="Fechar notificações"><X size={14} aria-hidden="true" /></button>
          </div>
          {!pending.length && !active.length ? (
            <p className="am-shell-popover__empty"><CheckCircle2 size={18} aria-hidden="true" />Você está em dia.</p>
          ) : (
            <ul className="am-shell-popover__list">
              {pending.map((approval) => <li key={approval.id}><Link href={`/pendencias?revisar=${encodeURIComponent(approval.id)}`} onClick={() => close()}><Bell size={15} aria-hidden="true" /><span><strong>{approval.title}</strong><small>Aguardando sua decisão · {approval.requestedAt}</small></span></Link></li>)}
              {active.slice(0, 4).map((task) => <li key={task.id}><Link href={taskHref(task.employeeId)} onClick={() => close()}><Clock3 size={15} aria-hidden="true" /><span><strong>{task.title}</strong><small>{task.status}{task.dueAt ? ` · ${task.dueAt}` : ""}</small></span></Link></li>)}
            </ul>
          )}
          <Link href="/pendencias" className="am-shell-popover__footer" onClick={() => close()}>Abrir central de pendências</Link>
        </div>
      )}
    </div>
  );
}
