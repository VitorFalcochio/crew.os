import { moneyFailureMessage, parseFirstMoney } from "@/lib/money";

type JsonRecord = Record<string, unknown>;

const record = (value: unknown): JsonRecord => value && typeof value === "object" && !Array.isArray(value) ? value as JsonRecord : {};
const text = (...values: unknown[]) => values.find((value) => typeof value === "string" && value.trim())?.toString().trim() ?? "";
const scalar = (value: unknown) => typeof value === "number" || typeof value === "string" ? value : undefined;
/** INT-02: parser monetário único; nunca infla "1250.50" nem converte falha em 0. */
const amount = (...values: unknown[]) => parseFirstMoney(...values.map(scalar));
/** INT-03: vencimento ausente/inválido não vira "hoje". Aceita YYYY-MM-DD (com ou sem horário) e preserva o dia informado. */
export function parseProviderDate(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T\s])/.exec(value.trim());
  if (!match) return undefined;
  const [, year, month, day] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  return date.getUTCFullYear() === Number(year) && date.getUTCMonth() === Number(month) - 1 && date.getUTCDate() === Number(day) ? `${year}-${month}-${day}` : undefined;
}

export function normalizeContaAzulEmail(item: JsonRecord) {
  const billing = record(item.contato_cobranca_faturamento);
  const billingEmails = Array.isArray(billing.emails) ? billing.emails : [];
  const first = text(billingEmails[0], item.email).split(/[;,]/)[0]?.trim().toLowerCase();
  return first && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(first) ? first : undefined;
}

export function normalizeContaAzulContact(item: JsonRecord, profile: "customer" | "supplier") {
  const externalId = text(item.id, item.uuid, item.id_pessoa);
  if (!externalId) return null;
  return {
    external_id: externalId,
    profile,
    name: text(item.nome, item.razao_social, item.nome_fantasia, "Contato sem nome"),
    trade_name: text(item.nome_fantasia) || null,
    document: text(item.cnpj, item.cpf, item.documento) || null,
    email: normalizeContaAzulEmail(item) ?? null,
    active: item.ativo !== false,
    metadata: { profiles: Array.isArray(item.perfis) ? item.perfis : [] },
  };
}
function eventParty(item: JsonRecord, direction: "receivable" | "payable") {
  return record(item[direction === "receivable" ? "cliente" : "fornecedor"] ?? item.pessoa ?? item.contato);
}

export function normalizeContaAzulFinancialEvent(item: JsonRecord, direction: "receivable" | "payable", today = new Date().toISOString().slice(0, 10)) {
  const party = eventParty(item, direction);
  const valueDetails = record(item.detalhe_valor ?? item.valor);
  const externalId = text(item.id, item.id_parcela, item.uuid, item.id_evento_financeiro);
  if (!externalId) return { kind: "skip" } as const;
  const reasons: string[] = [];
  const dueDate = parseProviderDate(item.data_vencimento ?? item.vencimento);
  if (!dueDate) reasons.push("vencimento ausente ou inválido");
  const parsedAmount = amount(item.valor, item.valor_liquido, valueDetails.valor_liquido, valueDetails.total, item.total);
  if (!parsedAmount.ok) reasons.push(moneyFailureMessage[parsedAmount.reason]);
  else if (parsedAmount.value < 0) reasons.push("valor negativo");
  if (reasons.length || !dueDate || !parsedAmount.ok) return { kind: "review", externalId, reasons } as const;
  const providerStatus = text(item.status, item.situacao).toUpperCase();
  let status: "open" | "paid" | "overdue" | "cancelled" = "open";
  if (["RECEBIDO", "PAGO", "QUITADO"].includes(providerStatus)) status = "paid";
  else if (["PERDIDO", "CANCELADO"].includes(providerStatus)) status = "cancelled";
  else if (providerStatus === "ATRASADO" || dueDate < today) status = "overdue";
  return { kind: "ok", row: {
    external_id: externalId,
    customer_name: text(party.nome, party.nome_fantasia, item.nome_cliente, item.nome_fornecedor, item.descricao, direction === "receivable" ? "Cliente Conta Azul" : "Fornecedor Conta Azul"),
    document: text(item.numero_documento, item.documento, item.descricao) || null,
    amount: parsedAmount.value,
    due_date: dueDate,
    direction,
    status,
    source: "conta-azul",
    metadata: {
      customerEmail: normalizeContaAzulEmail(party) ?? normalizeContaAzulEmail(item),
      providerStatus,
      contactExternalId: text(party.id, party.uuid) || undefined,
    },
  } } as const;
}

export function normalizeContaAzulBalance(account: JsonRecord, balancePayload: JsonRecord, at = new Date().toISOString()) {
  const externalId = text(account.id, account.uuid, account.id_conta_financeira);
  if (!externalId) return { kind: "skip" } as const;
  const balance = amount(balancePayload.saldo_atual, balancePayload.saldo);
  if (!balance.ok) return { kind: "review", externalId, reasons: [`saldo: ${moneyFailureMessage[balance.reason]}`] } as const;
  return { kind: "ok", row: {
    external_account_id: externalId,
    account_name: text(account.nome, account.descricao, "Conta financeira"),
    account_type: text(account.tipo, account.tipo_conta) || null,
    balance: balance.value,
    active: account.ativo !== false,
    balance_at: at,
    metadata: { bank: text(account.banco, account.nome_banco) || undefined },
  } } as const;
}
