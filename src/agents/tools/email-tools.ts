/**
 * E-mails preparados na conversa. Nenhuma ferramenta daqui envia nada: todas gravam o rascunho nos
 * armazenamentos que já existiam e devolvem um pedido de autorização, revisado em "Revisar e decidir".
 * O envio só acontece nas rotas approve-and-send, depois da decisão do gestor.
 */
import { z } from "zod";
import { prepareLocalAgentOutboundEmail } from "@/features/customer-operations/local-outbound-email-store";
import type { FinanceSnapshot } from "@/features/finance/finance-snapshot";
import { isValidCollectionEmail } from "@/features/finance/collection-email";
import { pendingLocalCollections, prepareLocalCollectionActions } from "@/features/finance/local-collection-store";
import { prepareLocalSupplierQuoteRequests } from "@/features/procurement/local-quote-request-store";
import type { Approval, CollectionEmailAction } from "@/types/domain";
import { ToolDelivery, ToolInputError, type ChatApproval, type ChatTool } from "../engine/contracts";
import { brl, cents, plural, readDate, type Workbench } from "./workbench";

const REVIEW = "Nada foi enviado: revise e decida logo abaixo na conversa.";
const company = (bench: Workbench) => bench.company?.trim() || "nossa empresa";

/** Só roda com o Gmail conectado; sem ele, entrega o aviso com o caminho para conectar. */
function emailTool(bench: Workbench, tool: ChatTool): ChatTool {
  return {
    ...tool,
    async execute(input, progress) {
      const missing = await bench.missing("email");
      if (!missing) return tool.execute(input, progress);
      return new ToolDelivery({
        output: { erro: "O Gmail não está conectado para envio; nada foi preparado. O aviso para conectar já está na conversa. Se fizer sentido, entregue o texto na própria resposta." },
        headline: "Não preparei o e-mail: o Gmail não está conectado para envio.", detail: "Gmail não conectado para envio", parts: [missing], state: "error",
      });
    },
  };
}

function recipient(name: string, email: string) {
  if (!name.trim()) throw new ToolInputError("Falta o nome do destinatário.");
  if (!isValidCollectionEmail(email)) throw new ToolInputError(`O e-mail "${email.slice(0, 80)}" não é válido.`);
  return { name: name.trim().slice(0, 120), email: email.trim().toLowerCase() };
}
/** A lista de destinatários permitidos protege o ambiente de testes; o motivo vai inteiro para o gestor. */
const blocked = (reason: string) => new ToolInputError(/allowlist/i.test(reason) ? "O destinatário não está na lista de envios permitidos do servidor (CREWOS_GMAIL_SEND_ALLOWLIST), então o e-mail não foi preparado." : reason);

function request(input: { taskId: string; task: string; description: string; approval: Omit<Approval, "taskId" | "status" | "requestedAt">; decided?: boolean }): ChatApproval {
  return { task: { id: input.taskId, title: input.task, description: input.description }, approval: { ...input.approval, taskId: input.taskId, status: input.decided ? "aprovada" : "pendente", requestedAt: "Agora" } };
}

function collectionRequest(action: CollectionEmailAction): ChatApproval {
  return request({
    // Aprovada antes, com envio em andamento ou que falhou: volta com o estado real, não como nova decisão.
    decided: action.approvalStatus === "approved",
    taskId: action.taskId, task: `Cobrar ${action.customerName}`, description: "Cobrança preparada na conversa, aguardando a decisão do gestor.",
    approval: {
      id: action.approvalId, employeeId: "ana", title: `Enviar cobrança para ${action.customerName}`, description: `${plural(action.accounts.length, "título será enviado", "títulos serão enviados")} para ${action.to}.`,
      impact: `Recuperação potencial de ${brl(action.totalAmount)}. O Gmail só será acionado após a sua aprovação.`, risk: "médio", amount: action.totalAmount, relatedAccountIds: action.accountIds, externalActionId: action.id, externalActionStatus: action.status,
    },
  });
}

