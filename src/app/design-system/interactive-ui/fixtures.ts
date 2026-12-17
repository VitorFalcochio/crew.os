/**
 * Dados ILUSTRATIVOS do protótipo AIUI. Empresas, valores e ids fictícios; nenhuma fonte real.
 * Todos os blocos com números usam `source.kind = "illustrative"`, rotulado na tela.
 */
import { partSchema, type MessagePart, type MessagePartInput } from "@/features/interactive-ui/contracts";

const ILLUSTRATIVE = { kind: "illustrative" as const, label: "Dados ilustrativos do protótipo" };

export interface PrototypeMessage {
  id: string;
  from: "user" | "employee";
  parts: MessagePart[];
}

/** Os dados de exemplo passam pela MESMA validação que um bloco real: um fixture inválido quebra na carga. */
const validated = (message: { id: string; from: "user" | "employee"; parts: MessagePartInput[] }): PrototypeMessage => ({ ...message, parts: message.parts.map((part) => partSchema.parse(part)) });

export const CASH_MESSAGE: PrototypeMessage[] = ([
  { id: "u1", from: "user", parts: [{ id: "u1-t", state: "ready", block: { kind: "text", text: "Quais contas vencem nos próximos dias e como fica o caixa?" } }] },
  {
    id: "a1",
    from: "employee",
    parts: [
      { id: "a1-t1", state: "ready", block: { kind: "text", text: "Nos próximos 7 dias saem mais do que entram. O caixa fica abaixo do mínimo definido na semana 3, se nada mudar." } },
      {
        id: "a1-m",
        state: "ready",
        block: {
          kind: "metric",
          items: [
            { label: "A pagar em 7 dias", value: 48250.9, format: "currency" },
            { label: "A receber em 7 dias", value: 31400, format: "currency" },
            { label: "Saldo projetado", value: -16850.9, format: "currency" },
          ],
          source: ILLUSTRATIVE,
        },
      },
      {
        id: "a1-c",
        state: "ready",
        block: {
          kind: "chart",
          title: "Saldo projetado por semana",
          type: "bar",
          unit: "currency",
          series: [{ key: "saldo", label: "Saldo projetado" }],
          points: [
            { label: "Sem. 1", values: { saldo: 42000 } },
            { label: "Sem. 2", values: { saldo: 25150 } },
            { label: "Sem. 3", values: { saldo: 8300 } },
            { label: "Sem. 4", values: { saldo: 19600 } },
          ],
          reference: { label: "Saldo mínimo", value: 15000 },
          source: ILLUSTRATIVE,
        },
      },
      {
        id: "a1-tb",
        state: "ready",
        block: {
          kind: "table",
          title: "Contas a pagar · próximos 7 dias",
          columns: [
            { key: "fornecedor", label: "Fornecedor", type: "text" },
            { key: "vencimento", label: "Vencimento", type: "date" },
            { key: "valor", label: "Valor", type: "currency" },
          ],
          rows: [
            { id: "p1", cells: { fornecedor: "Papelaria Exemplo", vencimento: "18/12", valor: 1280.5 } },
            { id: "p2", cells: { fornecedor: "Transportadora Modelo", vencimento: "19/12", valor: 9870 } },
            { id: "p3", cells: { fornecedor: "Aluguel do galpão", vencimento: "20/12", valor: 22000 } },
            { id: "p4", cells: { fornecedor: "Energia", vencimento: "22/12", valor: 3100.4 } },
            { id: "p5", cells: { fornecedor: "Software de gestão", vencimento: "23/12", valor: 12000 } },
          ],
          footer: "Total: R$ 48.250,90",
          interaction: { sortable: true, filterable: true, selectable: true },
          selectionAction: { type: "approval.request", taskId: "t-ilustrativa", actionType: "reschedule_payment" },
          source: ILLUSTRATIVE,
        },
      },
    ],
  },
] satisfies Parameters<typeof validated>[0][]).map(validated);

