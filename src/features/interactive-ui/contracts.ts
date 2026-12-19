/**
 * Afterme Interactive UI (AIUI) — contrato v2 dos blocos de mensagem (docs/architecture/INTERACTIVE_UI.md).
 *
 * Evolui o contrato v1 de `src/features/conversation/blocks.ts` (oito tipos) em vez de criar outro
 * sistema: os oito continuam com o mesmo formato, e a v2 acrescenta tipos novos, validação em tempo de
 * execução (Zod), versão, envelope com estado (pronto, carregando, erro, indisponível) e proveniência.
 *
 * Funções puras, sem I/O. Desde a I1 o chat valida com `partSchema` os blocos de trabalho
 * (aprovações e tarefas); nada aqui está ligado ao runtime ou ao banco.
 *
 * Regras de segurança que o contrato codifica:
 * - Só dados estruturados: não existe bloco de HTML, Markdown com HTML, script, estilo ou URL externa livre.
 * - Cada tipo tem uma ORIGEM: o modelo só pode emitir blocos de apresentação; tarefas, aprovações,
 *   evidências, artefatos, integrações e linha do tempo são montados pelo servidor a partir do banco.
 * - Todo bloco com números declara de onde vieram (`source`); dado de demonstração é marcado como tal.
 */
import { z } from "zod";

export const AIUI_VERSION = 2 as const;

/* ------------------------------------------------------------------ primitivos */

