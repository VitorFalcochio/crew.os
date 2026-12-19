/**
 * Registro central de habilidades: o que cada funcionário sabe fazer dentro da conversa.
 * Única fonte das sugestões do chat e do painel de contexto. Sem segredo e sem I/O: a ferramenta de
 * cada habilidade vive no servidor (src/agents/tools) e tem o mesmo nome em `tool`.
 *
 * Honestidade: `stage: "active"` só para habilidade com ferramenta ou orientação de IA implementada (conferido em
 * tests/chat-skills.test.ts). O que depende da IA ou do Gmail declara isso em `requires`, e o estado
 * mostrado na tela sai da configuração real do servidor (GET /api/chat/capabilities).
 */
import { brainKeyFor } from "@/agents/brains/match";

export type SkillRequirement = "ai" | "image" | "email";
export interface SkillField { name: string; label: string; type: "text" | "textarea" | "number" | "date" | "select"; required?: boolean; hint?: string; placeholder?: string; options?: string[] }
export type SkillValues = Record<string, string>;

export interface Skill {
  /** Requires an uploaded file; shown by the attachment flow rather than a text-only chip. */
  attachment?: boolean;
  id: string;
  title: string;
  description: string;
  stage: "active" | "planned";
  requires: SkillRequirement[];
  /** Ferramenta executada direto ao escolher a habilidade. Ausente: quem conduz é o modelo. */
  tool?: string;
  /** Informações pedidas antes de começar. */
  form?: SkillField[];
  /** Pedido escrito que equivale a escolher a habilidade, quando não há modelo para interpretar. */
  match?: RegExp;
  /** Orientação ao modelo nas habilidades conduzidas por ele. */
  guidance?: string;
  /** Só em `planned`: o que falta existir. */
  missing?: string;
}

const planned = (id: string, title: string, description: string, missing: string): Skill => ({ id, title, description, missing, stage: "planned", requires: [] });
const LINE_HINT = "Uma linha por item, com os campos separados por ponto e vírgula.";