export function collectionTool(bench: Workbench, load: () => Promise<FinanceSnapshot>): ChatTool {
  return emailTool(bench, {
    name: "preparar_cobrancas", label: "Preparando as cobranças", schema: z.object({}),
    description: "Prepara um e-mail de cobrança para cada cliente com contas a receber vencidas. Cada um fica aguardando a aprovação do gestor; nada é enviado.",
    async execute(_input, progress) {
      const overdue = (await load()).receivables ?? [];
      if (!overdue.length) throw new ToolInputError("Não há contas a receber vencidas com cadastro de cliente. Nenhuma cobrança foi preparada.");
      // Cobrança já preparada e sem decisão volta para a tela em vez de virar um segundo e-mail.
      const waiting = (await pendingLocalCollections()).filter((action) => action.accountIds.some((id) => overdue.some((account) => account.id === id)));
      const covered = new Set(waiting.flatMap((action) => action.accountIds));
      const fresh = overdue.filter((account) => !covered.has(account.id)).slice(0, 20);
      const run = () => prepareLocalCollectionActions({ taskId: crypto.randomUUID(), companyName: company(bench), accounts: fresh });
      const prepared = fresh.length ? await (progress ? progress.step("Escrevendo os e-mails de cobrança", run) : run()) : { actions: [], blocked: [] };
      const actions = [...waiting, ...prepared.actions];
      const reasons = [...new Set(prepared.blocked.map((item) => `${item.customerName}: ${/allowlist/i.test(item.reason) ? "e-mail fora da lista de envios permitidos do servidor" : item.reason.toLowerCase()}`))];
      const skipped = reasons.length ? ` Sem cobrança preparada: ${reasons.slice(0, 5).join("; ")}${reasons.length > 5 ? ` e mais ${reasons.length - 5}` : ""}.` : "";
      if (!actions.length) throw new ToolInputError(`Nenhuma cobrança pôde ser preparada.${skipped}`);
      const total = cents(actions.reduce((sum, action) => sum + action.totalAmount, 0));
      return new ToolDelivery({
        output: { aguardando_aprovacao: actions.map((action) => ({ cliente: action.customerName, valor: brl(action.totalAmount) })), nao_preparadas: reasons, enviado: false },
        headline: `${plural(actions.length, "cobrança aguarda", "cobranças aguardam")} a sua autorização, somando ${brl(total)}. ${REVIEW}${skipped}`,
        detail: `${plural(prepared.actions.length, "rascunho novo", "rascunhos novos")}, ${waiting.length} já aguardando, ${plural(prepared.blocked.length, "bloqueado", "bloqueados")}`,
        approvals: actions.map(collectionRequest),
      });
    },
  });
}

export function quoteRequestTool(bench: Workbench): ChatTool {
  const schema = z.object({
    fornecedor: z.string(), email: z.string(), item: z.string(), quantidade: z.string().describe("Número"), prazo: z.string().describe("Necessário até, AAAA-MM-DD"), especificacoes: z.string().nullable(),
  });
  return emailTool(bench, {
    name: "pedir_cotacao", label: "Preparando o pedido de cotação", schema,
    description: "Prepara um e-mail pedindo cotação a um fornecedor, com os dados que o gestor informou. Fica aguardando aprovação; nada é enviado.",
    async execute(raw) {
      const input = raw as z.infer<typeof schema>;
      const to = recipient(input.fornecedor, input.email);
      const quantity = Number(input.quantidade.replace(",", "."));
      if (!Number.isFinite(quantity) || quantity <= 0) throw new ToolInputError("A quantidade precisa ser um número maior que zero.");
      const neededBy = readDate(input.prazo, 1, "prazo");
      if (!neededBy || neededBy < bench.today) throw new ToolInputError("Informe um prazo a partir de hoje.");
      const item = input.item.trim().slice(0, 120);
      if (!item) throw new ToolInputError("Falta o item ou serviço.");
      const now = new Date().toISOString();
      const taskId = crypto.randomUUID();
      const { actions, blocked: refused } = await prepareLocalSupplierQuoteRequests({
        taskId, companyName: company(bench),
        request: { id: crypto.randomUUID(), title: item, category: "Compra", quantity, budget: 0, neededBy, project: "Uso geral", notes: (input.especificacoes ?? "").slice(0, 2_000), status: "requesting_quotes", createdAt: now },
        suppliers: [{ id: crypto.randomUUID(), name: to.name, email: to.email, categories: [], notes: "", source: "manual", createdAt: now }],
      });
      const action = actions[0];
      if (!action) throw blocked(refused[0]?.reason ?? "O pedido não pôde ser preparado.");
      return new ToolDelivery({
        output: { aguardando_aprovacao: { fornecedor: to.name, item }, enviado: false },
        headline: `O pedido de cotação para ${to.name} aguarda a sua autorização. ${REVIEW}`, detail: `Rascunho para ${to.email}`,
        approvals: [request({
          taskId, task: `Pedir cotação de ${item}`, description: "Pedido de cotação preparado na conversa, aguardando a decisão do gestor.",
          approval: { id: action.approvalId, employeeId: "carlos", title: `Solicitar cotação a ${to.name}`, description: `Mensagem para ${to.email}.`, impact: "Consulta de preço. Não representa compromisso de compra.", risk: "baixo", relatedPurchaseRequestId: action.requestId, externalActionId: action.id, externalActionKind: "supplier_quote_request", externalActionStatus: action.status },
        })],
      });
    },
  });
}