const text = (max: number) => z.string().trim().min(1).max(max);
const id = z.string().trim().min(1).max(120);
/** Só caminhos internos do produto: nada de `javascript:`, domínios externos ou `//host`. */
export const internalHref = z.string().max(300).regex(/^\/(?!\/)[\w\-./?=&%#]*$/, "link interno inválido");
const isoDate = z.iso.datetime({ offset: true });

/**
 * Proveniência de um dado. `runtime` e `integration` exigem referência verificável;
 * `demo` (tenant de demonstração) e `illustrative` (protótipo) são sempre rotulados na interface.
 */
export const sourceSchema = z.object({
  kind: z.enum(["runtime", "integration", "local", "demo", "illustrative"]),
  label: text(120),
  /** id da integration_action, consulta ou registro de origem. */
  ref: z.string().max(200).optional(),
  at: isoDate.optional(),
}).refine((source) => !["runtime", "integration"].includes(source.kind) || Boolean(source.ref), { message: "dado real precisa de referência", path: ["ref"] });
export type BlockSource = z.infer<typeof sourceSchema>;

const taskStatus = z.enum(["recebida", "planejando", "executando", "aguardando ferramenta", "aguardando aprovação", "concluída", "falhou", "cancelada"]);
const stepState = z.enum(["done", "current", "pending", "failed"]);
const approvalStatus = z.enum(["pendente", "aprovada", "recusada", "ajuste solicitado"]);
const cell = z.union([z.string().max(300), z.number().finite(), z.null()]);

/* ------------------------------------------------------------------ v1: os oito tipos existentes */

const textBlock = z.object({ kind: z.literal("text"), text: text(8_000) });
const attachmentBlock = z.object({ kind: z.literal("attachment"), files: z.array(z.object({ name: text(200), size: z.string().max(20).optional() })).min(1).max(20) });
const tableV1 = z.object({
  kind: z.literal("table"),
  title: text(160),
  columns: z.array(z.object({ key: id, label: text(60), numeric: z.boolean().optional() })).min(1).max(12),
  rows: z.array(z.record(z.string(), z.string().max(300))).max(200),
  footer: z.string().max(300).optional(),
});
const taskBlock = z.object({
  kind: z.literal("task"),
  taskId: id,
  title: text(160),
  status: taskStatus,
  steps: z.array(z.object({ label: text(160), state: stepState })).max(30),
  detail: z.string().max(2_000).optional(),
});
const approvalBlock = z.object({
  kind: z.literal("approval"),
  approvalId: id,
  title: text(160),
  description: text(2_000),
  impact: z.string().max(500),
  risk: z.enum(["baixo", "médio", "alto"]),
  status: approvalStatus,
  amount: z.number().finite().optional(),
  reviewHref: internalHref.optional(),
});
const evidenceBlock = z.object({ kind: z.literal("evidence"), items: z.array(z.object({ label: text(120), detail: text(300), href: internalHref.optional() })).min(1).max(20) });
const reportBlock = z.object({ kind: z.literal("report"), title: text(160), summary: text(2_000), href: internalHref.optional() });
const capabilityBlock = z.object({ kind: z.literal("capability"), capability: text(160), stage: z.enum(["available", "validation", "planned"]), note: text(600) });

/** Contrato v1, idêntico a `MessageBlock` (checado em tests/interactive-ui.test.tsx). */
export const blockSchemaV1 = z.discriminatedUnion("kind", [textBlock, attachmentBlock, tableV1, taskBlock, approvalBlock, evidenceBlock, reportBlock, capabilityBlock]);
export type BlockV1 = z.infer<typeof blockSchemaV1>;

/* ------------------------------------------------------------------ v2: tipos novos e extensões */

/** Tabela v2: tipos de coluna, números de verdade e interação LOCAL (ordenar, filtrar, selecionar). */
const tableV2 = z.object({
  kind: z.literal("table"),
  title: text(160),
  columns: z.array(z.object({
    key: id,
    label: text(60),
    type: z.enum(["text", "number", "currency", "date", "status"]).default("text"),
    numeric: z.boolean().optional(),
  })).min(1).max(12),
  rows: z.array(z.object({ id, cells: z.record(z.string(), cell) })).max(500),
  footer: z.string().max(300).optional(),
  /** Interações locais: não alteram dados nem chamam APIs. */
  interaction: z.object({ sortable: z.boolean().default(true), filterable: z.boolean().default(false), selectable: z.boolean().default(false) }).default({ sortable: true, filterable: false, selectable: false }),
  /** Ação sobre as linhas selecionadas (ex.: "Pedir cobrança"); resolvida pelo registro de ações. */
  selectionAction: z.lazy(() => actionRefSchema).optional(),
  source: sourceSchema,
});

const metricBlock = z.object({
  kind: z.literal("metric"),
  items: z.array(z.object({
    label: text(60),
    value: z.number().finite(),
    format: z.enum(["currency", "number", "percent", "days"]),
    /** Comparação só quando o período anterior também tem fonte. */
    delta: z.object({ value: z.number().finite(), period: text(40), goodWhen: z.enum(["up", "down"]) }).optional(),
  })).min(1).max(4),
  source: sourceSchema,
});

const chartBlock = z.object({
  kind: z.literal("chart"),
  title: text(160),
  /** Formas permitidas: barras (magnitude por categoria) e linha (evolução). Nada de eixo duplo. */
  type: z.enum(["bar", "line"]),
  unit: z.enum(["currency", "number", "percent"]),
  /** Até 4 séries: identidade nunca só pela cor (legenda + rótulo direto). */
  series: z.array(z.object({ key: id, label: text(60) })).min(1).max(4),
  points: z.array(z.object({ label: text(40), values: z.record(z.string(), z.number().finite().nullable()) })).min(1).max(60),
  /** Linha de referência (meta, limite), com nome e valor. */
  reference: z.object({ label: text(60), value: z.number().finite() }).optional(),
  source: sourceSchema,
});

const timelineBlock = z.object({
  kind: z.literal("timeline"),
  title: text(160),
  /** Cada evento vem de `activities`/`audit_logs`: id e horário obrigatórios. */
  events: z.array(z.object({ id, at: isoDate, title: text(160), detail: z.string().max(400).optional(), tone: z.enum(["neutral", "success", "warning", "danger"]).default("neutral") })).min(1).max(50),
  source: sourceSchema,
});

const checklistBlock = z.object({
  kind: z.literal("checklist"),
  title: text(160),
  /** `checkable`: o usuário marca localmente (lista de conferência), sem efeito no runtime. */
  items: z.array(z.object({ id, label: text(200), done: z.boolean(), checkable: z.boolean().default(false) })).min(1).max(40),
});

const comparisonBlock = z.object({
  kind: z.literal("comparison"),
  title: text(160),
  options: z.array(z.object({ id, label: text(80), facts: z.record(z.string(), cell), recommended: z.boolean().optional() })).min(2).max(4),
  /** Ordem das linhas (chaves de `facts`) e rótulos. */
  rows: z.array(z.object({ key: id, label: text(60), type: z.enum(["text", "currency", "number", "days"]).default("text") })).min(1).max(12),
  /** Escolher uma opção sempre gera um pedido de aprovação, nunca execução direta. */
  chooseAction: z.lazy(() => actionRefSchema).optional(),
  source: sourceSchema,
});

const documentBlock = z.object({
  kind: z.literal("document"),
  /** Arquivo no Storage da organização; a pré-visualização é texto ou campos extraídos, nunca HTML do arquivo. */
  fileId: id,
  name: text(200),
  mime: z.enum(["application/pdf", "application/xml", "text/xml", "image/png", "image/jpeg", "text/csv", "application/x-ofx"]),
  fields: z.array(z.object({ label: text(60), value: z.string().max(300), confidence: z.number().min(0).max(1).optional() })).max(40),
  href: internalHref.optional(),
});

const artifactBlock = z.object({
  kind: z.literal("artifact"),
  /** Arquivos produzidos pelo servidor, na conversa ou por uma tarefa (`taskId`). */
  taskId: id.optional(),
  files: z.array(z.object({ fileId: id, name: text(200), kind: z.enum(["spreadsheet", "pdf", "image", "email-draft", "text"]), href: internalHref, size: z.number().int().nonnegative().optional() })).min(1).max(20),
});

const integrationBlock = z.object({
  kind: z.literal("integration"),
  provider: text(60),
  label: text(80),
  status: z.enum(["connected", "disconnected", "expired", "error", "requires_reauth"]),
  detail: z.string().max(300).optional(),
  /** Reconectar é sempre navegação para Configurações (OAuth), nunca token na conversa. */
  reconnectHref: internalHref.optional(),
});

const formBlock = z.object({
  kind: z.literal("form"),
  title: text(160),
  fields: z.array(z.object({
    name: z.string().regex(/^[a-z][a-zA-Z0-9_]{0,40}$/),
    label: text(80),
    type: z.enum(["text", "textarea", "number", "currency", "date", "select", "checkbox"]),
    required: z.boolean().default(false),
    options: z.array(z.object({ value: z.string().max(80), label: text(80) })).max(30).optional(),
    defaultValue: z.union([z.string().max(20_000), z.number(), z.boolean()]).optional(),
    hint: z.string().max(300).optional(),
    placeholder: z.string().max(300).optional(),
  })).min(1).max(12),
  /** O envio vira uma ação do registro (ex.: delegar tarefa); o servidor revalida tudo. */
  submit: z.lazy(() => actionRefSchema),
  submitLabel: text(40),
});

/* ------------------------------------------------------------------ ações declaradas */

/**
 * Referência a uma ação operacional. O bloco NÃO carrega URL, método nem corpo: só o tipo e os ids.
 * O registro (`actions.ts`) traduz para uma rota existente; o servidor revalida permissão,
 * organização, estado e idempotência. Um tipo fora desta lista não é aceito.
 */
export const actionRefSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("approval.resolve"), approvalId: id }),
  z.object({ type: z.literal("integration.execute"), approvalId: id }),
  z.object({ type: z.literal("task.delegate"), employeeId: id }),
  z.object({ type: z.literal("approval.request"), taskId: id, actionType: text(60) }),
  /** Habilidade do registro (features/skills): o servidor confere dono, requisitos e campos. */
  z.object({ type: z.literal("skill.run"), employeeId: id, skillId: id }),
]);
export type ActionRef = z.infer<typeof actionRefSchema>;

