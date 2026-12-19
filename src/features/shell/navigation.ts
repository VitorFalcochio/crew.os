import type { LucideIcon } from "lucide-react";
import { ListPlus, MessageSquarePlus, PanelsTopLeft, ReceiptText, Settings, UserRound } from "lucide-react";
import { characterIdFor } from "@/design-system/components/character";

/**
 * Onde a rota aparece na experiência Chat First (docs/design/CHAT_FIRST_STRATEGY.md):
 * - principal: sidebar;
 * - mais: disclosure "Mais" no rodapé da sidebar;
 * - contexto: aberta pelo painel de contexto do funcionário responsável;
 * - oculta: existe e abre por URL, mas fica fora da navegação até funcionar de verdade.
 *
 * Limpeza de 2026-12-17 (decisão do gestor): Aprovações, Atividades e Delegações saíram do produto
 * (a conversa cobre, e em 2026-12-18 também absorveu a Central de pendências); Diretor, Briefing, Compras, Atendimento, Comercial,
 * Rotinas e a lista da equipe viraram redirecionamentos para a conversa ou Configurações.
 * Em 2026-12-18 a contratação acabou: todos os funcionários já fazem parte da equipe.
 */
export type ShellRouteGroup = "principal" | "mais" | "contexto" | "oculta";

export interface ShellRoute {
  href: string;
  label: string;
  icon: LucideIcon;
  group: ShellRouteGroup;
  /** Página restrita a administradores da plataforma (a checagem continua no servidor). */
  adminOnly?: boolean;
}

export const shellRoutes: ShellRoute[] = [
  { href: "/chat", label: "Nova conversa", icon: MessageSquarePlus, group: "principal" },
  { href: "/configuracoes", label: "Configurações", icon: Settings, group: "principal" },

  { href: "/workspace", label: "Workspace", icon: PanelsTopLeft, group: "mais" },
  { href: "/painel/lista-de-espera", label: "Lista de espera", icon: ListPlus, group: "mais", adminOnly: true },

  { href: "/financeiro", label: "Financeiro", icon: ReceiptText, group: "contexto" },
  // Perfil do funcionário: aberto pelo painel de contexto da conversa (a lista /equipe redireciona).
  { href: "/equipe", label: "Perfil", icon: UserRound, group: "oculta" },
];

export const shellRoutesIn = (group: ShellRouteGroup) => shellRoutes.filter((route) => route.group === group);

/** Área de trabalho de cada departamento, aberta a partir da conversa com o funcionário. */
export const DEPARTMENT_WORKSPACE: Record<string, string> = {
  Financeiro: "/financeiro",
};

/** Marta (fiscal) é do departamento Financeiro, mas a área de trabalho e os documentos são da Ana. */
export function employeeWorkspace(employee: { department: string; role: string }): string | undefined {
  return /fiscal/i.test(employee.role) ? undefined : DEPARTMENT_WORKSPACE[employee.department];
}

function matches(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Rota registrada correspondente ao caminho atual (o prefixo mais longo vence). */
export function activeRoute(pathname: string) {
  return shellRoutes.filter((route) => matches(pathname, route.href)).sort((a, b) => b.href.length - a.href.length)[0];
}

/* ------------------------------------------------------------------ conversas */

/** Identificador do funcionário na URL: o personagem (ana, carlos...) quando houver; senão o id. */
export function employeeSlug(employee: { id: string; name: string }) {
  return characterIdFor(employee.name) ?? employee.id;
}

/** Conversa com a equipe toda; a rota estática vence /chat/[funcionário]. */
export const TEAM_CHAT_HREF = "/chat/geral";

export function chatHref(employee: { id: string; name: string }) {
  return `/chat/${encodeURIComponent(employeeSlug(employee))}`;
}

/** Resolve o funcionário de /chat/[slug]: aceita o personagem ou o id (links antigos e UUIDs). */
export function findEmployeeBySlug<T extends { id: string; name: string }>(employees: T[], slug: string) {
  const value = decodeURIComponent(slug);
  return employees.find((employee) => employeeSlug(employee) === value) ?? employees.find((employee) => employee.id === value);
}

export function chatSlugFromPath(pathname: string) {
  const match = pathname.match(/^\/chat\/([^/]+)/);
  return match ? match[1] : undefined;
}

/* ------------------------------------------------------------------ trilha e título */

export interface ShellCrumb { label: string; href?: string }

/**
 * Trilha das páginas que ainda usam o cabeçalho clássico: empresa > página > detalhe.
 * `employeeName` resolve o nome em /equipe/[id]; sem nome conhecido, usa um rótulo neutro.
 */
export function shellBreadcrumbs(pathname: string, context: { organization: string; employeeName?: (id: string) => string | undefined }): ShellCrumb[] {
  const root: ShellCrumb = { label: context.organization || "Empresa", href: "/chat" };
  const route = activeRoute(pathname);
  if (!route) return [root];
  const employeeMatch = pathname.match(/^\/equipe\/([^/]+)/);
  if (employeeMatch) return [root, { label: context.employeeName?.(decodeURIComponent(employeeMatch[1])) ?? "Funcionário" }, { label: route.label }];
  if (pathname.startsWith("/workspace/email/")) return [root, { label: route.label, href: route.href }, { label: "E-mail" }];
  return [root, { label: route.label }];
}

/** Título da aba. Em /chat/[slug], usa o nome do funcionário quando conhecido. */
export function shellDocumentTitle(pathname: string, context: { employeeName?: (slug: string) => string | undefined } = {}) {
  if (pathname === TEAM_CHAT_HREF) return "Geral · Afterme";
  const slug = chatSlugFromPath(pathname);
  if (slug) return `${context.employeeName?.(decodeURIComponent(slug)) ?? "Conversa"} · Afterme`;
  const route = activeRoute(pathname);
  return route ? `${route.label} · Afterme` : "Afterme";
}

/** Rotas com layout de conversa: sem cabeçalho clássico, conteúdo em altura total. */
export function isImmersiveRoute(pathname: string) {
  return pathname === "/chat" || pathname.startsWith("/chat/") || pathname === "/configuracoes";
}
