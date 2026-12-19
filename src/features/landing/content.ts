/**
 * Conteúdo do site comercial da Afterme.
 *
 * Regra de honestidade: a Afterme está em desenvolvimento. Nada aqui anuncia cliente, depoimento,
 * métrica, preço, certificação ou parceria. O estágio de cada competência vem do catálogo do produto
 * (`src/features/crew/capabilities.ts`), nunca de uma cópia: se o produto muda, o site muda junto.
 */
import { getEmployeeCapabilities, type CapabilityStage, type EmployeeCapability } from "@/features/crew/capabilities";
import { AFTERME_CHARACTERS } from "@/design-system/components/character";

/** Rotas públicas reais. O site não aponta para nada fora desta lista (testado). */
export const SITE_ROUTES = {
  home: "/",
  solutions: "/solucoes",
  earlyAccess: "/lista-de-espera",
  signIn: "/acesso",
  terms: "/termos",
  privacy: "/privacidade",
} as const;

export const SECTION_IDS = {
  problem: "rotina",
  employees: "funcionarios",
  automation: "pedidos",
  demo: "demonstracao",
  how: "como-funciona",
  memory: "memoria",
  integrations: "integracoes",
  security: "seguranca",
  benefits: "beneficios",
  faq: "perguntas",
} as const;

/** Âncora do card de cada funcionário no carrossel. */
export const employeeAnchor = (id: string) => `funcionario-${id}`;

/** Menu "Recursos" do cabeçalho e coluna "Recursos" do rodapé. */
export const RESOURCE_LINKS = [
  { href: `#${SECTION_IDS.how}`, label: "Como funciona" },
  { href: `#${SECTION_IDS.demo}`, label: "Demonstração" },
  { href: `#${SECTION_IDS.integrations}`, label: "Integrações" },
  { href: `#${SECTION_IDS.memory}`, label: "Memória empresarial" },
  { href: `#${SECTION_IDS.security}`, label: "Segurança e controle" },
] as const;

export const STAGE_LABEL: Record<CapabilityStage, string> = {
  available: "Disponível",
  validation: "Em validação",
  planned: "Planejada",
};

export const STAGE_DESCRIPTION: Record<CapabilityStage, string> = {
  available: "Liberada para uso geral.",
  validation: "Já existe no produto e está em testes antes de ser liberada.",
  planned: "No plano de desenvolvimento. Ainda não pode ser usada.",
};

/* ------------------------------------------------------------------ funcionários */

export interface LandingEmployee {
  /** Id do personagem (pasta em public/characters). */
  id: keyof typeof AFTERME_CHARACTERS & string;
  /** Id do catálogo de competências (Marta é "fiscal" no produto). */
  catalogId: string;
  name: string;
  area: string;
  pitch: string;
}

export const LANDING_EMPLOYEES: LandingEmployee[] = [
  { id: "ana", catalogId: "ana", name: "Ana", area: "Financeiro", pitch: "Organiza documentos, acompanha o caixa e prepara cobranças para você decidir." },
  { id: "lucas", catalogId: "lucas", name: "Lucas", area: "Comercial", pitch: "Mantém o funil em dia e não deixa nenhuma oportunidade esfriar." },
  { id: "sofia", catalogId: "sofia", name: "Sofia", area: "Atendimento", pitch: "Faz a triagem das mensagens e responde com o tom da sua empresa." },
  { id: "carlos", catalogId: "carlos", name: "Carlos", area: "Compras", pitch: "Compara fornecedores, preços e prazos antes de cada compra." },
  { id: "julia", catalogId: "julia", name: "Júlia", area: "Marketing", pitch: "Transforma objetivos em pautas, campanhas e um calendário consistente." },
  { id: "marta", catalogId: "fiscal", name: "Marta", area: "Fiscal e tributário", pitch: "Confere documentos fiscais e mantém as obrigações no prazo." },
];

export function capabilitiesOf(employee: LandingEmployee): { summary: string; byStage: Record<CapabilityStage, EmployeeCapability[]> } {
  const catalog = getEmployeeCapabilities({ id: employee.catalogId, name: employee.name, role: "", department: employee.area });
  const byStage: Record<CapabilityStage, EmployeeCapability[]> = { available: [], validation: [], planned: [] };
  for (const capability of catalog.capabilities) byStage[capability.stage].push(capability);
  return { summary: catalog.summary, byStage };
}

export function capabilityOf(catalogId: string, key: string) {
  const capability = getEmployeeCapabilities({ id: catalogId, name: "", role: "", department: "" }).capabilities.find((item) => item.key === key);
  if (!capability) throw new Error(`Competência inexistente no catálogo: ${catalogId}/${key}`);
  return capability;
}

