"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo } from "react";
import { Ellipsis, LogOut, Moon, PanelLeftClose, PanelLeftOpen, Plus, Settings, Sun, UsersRound } from "lucide-react";
import { clsx } from "clsx";
import { Logo, AftermeMark, Avatar } from "@/design-system/components/identity";
import { CharacterPortrait } from "@/design-system/components/character";
import { useDemo } from "@/features/demo/demo-provider";
import { logout } from "@/features/auth/actions";
import { useChatHistory } from "@/features/conversation/chat-store";
import { clearChatCache } from "@/features/conversation/chat-cache";
import { buildPending } from "@/features/conversation/pending";
import { TEAM_CHAT_HREF, chatHref, shellRoutesIn } from "@/features/shell/navigation";
import { applyTheme, useProductTheme } from "@/components/layout/theme-toggle";
import { usePopover } from "./use-popover";

export interface ShellSidebarProps {
  collapsed?: boolean;
  /** Ausente no menu móvel, que não recolhe. */
  onToggleCollapsed?: () => void;
  onNavigate?: () => void;
}

/**
 * Sidebar Chat First (docs/design/CHAT_FIRST_STRATEGY.md §4): Nova conversa, conversa geral, todos os
 * funcionários, histórico, Configurações e perfil. O que depende do gestor aparece nas conversas. As demais páginas ficam em "Mais"
 * ou abrem pelo painel de contexto do funcionário; nenhuma rota foi removida.
 */