export const blockSchemaV2 = z.discriminatedUnion("kind", [
  textBlock, attachmentBlock, tableV2, taskBlock, approvalBlock, evidenceBlock, reportBlock, capabilityBlock,
  metricBlock, chartBlock, timelineBlock, checklistBlock, comparisonBlock, documentBlock, artifactBlock, integrationBlock, formBlock,
]);
export type Block = z.infer<typeof blockSchemaV2>;
export type BlockKind = Block["kind"];
export type BlockOf<K extends BlockKind> = Extract<Block, { kind: K }>;

export const BLOCK_KINDS = [
  "text", "attachment", "table", "task", "approval", "evidence", "report", "capability",
  "metric", "chart", "timeline", "checklist", "comparison", "document", "artifact", "integration", "form",
] as const satisfies readonly BlockKind[];

/**
 * Quem pode criar cada tipo. `model`: o modelo pode propor (apresentação). `server`: só o servidor monta,
 * a partir de linhas do banco ou de resultados de ferramentas; vindo do modelo, é descartado.
 * Blocos `model` com números (`table`, `metric`, `chart`, `comparison`) precisam de `source` real: o modelo
 * escolhe a visualização e o servidor preenche os valores a partir do resultado da ferramenta (ver o documento).
 */
export const BLOCK_ORIGIN: Record<BlockKind, "model" | "server"> = {
  text: "model", table: "model", metric: "model", chart: "model", comparison: "model", checklist: "model", form: "model", report: "model",
  attachment: "server", task: "server", approval: "server", evidence: "server", capability: "server",
  timeline: "server", document: "server", artifact: "server", integration: "server",
};

