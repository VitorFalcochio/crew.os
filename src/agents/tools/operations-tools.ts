/**
 * Carlos, Lucas e Marta: trabalham sobre o que o gestor informou na conversa ou sobre documentos já
 * processados. Contas e datas são conferidas aqui; nada é estimado nem completado.
 */
import { z } from "zod";
import type { Sheet } from "@/features/artifacts/xlsx";
import type { FinanceSnapshot } from "@/features/finance/finance-snapshot";
import { ToolDelivery, ToolInputError, type ChatTool, type ToolProgress } from "../engine/contracts";
import { brl, cents, dateBR, daysBetween, filesPart, plural, readDate, readLines, readMoney, saveSheet, tablePart, type Workbench } from "./workbench";

const INFORMED = "Informado por você nesta conversa";
const fold = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
const names = (items: string[]) => new Intl.ListFormat("pt-BR").format(items);
const makeSheet = (progress: ToolProgress | undefined, bench: Workbench, title: string, sheet: Sheet) => {
  const run = () => saveSheet(bench, title, [sheet]);
  return progress ? progress.step("Gerando a planilha Excel", run) : run();
};

export function purchasingTools(bench: Workbench): ChatTool[] {
  const schema = z.object({
    item: z.string().describe("O que está sendo cotado"),
    propostas: z.string().describe("Uma proposta por linha, só com o que o gestor informou: Fornecedor; preço total; frete; prazo em dias; condição de pagamento. Deixe vazio o campo não informado"),
  });
  return [{
    name: "comparar_cotacoes", label: "Analisando as cotações", schema,
    description: "Compara propostas de fornecedores informadas pelo gestor pelo custo total (preço mais frete) e entrega a tabela e a planilha.",
    async execute(raw, progress) {
      const input = raw as z.infer<typeof schema>;
      const quotes = readLines(input.propostas, "propostas").map(({ line, fields }) => {
        const [supplier, priceText, freightText, leadText, payment] = fields;
        if (!supplier) throw new ToolInputError(`Linha ${line}: falta o nome do fornecedor.`);
        const price = readMoney(priceText, line, "preço");
        if (!price) throw new ToolInputError(`Linha ${line}: falta o preço de ${supplier}.`);
        const lead = leadText?.match(/^(\d{1,4})\s*(dias?)?$/i);
        if (leadText && !lead) throw new ToolInputError(`Linha ${line}: prazo "${leadText.slice(0, 40)}" precisa ser um número de dias.`);
        const freight = readMoney(freightText, line, "frete");
        return { supplier, price, freight, total: cents(price + (freight ?? 0)), days: lead ? Number(lead[1]) : null, payment: payment || null };
      });
      if (quotes.length < 2) throw new ToolInputError("Para comparar, informe pelo menos duas propostas, uma por linha.");
      quotes.sort((a, b) => a.total - b.total);
      const lowest = quotes.filter((quote) => quote.total === quotes[0].total);
      const timed = quotes.filter((quote) => quote.days !== null);
      const fastestDays = Math.min(...timed.map((quote) => quote.days!));
      const fastest = timed.filter((quote) => quote.days === fastestDays);
      const noFreight = quotes.filter((quote) => quote.freight === null);
      const gaps = [noFreight.length ? `frete de ${names(noFreight.map((quote) => quote.supplier))}` : "", timed.length < quotes.length ? `prazo de ${names(quotes.filter((quote) => quote.days === null).map((quote) => quote.supplier))}` : ""].filter(Boolean);
      const sheet: Sheet = {
        name: "Cotações",
        columns: [{ label: "Fornecedor" }, { label: "Preço", type: "currency" }, { label: "Frete", type: "currency" }, { label: "Custo total", type: "currency" }, { label: "Prazo (dias)", type: "number" }, { label: "Pagamento" }],
        rows: quotes.map((quote) => [quote.supplier, quote.price, quote.freight, quote.total, quote.days, quote.payment]),
      };
      const title = `Cotações ${input.item.trim().slice(0, 60)}`.trim();
      const file = await makeSheet(progress, bench, title, sheet);
      const headline = [
        `${lowest.length > 1 ? `Empate no menor custo total entre ${names(lowest.map((quote) => quote.supplier))}` : `O menor custo total é de ${lowest[0].supplier}`}: ${brl(lowest[0].total)}.`,
        fastest.length ? `A entrega mais rápida é de ${names(fastest.map((quote) => quote.supplier))}, em ${plural(fastestDays, "dia", "dias")}.` : "",
        gaps.length ? `Falta informar ${gaps.join(" e ")}; o total usa só o que foi informado.` : "",
        "A escolha é sua: nenhum pedido foi feito.",
      ].filter(Boolean).join(" ");
      return new ToolDelivery({
        output: { propostas: quotes, menor_custo_total: lowest.map((quote) => quote.supplier), mais_rapida: fastest.map((quote) => quote.supplier), nao_informado: gaps, arquivo_entregue: file.name },
        headline, detail: `${quotes.length} propostas comparadas por preço mais frete`,
        parts: [tablePart(title, sheet, INFORMED), filesPart([file])],
      });
    },
  }];
}

