/** O que as ferramentas usam para entregar algo na conversa: arquivos, tabelas e leitura do que foi digitado. */
import type { ArtifactFile, NewArtifact } from "../artifacts/store";
import type { MessagePartInput } from "@/features/interactive-ui/contracts";
import type { SkillRequirement } from "@/features/skills/registry";
import { buildPdf, type PdfBlock } from "@/features/artifacts/pdf";
import { buildXlsx, type Sheet } from "@/features/artifacts/xlsx";
import { moneyFailureMessage, parseMoney } from "@/lib/money";
import { ToolInputError } from "../engine/contracts";

export interface Workbench {
  today: string;
  company?: string;
  employee: { id: string; name: string };
  save(file: NewArtifact): Promise<ArtifactFile>;
  /** Requisito que falta agora, com o aviso pronto para a conversa. */
  missing(requirement: SkillRequirement): Promise<MessagePartInput | undefined>;
}

export const brl = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }).replace(/\u00a0/g, " ");
export const cents = (value: number) => Math.round(value * 100) / 100;
export const dateBR = (iso: string) => /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split("-").reverse().join("/") : iso;
export const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
/** Dias de `from` até `to` (negativo quando `to` já passou). */
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);

const footer = (bench: Workbench) => `${bench.company ? `${bench.company} · ` : ""}Gerado por ${bench.employee.name} na Afterme em ${dateBR(bench.today)}`;

export async function savePdf(bench: Workbench, input: { title: string; subtitle?: string; blocks: PdfBlock[] }) {
  return bench.save({ name: `${input.title} ${bench.today}`, kind: "pdf", bytes: await buildPdf({ ...input, footer: footer(bench) }) });
}
export async function saveSheet(bench: Workbench, title: string, sheets: Sheet[]) {
  return bench.save({ name: `${title} ${bench.today}`, kind: "spreadsheet", bytes: buildXlsx(sheets), sheets });
}

export const filesPart = (files: ArtifactFile[]): MessagePartInput => ({ id: `files:${files[0].fileId}`, state: "ready", block: { kind: "artifact", files } });

const TABLE_ROWS = 25;
/** Tabela da conversa a partir da mesma planilha que vai para o Excel. A conversa mostra o começo; o arquivo, tudo. */
export function tablePart(title: string, sheet: Sheet, source: string, footerText?: string): MessagePartInput {
  const cut = sheet.rows.length > TABLE_ROWS;
  return {
    id: `table:${crypto.randomUUID()}`, state: "ready",
    block: {
      kind: "table", title,
      columns: sheet.columns.map((column, index) => ({ key: `c${index}`, label: column.label, type: column.type ?? "text" })),
      rows: sheet.rows.slice(0, TABLE_ROWS).map((row, index) => ({
        id: String(index),
        cells: Object.fromEntries(row.map((value, c) => [`c${c}`, typeof value === "string" ? (sheet.columns[c].type === "date" ? dateBR(value) : value).slice(0, 300) : value])),
      })),
      footer: [cut ? `Mostrando ${TABLE_ROWS} de ${sheet.rows.length}; a planilha tem todas.` : "", footerText ?? ""].filter(Boolean).join(" ").slice(0, 300) || undefined,
      source: { kind: "local", label: source },
    },
  };
}

/* ------------------------------------------------------------------ leitura do que o gestor digitou */

const MAX_LINES = 200;

/** Uma linha por item, campos separados por ";" (ou colados de uma planilha, por tabulação). */
export function readLines(text: string, what: string): { line: number; fields: string[] }[] {
  const lines = text.split(/\r?\n/).map((raw, index) => ({ line: index + 1, fields: raw.split(/[;\t]/).map((field) => field.trim()) })).filter((item) => item.fields.some(Boolean));
  if (!lines.length) throw new ToolInputError(`Informe pelo menos uma linha em ${what}.`);
  if (lines.length > MAX_LINES) throw new ToolInputError(`São ${lines.length} linhas em ${what}; o limite por vez é ${MAX_LINES}.`);
  return lines;
}

/** Nunca adivinha: valor vazio é null, valor ilegível ou ambíguo para tudo e diz a linha. */
export function readMoney(raw: string | undefined, line: number, label: string): number | null {
  if (!raw) return null;
  const parsed = parseMoney(raw);
  if (!parsed.ok) throw new ToolInputError(`Linha ${line}: ${label} "${raw.slice(0, 40)}" tem ${moneyFailureMessage[parsed.reason]}. Escreva como 1.250,00.`);
  if (parsed.value < 0) throw new ToolInputError(`Linha ${line}: ${label} não pode ser negativo.`);
  return cents(parsed.value);
}

/** DD/MM/AAAA ou AAAA-MM-DD, conferindo se a data existe. */
export function readDate(raw: string | undefined, line: number, label: string): string | null {
  if (!raw) return null;
  const br = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  const iso = br ? `${br[3]}-${br[2].padStart(2, "0")}-${br[1].padStart(2, "0")}` : raw;
  const time = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? Date.parse(`${iso}T12:00:00Z`) : NaN;
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== iso) throw new ToolInputError(`Linha ${line}: ${label} "${raw.slice(0, 40)}" não é uma data válida. Escreva como 20/01/2027.`);
  return iso;
}
