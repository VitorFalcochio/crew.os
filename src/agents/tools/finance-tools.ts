/**
 * Ferramentas financeiras da Ana: somente leitura e determinísticas. Totais, filtros e projeções saem
 * daqui (o mesmo `buildFinancialOverview` das telas); o modelo só escolhe a consulta e explica.
 */
import { z } from "zod";
import { buildFinancialOverview } from "@/features/finance/financial-operations";
import type { FinanceSnapshot } from "@/features/finance/finance-snapshot";
import type { FinancialDocument, FinancialEntry } from "@/types/domain";
import type { EmployeeBrain } from "../brains/brain";
import type { ChatTool } from "../engine/contracts";

export type FinanceArea = "payable" | "receivable" | "cash_flow" | "balance";
export interface FinanceSource {
  load(): Promise<FinanceSnapshot>;
  /** Áreas que o gestor bloqueou para este funcionário. */
  denied: ReadonlySet<FinanceArea>;
  today: string;
  /** De onde vêm os números, dito ao modelo. */
  label: string;
}

const brl = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pending = (entry: { amount: number; paidAmount: number }) => Math.max(0, entry.amount - entry.paidAmount);
const total = (entries: { amount: number; paidAmount: number }[]) => brl(Math.round(entries.reduce((sum, entry) => sum + pending(entry), 0) * 100) / 100);
const fold = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const daysLate = (dueDate: string, today: string) => Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${dueDate}T12:00:00Z`)) / 86_400_000);
const DIRECTION = { payable: "a pagar", receivable: "a receber" } as const;
const LIST_LIMIT = 30;

const listInput = z.object({
  tipo: z.enum(["a_pagar", "a_receber", "todas"]),
  situacao: z.enum(["em_aberto", "vencidas", "pagas", "todas"]).describe("em_aberto inclui as vencidas"),
  contraparte: z.string().nullable().describe("Parte do nome do cliente ou fornecedor, ou null"),
  vencimento_de: z.string().nullable().describe("AAAA-MM-DD ou null"),
  vencimento_ate: z.string().nullable().describe("AAAA-MM-DD ou null"),
});
const projectionInput = z.object({ dias: z.enum(["7", "15", "30", "60", "90"]) });
const noInput = z.object({});

export function financeTools(source: FinanceSource, brain: EmployeeBrain): ChatTool[] {
  // O cérebro declara a autonomia; sem leitura declarada, a ferramenta nem é oferecida ao modelo.
  if (!["read", "draft"].includes(brain.tools.consult_accounts ?? "")) return [];
  const visible = (snapshot: FinanceSnapshot) => snapshot.entries.filter((entry) => !source.denied.has(entry.direction));
  const overview = (snapshot: FinanceSnapshot) => buildFinancialOverview(visible(snapshot) as FinancialEntry[], snapshot.documents as FinancialDocument[], source.today);
  const context = (snapshot: FinanceSnapshot) => ({
    fonte: source.label,
    data_de_hoje: source.today,
    lancamentos_cadastrados: visible(snapshot).length,
    ...(visible(snapshot).length === 0 && { aviso: "Não há lançamentos cadastrados. Isso significa falta de dados, e não saldo ou dívida zero." }),
    ...(source.denied.size > 0 && { sem_permissao_para: [...source.denied] }),
  });

  const tools: ChatTool[] = [];
  const add = <T,>(name: string, label: string, description: string, schema: z.ZodType<T>, run: (input: T, snapshot: FinanceSnapshot) => unknown) =>
    tools.push({ name, label, description, schema, execute: async (input) => run(input as T, await source.load()) });

  if (!source.denied.has("payable") || !source.denied.has("receivable")) {
    add("resumo_financeiro", "Consultando o resumo financeiro", "Totais em aberto a pagar e a receber, vencidos, próximos 7 dias e pontos de atenção.", noInput, (_input, snapshot) => {
      const data = overview(snapshot);
      return {
        ...context(snapshot),
        ...(!source.denied.has("payable") && { a_pagar: { total_em_aberto: brl(data.payablesTotal), vencidas: data.overduePayables.length, total_vencido: total(data.overduePayables), vence_em_7_dias: brl(data.nextSeven.outgoing) } }),
        ...(!source.denied.has("receivable") && { a_receber: { total_em_aberto: brl(data.receivablesTotal), vencidas: data.overdueReceivables.length, total_vencido: total(data.overdueReceivables), vence_em_7_dias: brl(data.nextSeven.incoming) } }),
        pontos_de_atencao: data.radar.map((item) => `${item.title}: ${item.description}`),
      };
    });
    add("consultar_contas", "Consultando as contas", "Lista contas a pagar ou a receber com filtros e devolve a quantidade e o total exato de todas as encontradas.", listInput, (input, snapshot) => {
      const wanted = input.tipo === "a_pagar" ? "payable" : input.tipo === "a_receber" ? "receivable" : undefined;
      if (wanted && source.denied.has(wanted)) return { ...context(snapshot), erro: `Sem permissão para consultar contas ${DIRECTION[wanted]}.` };
      const name = input.contraparte ? fold(input.contraparte.trim()) : "";
      const found = visible(snapshot).filter((entry) => {
        const late = entry.status !== "paid" && entry.dueDate < source.today;
        return (!wanted || entry.direction === wanted)
          && (input.situacao === "todas" || (input.situacao === "pagas" ? entry.status === "paid" : input.situacao === "vencidas" ? late : entry.status !== "paid"))
          && (!name || fold(entry.counterparty).includes(name))
          && (!input.vencimento_de || entry.dueDate >= input.vencimento_de) && (!input.vencimento_ate || entry.dueDate <= input.vencimento_ate);
      }).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
      const sumOf = (direction: "payable" | "receivable") => {
        const items = found.filter((entry) => entry.direction === direction);
        return { quantidade: items.length, valor_original: brl(Math.round(items.reduce((sum, entry) => sum + entry.amount, 0) * 100) / 100), valor_pendente: total(items) };
      };
      return {
        ...context(snapshot),
        encontradas: found.length,
        totais: { ...(wanted !== "receivable" && { a_pagar: sumOf("payable") }), ...(wanted !== "payable" && { a_receber: sumOf("receivable") }) },
        mostrando: Math.min(found.length, LIST_LIMIT),
        contas: found.slice(0, LIST_LIMIT).map((entry) => ({
          tipo: DIRECTION[entry.direction], contraparte: entry.counterparty, descricao: entry.description, valor: brl(entry.amount), valor_pendente: brl(pending(entry)),
          vencimento: entry.dueDate, situacao: entry.status === "paid" ? "paga" : !entry.dueDate ? "sem vencimento informado" : entry.dueDate < source.today ? `vencida há ${daysLate(entry.dueDate, source.today)} dia(s)` : "em aberto",
        })),
      };
    });
  }
  if (!["cash_flow", "payable", "receivable"].some((area) => source.denied.has(area as FinanceArea))) {
    add("projetar_caixa", "Projetando o caixa", "Entradas e saídas com vencimento nos próximos dias. Não inclui contas já vencidas nem o saldo bancário.", projectionInput, (input, snapshot) => {
      const horizon = overview(snapshot).projections.find((item) => item.days === Number(input.dias))!;
      return { ...context(snapshot), periodo_em_dias: horizon.days, entradas_previstas: brl(horizon.incoming), saidas_previstas: brl(horizon.outgoing), resultado_liquido: brl(horizon.incoming - horizon.outgoing), premissa: "Considera só lançamentos cadastrados com vencimento no período; não inclui vencidos nem saldo em conta." };
    });
  }
  if (!source.denied.has("balance")) {
    add("consultar_saldos", "Consultando os saldos", "Saldo das contas bancárias sincronizadas, com a data de cada saldo.", noInput, (_input, snapshot) => ({
      fonte: source.label,
      ...(snapshot.balances.length
        ? { total: brl(Math.round(snapshot.balances.reduce((sum, item) => sum + item.balance, 0) * 100) / 100), contas: snapshot.balances.map((item) => ({ conta: item.accountName, saldo: brl(item.balance), atualizado_em: item.balanceAt })) }
        : { aviso: "Nenhum saldo bancário sincronizado. O saldo é desconhecido, não zero." }),
    }));
  }
  return tools;
}