const messageFields = { assunto: z.string(), texto: z.string().describe("Mensagem completa, pronta para envio, sem campos a preencher") };
const supportSchema = z.object({ cliente: z.string(), email: z.string(), ...messageFields });
const salesSchema = z.object({ contato: z.string(), empresa: z.string(), email: z.string(), ...messageFields });

async function prepareMessage(bench: Workbench, kind: "support_reply" | "sales_followup", input: { name: string; company: string; email: string; assunto: string; texto: string }) {
  const to = recipient(input.name, input.email);
  if (/\[[^\]\n]{3,}\]/.test(input.texto)) throw new ToolInputError("O texto ainda tem um campo a preencher entre colchetes. Complete ou pergunte ao gestor.");
  const now = new Date().toISOString();
  const taskId = crypto.randomUUID();
  const base = { id: crypto.randomUUID(), source: "manual" as const, createdAt: now };
  const draft = { subject: input.assunto, body: input.texto };
  const reply = kind === "support_reply";
  const action = await (reply
    ? prepareLocalAgentOutboundEmail({ taskId, companyName: company(bench), kind, draft, entity: { ...base, customerName: to.name, customerEmail: to.email, subject: input.assunto, message: "", priority: "média", status: "open" } })
    : prepareLocalAgentOutboundEmail({ taskId, companyName: company(bench), kind, draft, entity: { ...base, contactName: to.name, companyName: input.company, email: to.email, context: "", stage: "novo", status: "active" } })
  ).catch((error: unknown) => { throw blocked(error instanceof Error ? error.message : "O e-mail não pôde ser preparado."); });
  const title = reply ? `Responder ${to.name}` : `Enviar follow-up para ${to.name}`;
  return new ToolDelivery({
    output: { aguardando_aprovacao: { destinatario: to.name, assunto: action.subject }, enviado: false },
    headline: `O e-mail para ${to.name} aguarda a sua autorização. ${REVIEW}`, detail: `Rascunho para ${to.email}`,
    approvals: [request({
      taskId, task: title, description: "Mensagem preparada na conversa, aguardando a decisão do gestor.",
      approval: { id: action.approvalId, employeeId: action.employeeId, title, description: `Mensagem para ${to.email}.`, impact: `Assunto: ${action.subject}. O Gmail só será acionado após a sua aprovação.`, risk: "baixo", externalActionId: action.id, externalActionKind: kind, externalActionStatus: action.status },
    })],
  });
}

export const supportEmailTool = (bench: Workbench): ChatTool => emailTool(bench, {
  name: "preparar_resposta_cliente", label: "Preparando a resposta ao cliente", schema: supportSchema,
  description: "Guarda a resposta que você escreveu para um cliente como e-mail aguardando a aprovação do gestor. Só com nome e e-mail informados pelo gestor; nada é enviado.",
  execute: (raw) => { const input = raw as z.infer<typeof supportSchema>; return prepareMessage(bench, "support_reply", { ...input, name: input.cliente, company: "" }); },
});

export const followupEmailTool = (bench: Workbench): ChatTool => emailTool(bench, {
  name: "preparar_followup", label: "Preparando o follow-up", schema: salesSchema,
  description: "Guarda o follow-up que você escreveu como e-mail aguardando a aprovação do gestor. Só com contato, empresa e e-mail informados pelo gestor; nada é enviado.",
  execute: (raw) => { const input = raw as z.infer<typeof salesSchema>; return prepareMessage(bench, "sales_followup", { ...input, name: input.contato, company: input.empresa }); },
});