const REGISTRY: Record<string, Skill[]> = {
  "ana-financeiro": [
    { id: "ana-ler-boleto", title: "Ler boleto anexado", description: "Extrai dados de PDF ou imagem para conferência e aprovação antes de lançar.", stage: "active", requires: [], tool: "processar_documento", attachment: true },
    { id: "ana-fluxo-caixa", title: "Analisar fluxo de caixa", description: "Entradas e saídas previstas para 7, 15, 30, 60 e 90 dias.", stage: "active", requires: [], tool: "analisar_fluxo_de_caixa", match: /fluxo de caixa|proje[cç][aã]o (de|do) caixa/i },
    { id: "ana-despesas", title: "Consultar despesas", description: "Despesas cadastradas por categoria, com o que já foi pago e o que falta.", stage: "active", requires: [], tool: "consultar_despesas", match: /\bdespesas?\b|\bgastos?\b/i },
    { id: "ana-relatorio", title: "Gerar relatório financeiro", description: "Relatório em PDF e planilha Excel com os dados cadastrados.", stage: "active", requires: [], tool: "gerar_relatorio_financeiro", match: /relat[oó]rio|planilha/i },
    { id: "ana-cobrancas", title: "Preparar cobranças", description: "E-mails para clientes com contas vencidas, enviados só depois da sua aprovação.", stage: "active", requires: ["email"], tool: "preparar_cobrancas", match: /\bcobran[cç]as?\b|\bcobr(ar|e|em)\b/i },
    planned("ana-pagamentos", "Pagar contas", "Executar pagamentos aprovados.", "Integração com banco ou meio de pagamento"),
  ],
  "carlos-compras": [
    {
      id: "carlos-cotacoes", title: "Comparar cotações", description: "Coloca as propostas lado a lado pelo custo total e gera a planilha.", stage: "active", requires: [], tool: "comparar_cotacoes",
      match: /(compar|analis)\w*.*(cota[cç]|proposta|fornecedor)/i,
      form: [
        { name: "item", label: "O que está sendo cotado", type: "text", required: true },
        { name: "propostas", label: "Propostas recebidas", type: "textarea", required: true, hint: `${LINE_HINT} Fornecedor; preço; frete; prazo em dias; pagamento.`, placeholder: "Fornecedor A; 1500,00; 80,00; 7; 28 dias\nFornecedor B; 1420,00; 150,00; 12; à vista" },
      ],
    },
    {
      id: "carlos-pedir-cotacao", title: "Pedir cotação por e-mail", description: "Prepara o pedido de cotação a um fornecedor para a sua aprovação.", stage: "active", requires: ["email"], tool: "pedir_cotacao",
      match: /(pe[cç]a|pedir|solicit)\w*.*cota[cç]/i,
      form: [
        { name: "fornecedor", label: "Fornecedor", type: "text", required: true },
        { name: "email", label: "E-mail do fornecedor", type: "text", required: true },
        { name: "item", label: "Item ou serviço", type: "text", required: true },
        { name: "quantidade", label: "Quantidade", type: "number", required: true },
        { name: "prazo", label: "Necessário até", type: "date", required: true },
        { name: "especificacoes", label: "Especificações", type: "textarea" },
      ],
    },
    planned("carlos-pedidos", "Acompanhar pedidos", "Confirmação, prazo e entrega dos pedidos.", "Integração com o ERP ou sistema de compras"),
  ],
  "sofia-atendimento": [
    {
      id: "sofia-responder", title: "Responder cliente", description: "Escreve a resposta a partir da mensagem do cliente.", stage: "active", requires: ["ai"],
      form: [
        { name: "mensagem", label: "Mensagem do cliente", type: "textarea", required: true },
        { name: "orientacao", label: "O que a resposta precisa dizer", type: "textarea" },
        { name: "cliente", label: "Nome do cliente", type: "text" },
        { name: "email", label: "E-mail do cliente", type: "text", hint: "Só para enviar por e-mail, com a sua aprovação." },
      ],
      guidance: "Escreva a resposta ao cliente pronta para uso. Não prometa prazo, valor ou solução que o gestor não informou. Se houver nome e e-mail do cliente, use preparar_resposta_cliente; senão, entregue o texto na conversa.",
    },
    {
      id: "sofia-organizar", title: "Organizar solicitações", description: "Classifica as solicitações por assunto e urgência e entrega uma planilha.", stage: "active", requires: ["ai"],
      form: [{ name: "solicitacoes", label: "Solicitações recebidas", type: "textarea", required: true, hint: "Cole as mensagens, uma por linha ou parágrafo." }],
      guidance: "Classifique cada solicitação por assunto, urgência (com o motivo) e próximo passo. Entregue em gerar_planilha e resuma as mais urgentes.",
    },
    planned("sofia-caixa", "Ler a caixa de atendimento", "Buscar sozinha as mensagens de clientes.", "Leitura do Gmail ou WhatsApp pela conversa"),
  ],
  "julia-marketing": [
    {
      id: "julia-campanha", title: "Criar campanha", description: "Conceito, mensagens, canais e cronograma em um documento PDF.", stage: "active", requires: ["ai"],
      form: [
        { name: "oferta", label: "Produto, serviço ou oferta", type: "text", required: true },
        { name: "objetivo", label: "Objetivo", type: "text", required: true, placeholder: "Ex.: gerar pedidos de orçamento" },
        { name: "publico", label: "Público", type: "text", required: true },
        { name: "detalhes", label: "Canais, período e verba", type: "textarea" },
      ],
      guidance: "Monte a campanha e entregue em gerar_documento, com conceito, mensagens por canal, cronograma e como medir. Não invente resultados, números de mercado nem depoimentos; marque o que for hipótese.",
    },
    {
      id: "julia-conteudo", title: "Planejar conteúdos", description: "Calendário de publicações em planilha Excel.", stage: "active", requires: ["ai"],
      form: [
        { name: "tema", label: "Tema ou marca", type: "text", required: true },
        { name: "canais", label: "Canais", type: "text", required: true, placeholder: "Ex.: Instagram e LinkedIn" },
        { name: "inicio", label: "Começar em", type: "date", required: true },
        { name: "frequencia", label: "Publicações por semana", type: "number", required: true },
      ],
      guidance: "Monte quatro semanas de calendário e entregue em gerar_planilha com data, canal, formato, tema, texto e chamada.",
    },
    {
      id: "julia-imagem", title: "Criar imagem", description: "Imagem original para uma publicação.", stage: "active", requires: ["ai", "image"], tool: "gerar_imagem",
      form: [
        { name: "descricao", label: "Como deve ser a imagem", type: "textarea", required: true },
        { name: "formato", label: "Formato", type: "select", required: true, options: ["Quadrada", "Retrato", "Paisagem"] },
      ],
    },
    planned("julia-publicar", "Publicar nas redes", "Agendar e publicar conteúdo aprovado.", "Integração com as redes sociais"),
  ],
  "lucas-comercial": [
    {
      id: "lucas-oportunidades", title: "Acompanhar oportunidades", description: "Mostra quais negócios estão parados, o valor em aberto e gera a planilha.", stage: "active", requires: [], tool: "organizar_oportunidades",
      match: /oportunidade|funil|pipeline/i,
      form: [{ name: "oportunidades", label: "Oportunidades", type: "textarea", required: true, hint: `${LINE_HINT} Contato; empresa; valor; etapa; último contato. Etapas: novo, qualificado, proposta, negociação, ganho, perdido.`, placeholder: "Contato; Empresa; 12000,00; proposta; 02/12/2026" }],
    },
    {
      id: "lucas-qualificar", title: "Qualificar lead", description: "Avalia necessidade, decisão, verba e momento, e diz o que falta perguntar.", stage: "active", requires: ["ai"],
      form: [
        { name: "lead", label: "Nome e empresa", type: "text", required: true },
        { name: "informacoes", label: "O que você já sabe", type: "textarea", required: true, hint: "Conversas, necessidade, verba, prazo, quem decide." },
      ],
      guidance: "Avalie necessidade, quem decide, verba e momento usando só o que foi informado. Diga a prioridade com o motivo, o que está faltando e as próximas perguntas.",
    },
    {
      id: "lucas-followup", title: "Preparar follow-up", description: "Escreve a retomada de contato para a sua aprovação.", stage: "active", requires: ["ai", "email"],
      form: [
        { name: "contato", label: "Contato", type: "text", required: true },
        { name: "empresa", label: "Empresa", type: "text", required: true },
        { name: "email", label: "E-mail", type: "text", required: true },
        { name: "contexto", label: "Contexto da conversa", type: "textarea", required: true },
      ],
      guidance: "Escreva um follow-up breve e específico e use preparar_followup. Não ofereça desconto nem crie urgência falsa.",
    },
    planned("lucas-crm", "Atualizar o CRM", "Registrar etapas e contatos no seu CRM.", "Integração com o CRM"),
  ],
  "marta-fiscal": [
    { id: "marta-documentos", title: "Organizar documentos fiscais", description: "Lista os documentos processados, aponta campos que faltam e gera a planilha.", stage: "active", requires: [], tool: "organizar_documentos_fiscais", match: /(documento|nota)s? fisca|organiz\w*.*(documento|nota)/i },
    {
      id: "marta-obrigacoes", title: "Controlar obrigações", description: "Ordena as obrigações que você informar por vencimento e gera a planilha.", stage: "active", requires: [], tool: "controlar_obrigacoes",
      match: /obriga[cç]([aã]o|[oõ]es)/i,
      form: [{ name: "obrigacoes", label: "Obrigações da empresa", type: "textarea", required: true, hint: `${LINE_HINT} Obrigação; vencimento; responsável. Confirme a lista e as datas com a sua contabilidade.`, placeholder: "Nome da obrigação; 20/01/2027; Contabilidade" }],
    },
    planned("marta-transmitir", "Transmitir declarações", "Enviar obrigações aos órgãos.", "Integração com os sistemas do governo e certificado digital"),
  ],
  "rafael-imobiliario": [
    {
      id: "rafael-comprador", title: "Qualificar comprador", description: "Organiza o perfil de busca e aponta o que falta saber.", stage: "active", requires: ["ai"],
      form: [
        { name: "comprador", label: "Nome do interessado", type: "text", required: true },
        { name: "informacoes", label: "O que você já sabe", type: "textarea", required: true, hint: "Região, faixa de preço, prazo, financiamento, preferências." },
      ],
      guidance: "Organize o perfil de busca usando só o que foi informado, diga o que falta e sugira o próximo passo. Não infira características pessoais.",
    },
    planned("rafael-imoveis", "Encontrar imóveis", "Cruzar o perfil com os imóveis disponíveis.", "Cadastro ou integração de imóveis"),
    planned("rafael-visitas", "Agendar visitas", "Marcar visitas na agenda.", "Criação de eventos no Google Calendar"),
  ],
};