const STAGES = ["novo", "qualificado", "proposta", "negociação", "ganho", "perdido"] as const;
const STALLED_DAYS = 7;

export function salesTools(bench: Workbench): ChatTool[] {
  const schema = z.object({ oportunidades: z.string().describe(`Uma oportunidade por linha, só com o que o gestor informou: Contato; empresa; valor; etapa (${STAGES.join(", ")}); último contato em DD/MM/AAAA. Deixe vazio o campo não informado`) });
  return [{
    name: "organizar_oportunidades", label: "Analisando as oportunidades", schema,
    description: "Organiza as oportunidades informadas pelo gestor: valor em aberto, negócios sem contato recente e planilha.",
    async execute(raw, progress) {
      const deals = readLines((raw as z.infer<typeof schema>).oportunidades, "oportunidades").map(({ line, fields }) => {
        const [contact, company, valueText, stageText, lastText] = fields;
        if (!contact && !company) throw new ToolInputError(`Linha ${line}: informe o contato ou a empresa.`);
        const stage = STAGES.find((item) => fold(item) === fold(stageText ?? ""));
        if (!stage) throw new ToolInputError(`Linha ${line}: etapa "${(stageText ?? "").slice(0, 40)}" não existe. Use ${STAGES.join(", ")}.`);
        const last = readDate(lastText, line, "último contato");
        if (last && last > bench.today) throw new ToolInputError(`Linha ${line}: o último contato está no futuro (${dateBR(last)}).`);
        return { contact, company: company ?? "", value: readMoney(valueText, line, "valor"), stage, last, idle: last ? daysBetween(last, bench.today) : null };
      });
      const closed = (stage: string) => stage === "ganho" || stage === "perdido";
      // Abertas primeiro; entre elas, a mais parada no topo (sem contato registrado conta como a mais parada).
      deals.sort((a, b) => Number(closed(a.stage)) - Number(closed(b.stage)) || (b.idle ?? Infinity) - (a.idle ?? Infinity) || 0);
      const open = deals.filter((deal) => !closed(deal.stage));
      const attention = open.filter((deal) => deal.idle === null || deal.idle > STALLED_DAYS);
      const total = cents(open.reduce((sum, deal) => sum + (deal.value ?? 0), 0));
      const unpriced = open.filter((deal) => deal.value === null).length;
      const next = (deal: typeof deals[number]) => closed(deal.stage) ? "Encerrada" : deal.idle === null ? "Sem contato registrado" : deal.idle > STALLED_DAYS ? "Retomar contato" : "Em dia";
      const sheet: Sheet = {
        name: "Oportunidades",
        columns: [{ label: "Contato" }, { label: "Empresa" }, { label: "Etapa" }, { label: "Valor", type: "currency" }, { label: "Último contato", type: "date" }, { label: "Dias sem contato", type: "number" }, { label: "Situação" }],
        rows: deals.map((deal) => [deal.contact, deal.company, deal.stage, deal.value, deal.last, deal.idle, next(deal)]),
      };
      const file = await makeSheet(progress, bench, "Oportunidades", sheet);
      return new ToolDelivery({
        output: { abertas: open.length, valor_em_aberto: brl(total), sem_valor: unpriced, precisam_de_contato: attention.map((deal) => ({ contato: deal.contact, empresa: deal.company, etapa: deal.stage, dias_sem_contato: deal.idle })), criterio: `mais de ${STALLED_DAYS} dias sem contato`, arquivo_entregue: file.name },
        headline: `${plural(open.length, "oportunidade aberta", "oportunidades abertas")}, somando ${brl(total)}.${unpriced ? ` ${plural(unpriced, "está", "estão")} sem valor informado.` : ""} ${attention.length ? `${plural(attention.length, "precisa", "precisam")} de contato: ${names(attention.slice(0, 5).map((deal) => deal.contact || deal.company))}${attention.length > 5 ? " e outras na planilha" : ""}.` : "Nenhuma está parada há mais de uma semana."}`,
        detail: `${plural(deals.length, "linha lida", "linhas lidas")} · parada é mais de ${STALLED_DAYS} dias sem contato`,
        parts: [tablePart("Oportunidades", sheet, INFORMED), filesPart([file])],
      });
    },
  }];
}

const DOCUMENT_TYPE: Record<string, string> = { invoice: "Nota fiscal", boleto: "Boleto", receipt: "Recibo", payment_proof: "Comprovante", statement: "Extrato", other: "Não identificado" };

