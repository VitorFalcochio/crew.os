import type { LucideIcon } from "lucide-react";
import { Activity, BadgeCheck, BookOpen, BrainCircuit, ClipboardList, Headphones, LayoutDashboard, ListPlus, PackageSearch, PanelsTopLeft, ReceiptText, Repeat2, Settings, ShoppingBag, TrendingUp, UsersRound } from "lucide-react";

export interface ShellNavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Contagem real exibida ao lado do item. */
  count?: "pendingApprovals";
  /** Lista os funcionários contratados abaixo do item. */
  employees?: boolean;
  /** Página restrita a administradores da plataforma (a checagem continua no servidor). */
  adminOnly?: boolean;
}

export interface ShellNavSection { id: string; label: string; items: ShellNavItem[] }

/**
 * Navegação da área autenticada, organizada por contexto.
 * Todas as rotas que existiam no menu anterior continuam aqui (ver docs/design/DASHBOARD_SHELL.md).
 */
export const shellNavigation: ShellNavSection[] = [
  { id: "geral", label: "Geral", items: [
    { href: "/central", label: "Visão geral", icon: LayoutDashboard },
    { href: "/workspace", label: "Workspace", icon: PanelsTopLeft },
    { href: "/aprovacoes", label: "Aprovações", icon: BadgeCheck, count: "pendingApprovals" },
    { href: "/atividades", label: "Atividades", icon: Activity },
  ] },
  { id: "equipe", label: "Equipe", items: [
    { href: "/equipe", label: "Minha equipe", icon: UsersRound, employees: true },
    { href: "/delegacoes", label: "Delegações", icon: ClipboardList },
    { href: "/rotinas", label: "Rotinas", icon: Repeat2 },
    { href: "/diretor", label: "Diretor", icon: BrainCircuit },
    { href: "/briefing", label: "Briefing", icon: BookOpen },
  ] },
  { id: "departamentos", label: "Departamentos", items: [
    { href: "/financeiro", label: "Financeiro", icon: ReceiptText },
    { href: "/compras", label: "Compras", icon: PackageSearch },
    { href: "/atendimento", label: "Atendimento", icon: Headphones },
    { href: "/comercial", label: "Comercial", icon: TrendingUp },
  ] },
  { id: "empresa", label: "Empresa", items: [
    { href: "/store", label: "Catálogo", icon: ShoppingBag },
    { href: "/configuracoes", label: "Configurações", icon: Settings },
    { href: "/painel/lista-de-espera", label: "Lista de espera", icon: ListPlus, adminOnly: true },
  ] },
];

export const shellNavItems = shellNavigation.flatMap((section) => section.items);

function matches(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Item do menu correspondente à rota atual (o prefixo mais longo vence). */
export function activeNavItem(pathname: string) {
  return shellNavItems.filter((item) => matches(pathname, item.href)).sort((a, b) => b.href.length - a.href.length)[0];
}

export interface ShellCrumb { label: string; href?: string }

/**
 * Trilha da página atual: empresa > página > detalhe.
 * `employeeName` resolve o nome em /equipe/[id]; sem nome conhecido, usa um rótulo neutro.
 */
export function shellBreadcrumbs(pathname: string, context: { organization: string; employeeName?: (id: string) => string | undefined }): ShellCrumb[] {
  const root: ShellCrumb = { label: context.organization || "Empresa", href: "/central" };
  const item = activeNavItem(pathname);
  if (!item) return [root];
  const employeeMatch = pathname.match(/^\/equipe\/([^/]+)/);
  if (employeeMatch) return [root, { label: item.label, href: item.href }, { label: context.employeeName?.(decodeURIComponent(employeeMatch[1])) ?? "Funcionário" }];
  if (pathname.startsWith("/workspace/email/")) return [root, { label: item.label, href: item.href }, { label: "E-mail" }];
  return [root, { label: item.label }];
}

/** Título da aba do navegador para a rota atual. */
export function shellDocumentTitle(pathname: string) {
  const item = activeNavItem(pathname);
  return item ? `${item.label} · Afterme` : "Afterme";
}