export const SKILL_OWNERS = Object.keys(REGISTRY);
export const skillsOf = (brainKey?: string): Skill[] => (brainKey && REGISTRY[brainKey]) || [];
export const skillsFor = (employee: { role: string; department?: string; name?: string }) => skillsOf(brainKeyFor(employee));

/* ------------------------------------------------------------------ estado real */

/** O que o servidor tem configurado agora. */
export interface ChatCapabilities { ai: boolean; image: boolean; email: boolean }
export const NO_CAPABILITIES: ChatCapabilities = { ai: false, image: false, email: false };

export const REQUIREMENT_LABEL: Record<SkillRequirement, string> = { ai: "precisa da IA", image: "precisa do modelo de imagem", email: "precisa do Gmail" };
const REQUIREMENT_REASON: Record<SkillRequirement, string> = {
  ai: "a inteligência artificial ainda não está configurada no servidor",
  image: "o modelo de imagem ainda não está configurado no servidor",
  email: "o Gmail não está conectado para envio",
};

/** Primeiro requisito que falta; undefined quando nada falta. */
export const missingRequirement = (skill: Skill, capabilities: ChatCapabilities) => skill.requires.find((item) => !capabilities[item]);
export const isReady = (skill: Skill, capabilities: ChatCapabilities) => skill.stage === "active" && !missingRequirement(skill, capabilities);
export const unavailableReason = (skill: Skill, requirement: SkillRequirement) => `Não executei "${skill.title}": ${REQUIREMENT_REASON[requirement]}.`;

/** Sugestões de uma conversa nova: as que funcionam agora primeiro. Planejadas nunca entram. */
export function suggestedSkills(skills: Skill[], capabilities: ChatCapabilities, limit = 4) {
  const active = skills.filter((skill) => skill.stage === "active" && !skill.attachment);
  return [...active.filter((skill) => isReady(skill, capabilities)), ...active.filter((skill) => !isReady(skill, capabilities))].slice(0, limit);
}

/** Sem modelo, um pedido escrito que corresponde a uma habilidade com ferramenta começa essa habilidade. */
export const matchSkill = (text: string, skills: Skill[]) => skills.find((skill) => skill.stage === "active" && skill.tool && skill.match?.test(text));

/** Resumo legível do que foi pedido: é a mensagem do gestor na conversa e o que o modelo lê. */
export function skillMessage(skill: Skill, values: SkillValues = {}) {
  const lines = (skill.form ?? []).flatMap((field) => {
    const value = values[field.name]?.trim();
    return value ? [`${field.label}:${value.includes("\n") ? "\n" : " "}${value}`] : [];
  });
  return [skill.title, ...lines].join("\n");
}