export function taxTools(bench: Workbench, load: () => Promise<FinanceSnapshot>): ChatTool[] {
  const dutySchema = z.object({ obrigacoes: z.string().describe("Uma obrigação por linha, só com o que o gestor informou: Obrigação; vencimento em DD/MM/AAAA; responsável") });
  return [
    {
      name: "organizar_documentos_fiscais", label: "Analisando documentos", schema: z.object({}),
      description: "Lista os documentos já processados pela equipe, aponta campos fiscais que faltam e duplicidades, e entrega a planilha.",
      async execute(_input, progress) {
        const { documents } = await load();
        if (!documents.length) throw new ToolInputError("Ainda não há documentos processados. Anexe notas, boletos ou comprovantes na conversa com a Ana; depois eu organizo por aqui.");
        const rows = documents.map((document) => {
          const missing = [["CNPJ/CPF", document.taxId], ["número", document.documentNumber], ["emissão", document.issueDate], ["valor", document.amount]].filter(([, value]) => value === undefined || value === "").map(([label]) => String(label));
          return { document, missing, situation: document.status === "duplicate" ? "Possível duplicidade" : missing.length || document.status !== "processed" ? "Conferir" : "Completo" };
        });
        const review = rows.filter((row) => row.situation === "Conferir").length;
        const duplicates = rows.filter((row) => row.situation === "Possível duplicidade").length;
        const sheet: Sheet = {
          name: "Documentos",
          columns: [{ label: "Arquivo" }, { label: "Tipo" }, { label: "Emitente ou destinatário" }, { label: "CNPJ/CPF" }, { label: "Número" }, { label: "Emissão", type: "date" }, { label: "Valor", type: "currency" }, { label: "Situação" }, { label: "Falta" }],
          rows: rows.map(({ document, missing, situation }) => [document.fileName, DOCUMENT_TYPE[document.type ?? "other"] ?? "Não identificado", document.counterparty ?? null, document.taxId ?? null, document.documentNumber ?? null, document.issueDate ?? null, document.amount ?? null, situation, missing.join(", ") || null]),
        };
        const file = await makeSheet(progress, bench, "Documentos fiscais", sheet);
        return new ToolDelivery({
          output: { documentos: documents.length, para_conferir: review, possiveis_duplicidades: duplicates, arquivo_entregue: file.name, lista: sheet.rows.slice(0, 40) },
          headline: `Organizei ${plural(documents.length, "documento", "documentos")}: ${review} para conferir e ${plural(duplicates, "possível duplicidade", "possíveis duplicidades")}. A leitura é automática; confira os campos antes de usar na contabilidade.`,
          detail: `${plural(documents.length, "documento lido", "documentos lidos")}; os arquivos originais não são guardados`,
          parts: [tablePart("Documentos fiscais", sheet, "Documentos processados na Afterme"), filesPart([file])],
        });
      },
    },
    {
      name: "controlar_obrigacoes", label: "Conferindo os vencimentos", schema: dutySchema,
      description: "Ordena por vencimento as obrigações informadas pelo gestor e entrega a planilha. Não conhece o calendário fiscal da empresa: nunca acrescente obrigações ou datas que o gestor não informou.",
      async execute(raw, progress) {
        const duties = readLines((raw as z.infer<typeof dutySchema>).obrigacoes, "obrigações").map(({ line, fields }) => {
          const [name, dueText, owner] = fields;
          if (!name) throw new ToolInputError(`Linha ${line}: falta o nome da obrigação.`);
          const due = readDate(dueText, line, "vencimento");
          if (!due) throw new ToolInputError(`Linha ${line}: falta o vencimento de ${name}.`);
          return { name, due, owner: owner || null, days: daysBetween(bench.today, due) };
        }).sort((a, b) => a.due.localeCompare(b.due));
        const late = duties.filter((duty) => duty.days < 0);
        const soon = duties.filter((duty) => duty.days >= 0 && duty.days <= 7);
        const situation = (days: number) => days < 0 ? `Vencida há ${plural(-days, "dia", "dias")}` : days === 0 ? "Vence hoje" : `Em ${plural(days, "dia", "dias")}`;
        const sheet: Sheet = {
          name: "Obrigações",
          columns: [{ label: "Obrigação" }, { label: "Vencimento", type: "date" }, { label: "Situação" }, { label: "Responsável" }],
          rows: duties.map((duty) => [duty.name, duty.due, situation(duty.days), duty.owner]),
        };
        const file = await makeSheet(progress, bench, "Obrigações", sheet);
        return new ToolDelivery({
          output: { obrigacoes: duties.map((duty) => ({ nome: duty.name, vencimento: duty.due, situacao: situation(duty.days), responsavel: duty.owner })), arquivo_entregue: file.name },
          headline: `${plural(duties.length, "obrigação organizada", "obrigações organizadas")}: ${plural(late.length, "vencida", "vencidas")} e ${soon.length} nos próximos 7 dias.${late[0] ?? soon[0] ? ` A primeira é ${(late[0] ?? soon[0]).name}, ${dateBR((late[0] ?? soon[0]).due)}.` : ""} A lista e as datas são as que você informou; confirme com a sua contabilidade.`,
          detail: `${plural(duties.length, "vencimento conferido", "vencimentos conferidos")} em relação a ${dateBR(bench.today)}`,
          parts: [tablePart("Obrigações por vencimento", sheet, INFORMED), filesPart([file])],
        });
      },
    },
  ];
}