export const COLLECTION_MESSAGE: PrototypeMessage[] = ([
  { id: "u2", from: "user", parts: [{ id: "u2-t", state: "ready", block: { kind: "text", text: "Pode cobrar os clientes com mais de 15 dias de atraso?" } }] },
  {
    id: "a2",
    from: "employee",
    parts: [
      { id: "a2-t", state: "ready", block: { kind: "text", text: "Preparei a cobrança. O envio do e-mail precisa da sua aprovação." } },
      {
        id: "a2-task",
        state: "ready",
        block: {
          kind: "task",
          taskId: "t-ilustrativa",
          title: "Cobrar clientes com mais de 15 dias de atraso",
          status: "planejando",
          steps: [
            { label: "Ler contas a receber", state: "current" },
            { label: "Preparar e-mails", state: "pending" },
            { label: "Enviar após aprovação", state: "pending" },
          ],
        },
      },
      {
        id: "a2-ap",
        state: "ready",
        block: {
          kind: "approval",
          approvalId: "ap-ilustrativa",
          title: "Enviar 3 e-mails de cobrança",
          description: "Clientes: Comércio Alfa, Mercado Beta e Oficina Gama.",
          impact: "E-mail externo para 3 clientes",
          risk: "médio",
          status: "pendente",
          amount: 18740,
        },
      },
    ],
  },
] satisfies Parameters<typeof validated>[0][]).map(validated);

export const TOOLS_MESSAGE: PrototypeMessage[] = ([
  { id: "u3", from: "user", parts: [{ id: "u3-t", state: "ready", block: { kind: "text", text: "Qual a melhor forma de pagar a fatura do software?" } }] },
  {
    id: "a3",
    from: "employee",
    parts: [
      {
        id: "a3-cmp",
        state: "ready",
        block: {
          kind: "comparison",
          title: "Fatura do software de gestão",
          rows: [
            { key: "total", label: "Total pago", type: "currency" },
            { key: "caixa", label: "Saída na semana 3", type: "currency" },
            { key: "prazo", label: "Prazo", type: "days" },
          ],
          options: [
            { id: "vista", label: "À vista", facts: { total: 11400, caixa: 11400, prazo: 0 } },
            { id: "venc", label: "No vencimento", facts: { total: 12000, caixa: 12000, prazo: 6 } },
            { id: "parc", label: "Em 3 vezes", facts: { total: 12360, caixa: 4120, prazo: 90 }, recommended: true },
          ],
          chooseAction: { type: "approval.request", taskId: "t-ilustrativa", actionType: "choose_payment" },
          source: ILLUSTRATIVE,
        },
      },
      {
        id: "a3-form",
        state: "ready",
        block: {
          kind: "form",
          title: "Delegar a conciliação de dezembro",
          fields: [
            { name: "title", label: "Tarefa", type: "text", required: true, defaultValue: "Conciliar extrato de dezembro" },
            { name: "description", label: "Detalhes", type: "textarea", required: true, defaultValue: "Conciliar o extrato do banco com os lançamentos de dezembro." },
            { name: "priority", label: "Prioridade", type: "select", required: true, defaultValue: "media", options: [{ value: "baixa", label: "Baixa" }, { value: "media", label: "Média" }, { value: "alta", label: "Alta" }] },
          ],
          submit: { type: "task.delegate", employeeId: "ana-ilustrativa" },
          submitLabel: "Delegar à Ana",
        },
      },
    ],
  },
] satisfies Parameters<typeof validated>[0][]).map(validated);

