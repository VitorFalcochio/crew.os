/**
 * Entregas da Ana na conversa: análise de caixa, despesas e relatório. Determinísticas, com os mesmos
 * totais de `buildFinancialOverview` usados nas telas e nas consultas (finance-tools.ts).
 */
import { z } from "zod";
import type { PdfBlock } from "@/features/artifacts/pdf";
import type { Sheet } from "@/features/artifacts/xlsx";
import { buildFinancialOverview } from "@/features/finance/financial-operations";
import type { FinanceSnapshot } from "@/features/finance/finance-snapshot";
import type { MessagePartInput } from "@/features/interactive-ui/contracts";
import type { FinancialDocument, FinancialEntry } from "@/types/domain";
import type { EmployeeBrain } from "../brains/brain";
import { ToolDelivery, ToolInputError, type ChatTool } from "../engine/contracts";
import type { FinanceArea, FinanceSource } from "./finance-tools";
import { brl, cents, dateBR, filesPart, plural, savePdf, saveSheet, tablePart, type Workbench } from "./workbench";

type Entry = FinanceSnapshot["entries"][number];
const noInput = z.object({});
const pending = (entry: Entry) => Math.max(0, entry.amount - entry.paidAmount);
const sum = (values: number[]) => cents(values.reduce((total, value) => total + value, 0));
const NO_DATA = "Ainda não há lançamentos financeiros cadastrados. Isso é falta de dados, não saldo zero: importe as contas ou anexe documentos aqui na conversa.";
const SITUATION = { paid: "Paga", partial: "Parcial", open: "Em aberto", overdue: "Vencida" } as const;