/* ------------------------------------------------------------------ envelope e mensagem */

/** Estado de cada parte da mensagem: permite mostrar o esqueleto antes do dado e falhar só um bloco. */
export const partSchema = z.discriminatedUnion("state", [
  z.object({ id, state: z.literal("ready"), block: blockSchemaV2 }),
  z.object({ id, state: z.literal("loading"), kind: z.enum(BLOCK_KINDS), label: text(120) }),
  z.object({ id, state: z.literal("error"), kind: z.enum(BLOCK_KINDS), message: text(300), retryable: z.boolean().default(false) }),
  /** Sem dados por motivo conhecido (integração desconectada, competência não disponível...). */
  z.object({ id, state: z.literal("unavailable"), kind: z.enum(BLOCK_KINDS), reason: text(300), href: internalHref.optional() }),
]);
export type MessagePart = z.infer<typeof partSchema>;
/** Formato de entrada (antes dos valores padrão): o que um produtor de blocos escreve. */
export type MessagePartInput = z.input<typeof partSchema>;

/** O que fica em `messages.metadata` (tabela existente, sem migration). */
export const messageMetadataSchema = z.object({ aiui: z.literal(AIUI_VERSION), parts: z.array(partSchema).max(24) });
export type MessageMetadata = z.infer<typeof messageMetadataSchema>;

/* ------------------------------------------------------------------ leitura tolerante */

export interface ParsedMessage {
  parts: MessagePart[];
  /** Blocos descartados por formato inválido ou origem não permitida: registrados, nunca renderizados. */
  rejected: { index: number; reason: string }[];
}

/** Converte um bloco v1 para a v2 (a tabela ganha ids de linha e fonte "local"). */
export function upgradeV1(block: BlockV1): Block {
  if (block.kind !== "table") return block;
  return {
    kind: "table",
    title: block.title,
    footer: block.footer,
    columns: block.columns.map((column) => ({ ...column, type: column.numeric ? "number" : "text" })),
    rows: block.rows.map((row, index) => ({ id: String(index), cells: row })),
    interaction: { sortable: true, filterable: false, selectable: false },
    source: { kind: "local", label: "Mensagem anterior (contrato v1)" },
  };
}

/**
 * Lê `messages.metadata` de qualquer versão. Nunca lança: o que não valida vira "rejeitado"
 * e a mensagem continua legível pelo `content` (texto) já gravado.
 */
