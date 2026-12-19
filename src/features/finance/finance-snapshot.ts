/**
 * Retrato dos dados que alimenta as ferramentas determinísticas dos funcionários. Sem dependência de servidor:
 * no modo local o navegador monta o retrato; no conectado, o servidor lê do banco.
 */
import { z } from "zod";
import type { FinancialAccount, FinancialEntry } from "@/types/domain";

const text = (max: number) => z.string().transform((value) => value.slice(0, max));

export const snapshotSchema = z.object({
  entries: z.array(z.object({
    direction: z.enum(["payable", "receivable"]), counterparty: text(160), description: text(240), amount: z.number().finite(), paidAmount: z.number().finite(),
    dueDate: text(10), status: z.enum(["open", "partial", "paid", "overdue"]), category: text(80),
  })).max(5_000),
  balances: z.array(z.object({ accountName: text(120), balance: z.number().finite(), balanceAt: text(40) })).max(200),
  documents: z.array(z.object({ fileName: text(160), status: text(20), counterparty: text(160).optional(), amount: z.number().finite().optional(), dueDate: text(20).optional(),
    type: text(20).optional(), taxId: text(30).optional(), documentNumber: text(80).optional(), issueDate: text(20).optional(),
  })).max(500),
  tasks: z.array(z.object({ title: text(160), status: text(40) })).max(100),
  approvals: z.array(z.object({ title: text(160), status: text(40), impact: text(300), amount: z.number().finite().optional() })).max(100),
  /** Contas a receber vencidas, com o contato do cliente: base das cobranças. */
  receivables: z.array(z.object({ id: z.string().min(1).max(120), customerName: text(160), customerEmail: text(254).optional(), document: text(160), amount: z.number().finite().positive(), dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) })).max(200).optional(),
  company: text(160).optional(),
});
export type FinanceSnapshot = z.infer<typeof snapshotSchema>;

/** Data de hoje no Brasil (AAAA-MM-DD). `toISOString` viraria o dia às 21h. */
export const todayInBrazil = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(now);

type AccountInput = Pick<FinancialAccount, "id" | "customerName" | "document" | "amount" | "dueDate" | "direction" | "status" | "createdAt">;

/** Contas sincronizadas ou importadas no formato dos lançamentos, para um único cálculo. */
export function accountsToEntries(accounts: AccountInput[], today: string): FinancialEntry[] {
  return accounts.filter((account) => account.status !== "cancelled").map((account) => ({
    id: `synced-${account.id}`,
    direction: account.direction ?? "receivable",
    counterparty: account.customerName,
    description: account.document,
    amount: account.amount,
    paidAmount: account.status === "paid" ? account.amount : 0,
    dueDate: account.dueDate,
    status: account.status === "paid" ? "paid" : account.status === "overdue" || account.dueDate < today ? "overdue" : "open",
    category: account.direction === "payable" ? "Despesas operacionais" : "Receitas operacionais",
    sourceDocumentIds: [],
    createdAt: account.createdAt,
  }));
}