/* ------------------------------------------------------------------ problema */

export interface ProblemItem {
  situation: string;
  detail: string;
  employeeId: LandingEmployee["id"];
  /** Competência do catálogo que responde à situação (o estágio vem dela). */
  capability: { catalogId: string; key: string };
  /** Resposta ilustrativa do funcionário na seção "rotina". */
  reply: string;
}

export const PROBLEMS: ProblemItem[] = [
  { situation: "Contas e documentos acumulados", detail: "Boletos, notas e comprovantes chegando por todos os lados.", employeeId: "ana", capability: { catalogId: "ana", key: "inbox" }, reply: "Pode me mandar tudo. Eu separo boletos, notas e comprovantes e mostro o que vence primeiro." },
  { situation: "Clientes aguardando respostas", detail: "Mensagens sem dono e perguntas que se repetem.", employeeId: "sofia", capability: { catalogId: "sofia", key: "triage" }, reply: "Eu faço a triagem das mensagens e separo o que é urgente para você." },
  { situation: "Notas fiscais para conferir", detail: "Campos, impostos e prazos que ninguém teve tempo de revisar.", employeeId: "marta", capability: { catalogId: "fiscal", key: "documents" }, reply: "Eu confiro os campos essenciais e separo as notas com inconsistência." },
  { situation: "Fornecedores para cotar", detail: "Três propostas, formatos diferentes, nenhuma comparação.", employeeId: "carlos", capability: { catalogId: "carlos", key: "quote" }, reply: "Eu coloco as propostas lado a lado: preço, prazo, frete e condição." },
  { situation: "Processos repetitivos", detail: "As mesmas pautas e lembretes, todo mês, do zero.", employeeId: "julia", capability: { catalogId: "julia", key: "planning" }, reply: "Eu transformo os objetivos do mês em pautas organizadas por canal." },
  { situation: "Informações espalhadas", detail: "O histórico de cada cliente em planilhas, e-mails e na memória de alguém.", employeeId: "lucas", capability: { catalogId: "lucas", key: "pipeline" }, reply: "Eu mantenho o funil atualizado e aviso quando um negócio parar." },
];

/* ------------------------------------------------------------------ pedidos (automação) */

/** Pedidos de exemplo, cada um ligado a uma competência real do catálogo (o estágio vem dela). */
export const REQUESTS: { employeeId: LandingEmployee["id"]; request: string; text: string; capability: { catalogId: string; key: string }; image: "lucasArmsCrossed" | "sofiaTablet" | "anaPortrait" }[] = [
  { employeeId: "lucas", request: "Lucas, revise o funil e me diga o que parou.", text: "Ele atualiza as etapas e sinaliza os negócios sem avanço ou sem informação.", capability: { catalogId: "lucas", key: "pipeline" }, image: "lucasArmsCrossed" },
  { employeeId: "sofia", request: "Sofia, separe as mensagens urgentes de hoje.", text: "Ela classifica cada mensagem por assunto, urgência e sentimento.", capability: { catalogId: "sofia", key: "triage" }, image: "sofiaTablet" },
  { employeeId: "ana", request: "Ana, o que vence nos próximos sete dias?", text: "Ela ordena os compromissos e mostra as entradas e saídas mais próximas.", capability: { catalogId: "ana", key: "calendar" }, image: "anaPortrait" },
];

/* ------------------------------------------------------------------ benefícios */

export const BENEFITS = [
  { icon: "repeat", title: "Menos trabalho repetitivo", text: "Triagem, conferência e organização saem da sua lista e vão para a equipe." },
  { icon: "shield", title: "Nada sensível sem você", text: "Envios externos, cobranças e decisões com impacto esperam a sua aprovação." },
  { icon: "message", title: "Tudo numa conversa", text: "Pergunte, delegue e acompanhe sem aprender outro sistema." },
  { icon: "layers", title: "Comece por uma área", text: "A equipe toda já está disponível. Fale com um funcionário e envolva os outros quando fizer sentido." },
  { icon: "history", title: "Histórico do que foi feito", text: "Cada funcionário registra o que fez, quando e por quê." },
] as const;

/* ------------------------------------------------------------------ como funciona */

