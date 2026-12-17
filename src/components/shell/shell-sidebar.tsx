"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, ChevronsUpDown, CreditCard, LogOut, Moon, PanelLeftClose, PanelLeftOpen, PlugZap, Settings, Sun } from "lucide-react";
import { clsx } from "clsx";
import { Logo, AftermeMark, Avatar } from "@/design-system/components/identity";
import { CharacterPortrait } from "@/design-system/components/character";
import { useDemo } from "@/features/demo/demo-provider";
import { logout } from "@/features/auth/actions";
import { activeNavItem, shellNavigation } from "@/features/shell/navigation";
import { applyTheme, useProductTheme } from "@/components/layout/theme-toggle";
import { usePopover } from "./use-popover";

const ROLE_LABEL: Record<string, string> = { owner: "Proprietário", admin: "Administrador", manager: "Gestor", member: "Membro", viewer: "Leitura" };

export interface ShellSidebarProps {
  collapsed?: boolean;
  /** Ausente no menu móvel, que não recolhe. */
  onToggleCollapsed?: () => void;
  onNavigate?: () => void;
}

export function ShellSidebar({ collapsed = false, onToggleCollapsed, onNavigate }: ShellSidebarProps) {
  const pathname = usePathname();
  const { approvals, employees, ready } = useDemo();
  const active = activeNavItem(pathname);
  const pending = ready ? approvals.filter((approval) => approval.status === "pendente").length : 0;
  const hired = ready ? employees.filter((employee) => employee.hired) : [];

  return (
    <div className={clsx("am-shell-nav", collapsed && "am-shell-nav--collapsed")}>
      <div className="am-shell-nav__top">
        <Link href="/central" className="am-shell-nav__brand" aria-label="Afterme, visão geral" onClick={onNavigate}>
          {collapsed ? <AftermeMark size={24} /> : <Logo />}
        </Link>
        {onToggleCollapsed && (
          <button type="button" className="am-shell-nav__collapse" onClick={onToggleCollapsed} aria-label={collapsed ? "Expandir barra lateral" : "Recolher barra lateral"} title={collapsed ? "Expandir barra lateral" : "Recolher barra lateral"} aria-expanded={!collapsed}>
            {collapsed ? <PanelLeftOpen size={16} aria-hidden="true" /> : <PanelLeftClose size={16} aria-hidden="true" />}
          </button>
        )}
      </div>

      <OrganizationMenu collapsed={collapsed} onNavigate={onNavigate} />

      <nav className="am-shell-nav__scroll" aria-label="Navegação principal">
        {shellNavigation.map((section) => (
          <div className="am-shell-nav__section" key={section.id}>
            <p className="am-shell-nav__label" id={`nav-${section.id}`}>{section.label}</p>
            <ul className="am-shell-nav__list" aria-labelledby={`nav-${section.id}`}>
              {section.items.map((item) => {
                const Icon = item.icon;
                const isCurrent = active?.href === item.href;
                const exact = pathname === item.href;
                const count = item.count === "pendingApprovals" && pending > 0 ? pending : undefined;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={clsx("am-shell-nav__link", isCurrent && "is-active")}
                      aria-current={isCurrent && (exact || !item.employees) ? "page" : undefined}
                      title={collapsed ? item.label : undefined}
                      onClick={onNavigate}
                    >
                      <Icon size={16} strokeWidth={1.8} aria-hidden="true" />
                      <span className="am-shell-nav__text">{item.label}</span>
                      {count !== undefined && <span className="am-shell-nav__count">{count}<span className="am-sr-only"> pendentes</span></span>}
                    </Link>
                    {item.employees && !collapsed && hired.length > 0 && (
                      <ul className="am-shell-nav__sublist" aria-label="Funcionários contratados">
                        {hired.map((employee) => {
                          const href = `/equipe/${employee.id}`;
                          return (
                            <li key={employee.id}>
                              <Link href={href} className={clsx("am-shell-nav__sublink", pathname === href && "is-active")} aria-current={pathname === href ? "page" : undefined} onClick={onNavigate}>
                                <CharacterPortrait name={employee.name} size="xs" />
                                <span className="am-shell-nav__text">{employee.name}</span>
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="am-shell-nav__bottom">
        <ThemeSwitch collapsed={collapsed} />
        <UserSection collapsed={collapsed} />
      </div>
    </div>
  );
}

function OrganizationMenu({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const { account, ready } = useDemo();
  const { open, toggle, close, triggerRef, panelRef } = usePopover();
  const organization = ready ? account.organization : "";
  const role = ROLE_LABEL[account.role] ?? account.role;
  const go = () => { close(); onNavigate?.(); };

  return (
    <div className="am-shell-org">
      <button
        ref={triggerRef}
        type="button"
        className="am-shell-org__trigger"
        aria-expanded={open}
        aria-controls="am-shell-org-menu"
        aria-haspopup="true"
        onClick={toggle}
        title={collapsed ? organization || "Empresa" : undefined}
        disabled={!ready}
      >
        {ready ? <Avatar name={organization} shape="square" size="sm" /> : <span className="am-shell-skeleton am-shell-skeleton--square" />}
        <span className="am-shell-org__text">
          {ready ? <><strong>{organization}</strong><small>{role}</small></> : <><span className="am-shell-skeleton" /><span className="am-sr-only">Carregando empresa</span></>}
        </span>
        <ChevronsUpDown className="am-shell-org__chevron" size={14} aria-hidden="true" />
      </button>
      {open && (
        <div ref={panelRef} id="am-shell-org-menu" className="am-shell-popover am-shell-org__menu" role="group" aria-label="Empresa">
          <div className="am-shell-popover__head">
            <small className="am-overline">Empresa atual</small>
            <strong>{organization}</strong>
            <span>Seu papel: {role}</span>
          </div>
          <ul className="am-shell-popover__list">
            <li><Link href="/configuracoes?tab=geral" onClick={go}><Building2 size={15} aria-hidden="true" />Dados da empresa</Link></li>
            <li><Link href="/configuracoes?tab=integracoes" onClick={go}><PlugZap size={15} aria-hidden="true" />Integrações</Link></li>
            <li><Link href="/configuracoes?tab=assinatura" onClick={go}><CreditCard size={15} aria-hidden="true" />Assinatura</Link></li>
            <li><Link href="/configuracoes?tab=operacao" onClick={go}><Settings size={15} aria-hidden="true" />Operação e autonomia</Link></li>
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
      {ready && (backendEnabled ? <form action={logout}>{logoutButton({ type: "submit" })}</form> : logoutButton({ onClick: logoutLocal }))}
    </div>
  );
}