export function financeDeliveryTools(source: FinanceSource, brain: EmployeeBrain, bench: Workbench): ChatTool[] {
  if (!["read", "draft"].includes(brain.tools.consult_accounts ?? "")) return [];
  const can = (...areas: FinanceArea[]) => areas.every((area) => !source.denied.has(area));
  const loadEntries = async () => {
    const snapshot = await source.load();
    const entries = snapshot.entries.filter((entry) => !source.denied.has(entry.direction));
    return { snapshot, entries, overview: buildFinancialOverview(entries as FinancialEntry[], snapshot.documents as FinancialDocument[], source.today) };
  };
  const metrics = (items: { label: string; value: number }[]): MessagePartInput => ({
    id: `metric:${crypto.randomUUID()}`, state: "ready",
    block: { kind: "metric", items: items.map((item) => ({ ...item, value: cents(item.value), format: "currency" as const })), source: { kind: "local", label: source.label } },
  });

  /** Despesas (contas a pagar) por categoria, da maior para a menor. */
  const byCategory = (entries: Entry[]) => {
    const groups = new Map<string, Entry[]>();
    for (const entry of entries) if (entry.direction === "payable") groups.set(entry.category || "Sem categoria", [...(groups.get(entry.category || "Sem categoria") ?? []), entry]);
    return [...groups].map(([category, items]) => ({ category, count: items.length, total: sum(items.map((item) => item.amount)), paid: sum(items.map((item) => Math.min(item.amount, item.paidAmount))), pending: sum(items.map(pending)) })).sort((a, b) => b.total - a.total);
  };
  const expenseSheet = (rows: ReturnType<typeof byCategory>): Sheet => ({
    name: "Despesas por categoria",
    columns: [{ label: "Categoria" }, { label: "Lançamentos", type: "number" }, { label: "Total", type: "currency" }, { label: "Pago", type: "currency" }, { label: "Em aberto", type: "currency" }],
    rows: rows.map((row) => [row.category, row.count, row.total, row.paid, row.pending]),
  });

  const tools: ChatTool[] = [];

  if (can("cash_flow", "payable", "receivable")) tools.push({
    name: "analisar_fluxo_de_caixa", label: "Consultando dados financeiros", schema: noInput,
    description: "Mostra na conversa o gráfico de entradas e saídas previstas para 7, 15, 30, 60 e 90 dias, com os vencidos à parte. Use quando pedirem análise ou projeção de fluxo de caixa.",
    async execute() {
      const { entries, overview } = await loadEntries();
      if (!entries.length) throw new ToolInputError(NO_DATA);
      const month = overview.projections.find((item) => item.days === 30)!;
      const net = cents(month.incoming - month.outgoing);
      const lateIn = sum(overview.overdueReceivables.map(pending));
      const lateOut = sum(overview.overduePayables.map(pending));
      const projections = overview.projections.map((item) => ({ dias: item.days, entradas: cents(item.incoming), saidas: cents(item.outgoing), resultado: cents(item.incoming - item.outgoing) }));
      return new ToolDelivery({
        output: { fonte: source.label, projecoes: projections, vencidos_a_receber: lateIn, vencidos_a_pagar: lateOut, premissa: "Só lançamentos cadastrados com vencimento no período; não inclui vencidos nem saldo em conta." },
        headline: `Nos próximos 30 dias estão previstos ${brl(month.incoming)} de entradas e ${brl(month.outgoing)} de saídas: resultado de ${brl(net)}.${lateIn || lateOut ? ` Fora dessa conta há vencidos: ${brl(lateIn)} a receber e ${brl(lateOut)} a pagar.` : ""} O saldo bancário não está incluído.`,
        detail: `${plural(entries.length, "lançamento lido", "lançamentos lidos")} · ${source.label}`,
        parts: [
          metrics([{ label: "Entradas em 30 dias", value: month.incoming }, { label: "Saídas em 30 dias", value: month.outgoing }, { label: "Resultado previsto", value: net }]),
          {
            id: `chart:${crypto.randomUUID()}`, state: "ready",
            block: {
              kind: "chart", title: "Entradas e saídas previstas, acumuladas", type: "bar", unit: "currency", series: [{ key: "entradas", label: "Entradas" }, { key: "saidas", label: "Saídas" }],
              points: projections.map((item) => ({ label: `${item.dias} dias`, values: { entradas: item.entradas, saidas: item.saidas } })), source: { kind: "local", label: source.label },
            },
          },
        ],
      });
    },
  });

  if (can("payable")) tools.push({
    name: "consultar_despesas", label: "Consultando despesas", schema: noInput,
    description: "Mostra na conversa as despesas cadastradas agrupadas por categoria, com total, pago e em aberto. Para filtrar por fornecedor ou período use consultar_contas.",
    async execute() {
      const { entries } = await loadEntries();
      const rows = byCategory(entries);
      if (!rows.length) throw new ToolInputError("Não há despesas cadastradas. Importe as contas a pagar ou anexe boletos e notas aqui na conversa.");
      const total = sum(rows.map((row) => row.total));
      const open = sum(rows.map((row) => row.pending));
      const count = rows.reduce((value, row) => value + row.count, 0);
      return new ToolDelivery({
        output: { fonte: source.label, total: brl(total), em_aberto: brl(open), categorias: rows.slice(0, 40) },
        headline: `São ${plural(count, "despesa cadastrada", "despesas cadastradas")}, somando ${brl(total)}; ${brl(open)} ainda em aberto. A maior categoria é ${rows[0].category}, com ${brl(rows[0].total)}.`,
        detail: `${plural(count, "despesa lida", "despesas lidas")} · ${source.label}`,
        parts: [tablePart("Despesas por categoria", expenseSheet(rows), source.label, `Total: ${brl(total)}`)],
      });
    },
  });

  if (can("payable") || can("receivable")) tools.push({
    name: "gerar_relatorio_financeiro", label: "Gerando o relatório financeiro", schema: noInput,
    description: "Gera e entrega na conversa o relatório financeiro em PDF e a planilha Excel com todos os lançamentos cadastrados.",
    async execute(_input, progress) {
      const step = progress?.step ?? (async <T,>(_label: string, run: () => Promise<T> | T) => run());
      const { entries, overview } = await step("Consultando dados financeiros", loadEntries);
      if (!entries.length) throw new ToolInputError(`${NO_DATA} Por isso o relatório não foi gerado.`);
      const showCash = can("cash_flow", "payable", "receivable");
      const expenses = byCategory(entries);
      const open = [
        ...(can("payable") ? [["A pagar", overview.payablesTotal, overview.overduePayables]] as const : []),
        ...(can("receivable") ? [["A receber", overview.receivablesTotal, overview.overdueReceivables]] as const : []),
      ];
      const late = [...overview.overdueReceivables, ...overview.overduePayables].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
      const name = "Relatório financeiro";
      const blocks: PdfBlock[] = [
        { type: "heading", text: "Resumo" },
        { type: "table", columns: [{ label: "Situação" }, { label: "Em aberto", numeric: true }, { label: "Vencidas", numeric: true }, { label: "Total vencido", numeric: true }], rows: open.map(([label, total, items]) => [label, brl(total), String(items.length), brl(sum(items.map(pending)))]) },
        ...(showCash ? [
          { type: "heading", text: "Projeção de caixa" },
          { type: "table", columns: [{ label: "Período" }, { label: "Entradas", numeric: true }, { label: "Saídas", numeric: true }, { label: "Resultado", numeric: true }], rows: overview.projections.map((item) => [`${item.days} dias`, brl(item.incoming), brl(item.outgoing), brl(item.incoming - item.outgoing)]) },
          { type: "text", text: "Considera só lançamentos cadastrados com vencimento no período. Não inclui vencidos nem saldo em conta." },
        ] as PdfBlock[] : []),
        ...(expenses.length ? [
          { type: "heading", text: "Despesas por categoria" },
          { type: "table", columns: [{ label: "Categoria" }, { label: "Lançamentos", numeric: true }, { label: "Total", numeric: true }, { label: "Em aberto", numeric: true }], rows: expenses.map((row) => [row.category, String(row.count), brl(row.total), brl(row.pending)]) },
        ] as PdfBlock[] : []),
        ...(late.length ? [
          { type: "heading", text: "Contas vencidas" },
          { type: "table", columns: [{ label: "Tipo" }, { label: "Contraparte" }, { label: "Vencimento" }, { label: "Valor", numeric: true }], rows: late.slice(0, 60).map((entry) => [entry.direction === "payable" ? "A pagar" : "A receber", entry.counterparty, dateBR(entry.dueDate), brl(pending(entry))]) },
          ...(late.length > 60 ? [{ type: "text", text: `Mostrando 60 de ${late.length}. A planilha tem todas.` }] as PdfBlock[] : []),
        ] as PdfBlock[] : []),
      ];
      const sheets: Sheet[] = [
        {
          name: "Lançamentos",
          columns: [{ label: "Tipo" }, { label: "Contraparte" }, { label: "Descrição" }, { label: "Categoria" }, { label: "Vencimento", type: "date" }, { label: "Situação" }, { label: "Valor", type: "currency" }, { label: "Pago", type: "currency" }, { label: "Em aberto", type: "currency" }],
          rows: [...entries].sort((a, b) => a.dueDate.localeCompare(b.dueDate)).map((entry) => [entry.direction === "payable" ? "A pagar" : "A receber", entry.counterparty, entry.description, entry.category, entry.dueDate || null, entry.status !== "paid" && entry.dueDate && entry.dueDate < source.today ? "Vencida" : SITUATION[entry.status], cents(entry.amount), cents(entry.paidAmount), entry.status === "paid" ? 0 : cents(pending(entry))]),
        },
        ...(showCash ? [{ name: "Projeção de caixa", columns: [{ label: "Dias", type: "number" }, { label: "Entradas", type: "currency" }, { label: "Saídas", type: "currency" }, { label: "Resultado", type: "currency" }], rows: overview.projections.map((item) => [item.days, cents(item.incoming), cents(item.outgoing), cents(item.incoming - item.outgoing)]) }] as Sheet[] : []),
        ...(expenses.length ? [expenseSheet(expenses)] : []),
      ];
      const pdf = await step("Gerando o PDF", () => savePdf(bench, { title: name, subtitle: `Posição em ${dateBR(source.today)} · ${plural(entries.length, "lançamento", "lançamentos")} · Fonte: ${source.label}`, blocks }));
      const xlsx = await step("Gerando a planilha Excel", () => saveSheet(bench, name, sheets));
      return new ToolDelivery({
        output: { arquivos_entregues: [pdf.name, xlsx.name], lancamentos: entries.length, resumo: open.map(([label, total, items]) => ({ tipo: label, em_aberto: brl(total), vencidas: items.length })) },
        headline: `O relatório financeiro está pronto, com ${plural(entries.length, "lançamento", "lançamentos")}. ${open.map(([label, total, items]) => `${label}: ${brl(total)} em aberto, ${plural(items.length, "vencida", "vencidas")}`).join(". ")}.`,
        detail: `2 arquivos · ${source.label}`,
        parts: [filesPart([pdf, xlsx])],
      });
    },
  });

  return tools;
}