export const STEPS = [
  { title: "Apresente sua empresa", text: "Conte o nome, o segmento e como a sua operação funciona. É o ponto de partida de cada funcionário.", pose: "waving" as const },
  { title: "Conheça sua equipe", text: "Todos os funcionários já estão disponíveis; comece pela área que fizer sentido. Cada funcionário tem responsabilidades e limites próprios.", pose: "team" as const },
  { title: "Conecte seus sistemas", text: "Autorize só o que cada funcionário precisa. As conexões disponíveis aparecem com o estágio de cada uma.", pose: "fullBody" as const },
  { title: "Converse e delegue", text: "Pergunte, peça uma análise ou delegue uma tarefa. O que for sensível volta para você aprovar.", pose: "portrait" as const },
];

/* ------------------------------------------------------------------ integrações */

export type IntegrationStage = "available" | "validation" | "planned";

export const INTEGRATIONS: { name: string; detail: string; stage: IntegrationStage }[] = [
  { name: "Google Workspace", detail: "Gmail e Google Agenda, em uma única autorização.", stage: "validation" },
  { name: "Conta Azul", detail: "Sincronização de lançamentos financeiros.", stage: "validation" },
  { name: "WhatsApp", detail: "Atendimento e mensagens de clientes.", stage: "planned" },
  { name: "Google Drive", detail: "Documentos e arquivos da empresa.", stage: "planned" },
  { name: "Outros ERPs", detail: "Outros sistemas financeiros e de gestão.", stage: "planned" },
  { name: "CRMs", detail: "Funil comercial e histórico de clientes.", stage: "planned" },
];

/* ------------------------------------------------------------------ segurança */

export type ControlStage = "implemented" | "validation" | "planned";

export const CONTROL_STAGE_LABEL: Record<ControlStage, string> = {
  implemented: "Implementado",
  validation: "Em validação",
  planned: "Planejado",
};

export const CONTROLS: { title: string; text: string; stage: ControlStage }[] = [
  { title: "Supervisão humana", text: "Você acompanha o que cada funcionário está fazendo, na conversa e na central de pendências.", stage: "implemented" },
  { title: "Aprovação de operações sensíveis", text: "Envios externos, cobranças e decisões com impacto ficam aguardando a sua aprovação.", stage: "implemented" },
  { title: "Isolamento entre empresas", text: "Os dados de cada empresa ficam separados no banco de dados. Um espaço nunca enxerga o outro.", stage: "implemented" },
  { title: "Histórico de atividades", text: "Cada funcionário registra o que fez, quando e por quê.", stage: "implemented" },
  { title: "Permissões por funcionário", text: "Cada funcionário acessa só os sistemas e as ações que você liberar.", stage: "validation" },
  { title: "Evidências de execução", text: "Ações externas guardam a prova do que aconteceu, como o registro de um e-mail enviado.", stage: "validation" },
];

/* ------------------------------------------------------------------ perguntas */

export const FAQ: { question: string; answer: string }[] = [
  { question: "O que é um funcionário digital?", answer: "É um especialista de inteligência artificial com uma área definida, como financeiro ou atendimento. Ele conhece as responsabilidades da função, usa os sistemas que você autorizar e trabalha a partir de uma conversa." },
  { question: "Eles substituem a minha equipe?", answer: "Não. Eles assumem o trabalho repetitivo e preparam o que precisa de decisão. As decisões importantes continuam com as pessoas da sua empresa." },
  { question: "Como eu peço uma tarefa?", answer: "Conversando. Escreva o que precisa, como em qualquer conversa. Quando é uma tarefa, o funcionário mostra o andamento e o resultado na própria conversa." },
  { question: "Eles fazem alguma coisa sem a minha autorização?", answer: "Ações sensíveis, como enviar um e-mail para fora da empresa ou preparar uma cobrança, ficam aguardando a sua aprovação. Você vê o que será feito antes de acontecer." },
  { question: "Meus dados ficam seguros?", answer: "Os dados de cada empresa ficam isolados, e as credenciais das integrações são guardadas cifradas no servidor. Os funcionários nunca recebem a sua senha. Permissões mais detalhadas por funcionário estão em validação." },
  { question: "Quais sistemas posso conectar?", answer: "Google Workspace e Conta Azul estão em validação. WhatsApp, Google Drive, outros ERPs e CRMs estão planejados. A lista completa, com o estágio de cada conexão, está na seção de integrações." },
  { question: "Eles aprendem como a minha empresa funciona?", answer: "Hoje cada funcionário usa o perfil da empresa e o contexto da conversa. Uma memória que guarda procedimentos e preferências está em desenvolvimento e ainda não está disponível." },
  { question: "A Afterme já está disponível?", answer: "A Afterme está em desenvolvimento. Estamos liberando o acesso aos poucos, pela lista de acesso antecipado. Preços e condições serão informados antes de qualquer cobrança." },
];
