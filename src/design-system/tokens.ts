/**
 * Catálogo dos tokens semânticos para documentação e vitrine.
 * Só nomes e usos: os VALORES vivem em tokens.css (fonte única) e são lidos em runtime.
 */
export interface TokenEntry { name: string; usage: string }
export interface TokenGroup { id: string; title: string; tokens: TokenEntry[] }

export const tokenGroups: TokenGroup[] = [
  {
    id: "surfaces",
    title: "Superfícies",
    tokens: [
      { name: "--am-bg", usage: "Fundo do painel" },
      { name: "--am-bg-marketing", usage: "Fundo do site comercial" },
      { name: "--am-surface", usage: "Cards, tabelas, modais" },
      { name: "--am-surface-subtle", usage: "Cabeçalho de tabela, áreas secundárias" },
      { name: "--am-surface-sunken", usage: "Campos desabilitados, trilhas" },
      { name: "--am-surface-hover", usage: "Hover de itens de lista e navegação" },
      { name: "--am-surface-inverse", usage: "Blocos de destaque invertidos" },
    ],
  },
  {
    id: "text",
    title: "Texto",
    tokens: [
      { name: "--am-text", usage: "Texto principal" },
      { name: "--am-text-secondary", usage: "Descrições, metadados" },
      { name: "--am-text-tertiary", usage: "Placeholders, rótulos discretos (≥ 4,5:1)" },
      { name: "--am-text-disabled", usage: "Somente estados desabilitados" },
    ],
  },
  {
    id: "borders",
    title: "Bordas",
    tokens: [
      { name: "--am-border-subtle", usage: "Divisões internas" },
      { name: "--am-border", usage: "Contorno de cards e tabelas" },
      { name: "--am-border-strong", usage: "Botão secundário, ênfase" },
      { name: "--am-border-control", usage: "Contorno de campos (≥ 3:1)" },
    ],
  },
  {
    id: "actions",
    title: "Ação e marca",
    tokens: [
      { name: "--am-primary", usage: "Ação principal (tinta)" },
      { name: "--am-brand", usage: "Marca Ember: uso pontual" },
      { name: "--am-brand-soft", usage: "Fundo de destaque da marca" },
      { name: "--am-brand-text", usage: "Texto na cor da marca" },
      { name: "--am-focus-ring", usage: "Anel de foco" },
    ],
  },
  {
    id: "status",
    title: "Status",
    tokens: [
      { name: "--am-success-solid", usage: "Concluído, aprovado, disponível" },
      { name: "--am-warning-solid", usage: "Aguardando aprovação ou ferramenta" },
      { name: "--am-danger-solid", usage: "Falhou, recusado, ação destrutiva" },
      { name: "--am-info-solid", usage: "Em execução, informativo" },
    ],
  },
];

export const typeScale = [
  { token: "7xl", sample: "O trabalho continua.", role: "Display do site (serif)" },
  { token: "5xl", sample: "Funcionários digitais", role: "Título de seção do site" },
  { token: "4xl", sample: "Central da empresa", role: "Título de página (H1)" },
  { token: "2xl", sample: "Aprovações pendentes", role: "H3, títulos de bloco" },
  { token: "lg", sample: "Contas a receber", role: "Títulos de card e modal" },
  { token: "md", sample: "Corpo do site comercial, com mais respiro.", role: "Corpo do site" },
  { token: "base", sample: "Corpo do painel: densidade confortável para trabalho diário.", role: "Corpo do painel" },
  { token: "sm", sample: "Rótulos, botões, navegação", role: "Interface" },
  { token: "xs", sample: "Legendas e metadados — tamanho mínimo", role: "Mínimo permitido" },
] as const;

export const spaceScale = ["0-5", "1", "1-5", "2", "2-5", "3", "4", "5", "6", "8", "10", "12", "16", "20", "24", "32"] as const;
export const radiusScale = ["xs", "sm", "md", "lg", "xl", "2xl", "full"] as const;
export const shadowScale = ["xs", "sm", "md", "lg", "overlay"] as const;
