/** Navegação pública compartilhada pelo cabeçalho, rodapé e páginas de soluções. */
export const SOLUTION_LINKS = [
  { slug: "gestao-financeira", label: "Gestão financeira", employeeId: "ana", brainKey: "ana-financeiro" },
  { slug: "compras-e-fornecedores", label: "Compras e fornecedores", employeeId: "carlos", brainKey: "carlos-compras" },
  { slug: "atendimento-ao-cliente", label: "Atendimento ao cliente", employeeId: "sofia", brainKey: "sofia-atendimento" },
  { slug: "marketing", label: "Marketing", employeeId: "julia", brainKey: "julia-marketing" },
  { slug: "comercial-e-vendas", label: "Comercial e vendas", employeeId: "lucas", brainKey: "lucas-comercial" },
  { slug: "gestao-fiscal", label: "Gestão fiscal", employeeId: "marta", brainKey: "marta-fiscal" },
] as const;

export const solutionHref = (slug: string) => `/solucoes/${slug}`;
/** As âncoras continuam levando à home quando usadas nas páginas institucionais. */
export const homeHref = (href: string, home = false) => href.startsWith("#") && !home ? `/${href}` : href;