export function readMessageMetadata(metadata: unknown): ParsedMessage {
  const v2 = messageMetadataSchema.safeParse(metadata);
  if (v2.success) return { parts: v2.data.parts, rejected: [] };

  const raw = metadata && typeof metadata === "object" ? (metadata as Record<string, unknown>) : {};
  if (raw.aiui === AIUI_VERSION && Array.isArray(raw.parts)) {
    const parts: MessagePart[] = [];
    const rejected: ParsedMessage["rejected"] = [];
    raw.parts.forEach((part, index) => {
      const parsed = partSchema.safeParse(part);
      if (parsed.success) parts.push(parsed.data);
      else rejected.push({ index, reason: parsed.error.issues[0]?.message ?? "formato inválido" });
    });
    return { parts, rejected };
  }

  // v1: `metadata.blocks` sem versão.
  const blocks = Array.isArray(raw.blocks) ? raw.blocks : [];
  const parts: MessagePart[] = [];
  const rejected: ParsedMessage["rejected"] = [];
  blocks.forEach((block, index) => {
    const parsed = blockSchemaV1.safeParse(block);
    if (parsed.success) parts.push({ id: `v1-${index}`, state: "ready", block: upgradeV1(parsed.data) });
    else rejected.push({ index, reason: parsed.error.issues[0]?.message ?? "formato inválido" });
  });
  return { parts, rejected };
}

/**
 * Filtra o que o MODELO devolveu: valida cada bloco e descarta os tipos de origem `server`
 * e os dados sem fonte real. É a única porta de entrada de blocos vindos da IA.
 */
export function acceptModelBlocks(raw: unknown, allowedSources: readonly BlockSource["kind"][] = ["runtime", "integration"]): ParsedMessage {
  const list = Array.isArray(raw) ? raw : [];
  const parts: MessagePart[] = [];
  const rejected: ParsedMessage["rejected"] = [];
  list.forEach((value, index) => {
    const kind = value && typeof value === "object" ? (value as { kind?: unknown }).kind : undefined;
    if (!BLOCK_KINDS.includes(kind as BlockKind)) return void rejected.push({ index, reason: `tipo de bloco desconhecido: "${String(kind).slice(0, 40)}"` });
    const parsed = blockSchemaV2.safeParse(value);
    if (!parsed.success) return void rejected.push({ index, reason: parsed.error.issues[0]?.message ?? "formato inválido" });
    const block = parsed.data;
    if (BLOCK_ORIGIN[block.kind] !== "model") return void rejected.push({ index, reason: `"${block.kind}" só pode ser montado pelo servidor` });
    if ("source" in block && !allowedSources.includes(block.source.kind)) return void rejected.push({ index, reason: `fonte "${block.source.kind}" não permitida aqui` });
    parts.push({ id: `m-${index}`, state: "ready", block });
  });
  return { parts, rejected };
}

/** Texto legível de uma parte, para `messages.content`, busca e leitores de tela. */
export function partToText(part: MessagePart): string {
  if (part.state === "loading") return part.label;
  if (part.state === "error") return `Não foi possível mostrar: ${part.message}`;
  if (part.state === "unavailable") return `Indisponível: ${part.reason}`;
  const block = part.block;
  switch (block.kind) {
    case "text": return block.text;
    case "attachment": return `Anexo: ${block.files.map((file) => file.name).join(", ")}`;
    case "table": return `${block.title} (${block.rows.length} ${block.rows.length === 1 ? "linha" : "linhas"})`;
    case "task": return `Tarefa: ${block.title}`;
    case "approval": return `Aprovação: ${block.title}`;
    case "evidence": return `Evidências: ${block.items.map((item) => item.label).join(", ")}`;
    case "report": return `Relatório: ${block.title}`;
    case "capability": return `${block.capability}: ${block.note}`;
    case "metric": return block.items.map((item) => `${item.label}: ${item.value}`).join("; ");
    case "chart": return `Gráfico: ${block.title}`;
    case "timeline": return `${block.title} (${block.events.length} eventos)`;
    case "checklist": return `${block.title}: ${block.items.filter((item) => item.done).length} de ${block.items.length}`;
    case "comparison": return `Comparação: ${block.options.map((option) => option.label).join(" × ")}`;
    case "document": return `Documento: ${block.name}`;
    case "artifact": return `Arquivos: ${block.files.map((file) => file.name).join(", ")}`;
    case "integration": return `${block.label}: ${block.status}`;
    case "form": return `Formulário: ${block.title}`;
  }
}