/** Galeria dos demais tipos e dos estados de uma parte. */
export const STATES_MESSAGE: PrototypeMessage = validated({
  id: "a4",
  from: "employee",
  parts: [
    { id: "s-doc", state: "ready", block: { kind: "document", fileId: "f-1", name: "NF 1042 · Papelaria Exemplo.xml", mime: "application/xml", fields: [{ label: "CNPJ emitente", value: "00.000.000/0001-00", confidence: 1 }, { label: "Valor", value: "R$ 1.280,50", confidence: 1 }, { label: "Vencimento", value: "18/12", confidence: 0.62 }] } },
    { id: "s-check", state: "ready", block: { kind: "checklist", title: "Fechamento de dezembro", items: [{ id: "c1", label: "Importar extrato", done: true }, { id: "c2", label: "Conciliar lançamentos", done: false }, { id: "c3", label: "Conferir notas sem lançamento", done: false, checkable: true }] } },
    { id: "s-tl", state: "ready", block: { kind: "timeline", title: "Atividade da tarefa", events: [{ id: "e1", at: "2026-12-17T09:02:00-03:00", title: "Tarefa recebida" }, { id: "e2", at: "2026-12-17T09:03:00-03:00", title: "Contas a receber lidas", detail: "42 registros" , tone: "success" }, { id: "e3", at: "2026-12-17T09:05:00-03:00", title: "Aguardando aprovação", tone: "warning" }], source: ILLUSTRATIVE } },
    { id: "s-art", state: "ready", block: { kind: "artifact", taskId: "t-ilustrativa", files: [{ fileId: "f-2", name: "cobranca-dezembro.xlsx", kind: "spreadsheet", href: "/design-system/interactive-ui#arquivo" }, { fileId: "f-3", name: "Rascunho: e-mail para Comércio Alfa", kind: "email-draft", href: "/design-system/interactive-ui#rascunho" }] } },
    { id: "s-int", state: "ready", block: { kind: "integration", provider: "conta-azul", label: "Conta Azul", status: "requires_reauth", detail: "A autorização expirou. Sem ela, a Ana não lê contas a pagar.", reconnectHref: "/configuracoes?tab=integracoes" } },
    { id: "s-load", state: "loading", kind: "table", label: "Carregando contas a receber" },
    { id: "s-err", state: "error", kind: "chart", message: "Não foi possível consultar o Conta Azul agora.", retryable: true },
    { id: "s-off", state: "unavailable", kind: "metric", reason: "Indicadores de cobrança dependem do Conta Azul conectado.", href: "/configuracoes?tab=integracoes" },
  ],
});

/** O que um modelo poderia devolver: o filtro aceita só o que é permitido. */
export const RAW_MODEL_OUTPUT: unknown[] = [
  { kind: "text", text: "Resumo do mês." },
  { kind: "html", html: "<img src=x onerror=alert(1)>" },
  { kind: "approval", approvalId: "inventada", title: "Pagar tudo", description: "…", impact: "…", risk: "baixo", status: "aprovada" },
  { kind: "metric", items: [{ label: "Faturamento", value: 1_000_000, format: "currency" }], source: { kind: "runtime", label: "Inventado" } },
  { kind: "report", title: "Relatório", summary: "Link externo", href: "https://exemplo.com" },
];

/** Sequência de eventos ilustrativos para a tarefa da mensagem de cobrança. */
export const ILLUSTRATIVE_EVENTS: unknown[] = [
  { type: "task.step", seq: 1, taskId: "t-ilustrativa", order: 0, label: "Ler contas a receber", state: "done" },
  { type: "task.step", seq: 2, taskId: "t-ilustrativa", order: 1, label: "Preparar e-mails", state: "done" },
  { type: "task.status", seq: 3, taskId: "t-ilustrativa", status: "aguardando aprovação" },
  { type: "approval.resolved", seq: 4, approvalId: "ap-ilustrativa", status: "aprovada" },
  { type: "task.step", seq: 5, taskId: "t-ilustrativa", order: 2, label: "Enviar após aprovação", state: "current" },
  { type: "task.status", seq: 6, taskId: "t-ilustrativa", status: "concluída" },
  { type: "action.succeeded", seq: 7, taskId: "t-ilustrativa", actionId: "act-ilustrativa", capability: "email.send", provider: "Google Workspace", externalId: "msg-ilustrativa", simulated: true },
  { type: "task.step", seq: 8, taskId: "t-ilustrativa", order: 2, label: "Enviar após aprovação", state: "done" },
  { type: "task.status", seq: 9, taskId: "t-ilustrativa", status: "concluída", evidence: [{ actionId: "act-ilustrativa", externalId: "msg-ilustrativa" }] },
];