export function ShellSidebar({ collapsed = false, onToggleCollapsed, onNavigate }: ShellSidebarProps) {
  const pathname = usePathname();
  const { approvals, employees, integrations, ready, tasks, chatSession } = useDemo();
  const pendingTotal = ready ? buildPending({ approvals, tasks, integrations }).total : 0;
  const team = useMemo(() => (ready ? employees : []), [employees, ready]);
  const history = useChatHistory(team, chatSession);
  const waiting = new Set(approvals.filter((approval) => approval.status === "pendente").map((approval) => approval.employeeId));
  const byId = new Map(team.map((employee) => [employee.id, employee]));

  return (
    <div className={clsx("am-shell-nav", collapsed && "am-shell-nav--collapsed")}>
      <div className="am-shell-nav__top">
        <Link href="/chat" className="am-shell-nav__brand" aria-label="Afterme, nova conversa" onClick={onNavigate}>
          {collapsed ? <AftermeMark size={24} /> : <Logo />}
        </Link>
        {onToggleCollapsed && (
          <button type="button" className="am-shell-nav__collapse" onClick={onToggleCollapsed} aria-label={collapsed ? "Expandir barra lateral" : "Recolher barra lateral"} title={collapsed ? "Expandir barra lateral" : "Recolher barra lateral"} aria-expanded={!collapsed}>
            {collapsed ? <PanelLeftOpen size={16} aria-hidden="true" /> : <PanelLeftClose size={16} aria-hidden="true" />}
          </button>
        )}
      </div>

      <Link href="/chat" className="am-shell-nav__new" aria-current={pathname === "/chat" ? "page" : undefined} title={collapsed ? "Nova conversa" : undefined} onClick={onNavigate}>
        <Plus size={16} aria-hidden="true" />
        <span className="am-shell-nav__text">Nova conversa</span>
      </Link>

      <nav className="am-shell-nav__scroll" aria-label="Navegação principal">
        <div className="am-shell-nav__section">
          <p className="am-shell-nav__label" id="nav-equipe">Minha equipe</p>
          <ul className="am-shell-nav__list" aria-labelledby="nav-equipe">
            {!ready && <li><span className="am-shell-skeleton am-shell-nav__skeleton" /><span className="am-sr-only">Carregando equipe</span></li>}
            {ready && (
              <li>
                <Link href={TEAM_CHAT_HREF} className={clsx("am-shell-nav__link", pathname === TEAM_CHAT_HREF && "is-active")} aria-current={pathname === TEAM_CHAT_HREF ? "page" : undefined} title={collapsed ? "Geral" : undefined} onClick={onNavigate}>
                  <UsersRound size={16} strokeWidth={1.8} aria-hidden="true" />
                  <span className="am-shell-nav__text">Geral</span>
                  {pendingTotal > 0 && <span className="am-shell-nav__count">{pendingTotal}<span className="am-sr-only"> {pendingTotal === 1 ? "pendência" : "pendências"}</span></span>}
                </Link>
              </li>
            )}
            {team.map((employee) => {
              const href = chatHref(employee);
              const current = pathname === href;
              return (
                <li key={employee.id}>
                  <Link href={href} className={clsx("am-shell-nav__link am-shell-nav__person", current && "is-active")} aria-current={current ? "page" : undefined} title={collapsed ? employee.name : undefined} onClick={onNavigate}>
                    <CharacterPortrait name={employee.name} size="xs" employeeStatus={employee.status} />
                    <span className="am-shell-nav__text">{employee.name}</span>
                    {waiting.has(employee.id) && <><span className="am-shell-nav__dot" aria-hidden="true" /><span className="am-sr-only">, aguarda sua decisão</span></>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>

        {!collapsed && history.length > 0 && (
          <div className="am-shell-nav__section">
            <p className="am-shell-nav__label" id="nav-historico">Histórico</p>
            <ul className="am-shell-nav__list" aria-labelledby="nav-historico">
              {history.map((entry) => {
                const employee = byId.get(entry.employeeId);
                if (!employee) return null;
                return (
                  <li key={entry.employeeId}>
                    <Link href={chatHref(employee)} className="am-shell-nav__thread" onClick={onNavigate}>
                      <span className="am-shell-nav__thread-title">{entry.title}</span>
                      <span className="am-shell-nav__thread-who">{employee.name}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </nav>

      <div className="am-shell-nav__bottom">
        <Link href="/configuracoes" className={clsx("am-shell-nav__link", pathname.startsWith("/configuracoes") && "is-active")} aria-current={pathname === "/configuracoes" ? "page" : undefined} title={collapsed ? "Configurações" : undefined} onClick={onNavigate}>
          <Settings size={16} strokeWidth={1.8} aria-hidden="true" />
          <span className="am-shell-nav__text">Configurações</span>
        </Link>
        <MoreMenu collapsed={collapsed} onNavigate={onNavigate} />
        <ThemeSwitch collapsed={collapsed} />
        <UserSection collapsed={collapsed} />
      </div>
    </div>
  );
}

/** Páginas que continuam existindo fora da navegação principal. */
function MoreMenu({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const { open, toggle, close, triggerRef, panelRef } = usePopover();
  const go = () => { close(); onNavigate?.(); };
  return (
    <div className="am-shell-more">
      <button ref={triggerRef} type="button" className="am-shell-nav__link am-shell-nav__button" aria-expanded={open} aria-controls="am-shell-more-menu" onClick={toggle} title={collapsed ? "Mais" : undefined}>
        <Ellipsis size={16} strokeWidth={1.8} aria-hidden="true" />
        <span className="am-shell-nav__text">Mais</span>
      </button>
      {open && (
        <div ref={panelRef} id="am-shell-more-menu" className="am-shell-popover am-shell-more__menu" role="group" aria-label="Mais páginas">
          <ul className="am-shell-popover__list">
            {shellRoutesIn("mais").map((route) => {
              const Icon = route.icon;
              const current = pathname === route.href;
              return <li key={route.href}><Link href={route.href} onClick={go} aria-current={current ? "page" : undefined}><Icon size={15} aria-hidden="true" />{route.label}</Link></li>;
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

function ThemeSwitch({ collapsed }: { collapsed: boolean }) {
  const theme = useProductTheme();
  const next = theme === "light" ? "dark" : "light";
  const label = next === "dark" ? "Usar tema escuro" : "Usar tema claro";
  return (
    <button type="button" className="am-shell-nav__link am-shell-nav__button" onClick={() => applyTheme(next)} aria-label={label} title={collapsed ? label : undefined}>
      {next === "dark" ? <Moon size={16} strokeWidth={1.8} aria-hidden="true" /> : <Sun size={16} strokeWidth={1.8} aria-hidden="true" />}
      <span className="am-shell-nav__text">{next === "dark" ? "Tema escuro" : "Tema claro"}</span>
    </button>
  );
}

function UserSection({ collapsed }: { collapsed: boolean }) {
  const { account, backendEnabled, logoutLocal, ready } = useDemo();
  const name = ready ? account.name : "";
  const detail = ready ? account.email ?? account.organization : "";
  const logoutButton = (props: { onClick?: () => void; type?: "submit" | "button" }) => (
    <button type={props.type ?? "button"} className="am-shell-user__logout" onClick={props.onClick} aria-label="Sair da conta" title="Sair da conta"><LogOut size={15} aria-hidden="true" /></button>
  );
  return (
    <div className={clsx("am-shell-user", collapsed && "am-shell-user--collapsed")}>
      {ready ? <Avatar name={name} size="sm" /> : <span className="am-shell-skeleton am-shell-skeleton--round" />}
      <span className="am-shell-user__text">
        {ready ? <><strong>{name}</strong><small>{detail}</small></> : <span className="am-shell-skeleton" />}
      </span>
      {ready && (backendEnabled ? <form action={logout} onSubmit={() => clearChatCache()}>{logoutButton({ type: "submit" })}</form> : logoutButton({ onClick: logoutLocal }))}
    </div>
  );
}

