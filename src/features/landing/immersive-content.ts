import { capabilityOf, INTEGRATIONS } from "./content";

/** Assets originais dos fornecedores. Proveniência em public/brand/integrations/SOURCES.md. */
export const INTEGRATION_LOGOS = [
  { name: "Gmail", integration: "Google Workspace", src: "/brand/integrations/gmail.svg" },
  { name: "Google Agenda", integration: "Google Workspace", src: "/brand/integrations/google-calendar.svg" },
  { name: "Conta Azul", integration: "Conta Azul", src: "/brand/integrations/conta-azul-simbolo.webp" },
  { name: "Google Drive", integration: "Google Drive", src: "/brand/integrations/google-drive.svg" },
] as const;

export const integrationStage = (name: string) => INTEGRATIONS.find((item) => item.name === name)!.stage;

/** Cada caso tem uma competência específica, para não anunciar uma área inteira como pronta. */
export const BENTO_CASES = [
  { employeeId: "ana", catalogId: "ana", capability: "categories", solution: "gestao-financeira", request: "Ana, organize as despesas em aberto por categoria.", benefit: "Uma visão organizada antes de decidir o próximo pagamento.", size: "wide", result: "Despesas organizadas", kind: "finance" },
  { employeeId: "carlos", catalogId: "carlos", capability: "quote", solution: "compras-e-fornecedores", request: "Carlos, compare as propostas com frete e prazo.", benefit: "As condições lado a lado para você escolher.", size: "standard", result: "Cotações comparadas", kind: "quotes" },
  { employeeId: "sofia", catalogId: "sofia", capability: "triage", solution: "atendimento-ao-cliente", request: "Sofia, separe estas mensagens por assunto e urgência.", benefit: "Um próximo passo claro para cada solicitação recebida.", size: "standard", result: "Solicitações organizadas", kind: "support" },
  { employeeId: "julia", catalogId: "julia", capability: "planning", solution: "marketing", request: "Júlia, transforme estas ideias em uma semana de conteúdo.", benefit: "Pautas, formatos e canais reunidos para revisão.", size: "wide", result: "Uma pauta para a semana", kind: "calendar" },
  { employeeId: "lucas", catalogId: "lucas", capability: "pipeline", solution: "comercial-e-vendas", request: "Lucas, quais destas oportunidades estão sem contato?", benefit: "Encontre as conversas que precisam de atenção.", size: "wide", result: "Oportunidades para retomar", kind: "sales" },
  { employeeId: "marta", catalogId: "fiscal", capability: "documents", solution: "gestao-fiscal", request: "Marta, mostre os campos que faltam nestes documentos.", benefit: "Pendências visíveis para conferir com a contabilidade.", size: "standard", result: "Documentos para conferência", kind: "tax" },
] as const;

export const caseStage = (item: (typeof BENTO_CASES)[number]) => capabilityOf(item.catalogId, item.capability).stage;
