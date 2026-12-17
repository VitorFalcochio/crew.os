"use client";

/**
 * AIUI — renderização das partes de uma mensagem (docs/architecture/INTERACTIVE_UI.md).
 * Em uso no chat desde a I1 (trabalho em andamento) e no protótipo `/design-system/interactive-ui`.
 *
 * Um único registro para os 17 tipos. Os tipos v1 que não mudaram usam o renderizador que já está
 * em produção (`MessageBlocks`), para não haver dois visuais do mesmo bloco. Só React com dados
 * validados: nenhum HTML vindo do modelo é interpretado; só texto em elementos React.
 */
import { useId, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowUpRight, Check, FileSpreadsheet, FileText, Mail, PlugZap, RotateCw, Star } from "lucide-react";
import { Badge, type BadgeTone } from "@/design-system/components/badge";
import { Button, buttonClassName } from "@/design-system/components/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/design-system/components/field";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow, type SortDirection } from "@/design-system/components/table";
import { MessageBlocks, type MessageBlockActions } from "@/components/conversation/message-blocks";
import type { MessageBlock } from "@/features/conversation/blocks";
import type { ActionRef, Block, BlockKind, BlockOf, BlockSource, MessagePart } from "@/features/interactive-ui/contracts";
import type { ActionInput } from "@/features/interactive-ui/actions";

/** Ações disponíveis. Ausentes ⇒ blocos só leitura (botões desabilitados, com o motivo). */
export interface PartActions extends MessageBlockActions {
  run?: (ref: ActionRef, input: ActionInput, context?: { rowIds?: string[]; optionId?: string; values?: Record<string, unknown> }) => void;
  onRetry?: (partId: string) => void;
  /** Texto exibido quando uma ação não está disponível (ex.: protótipo, perfil sem permissão). */
  disabledReason?: string;
}

type Renderer<K extends BlockKind> = (block: BlockOf<K>, actions: PartActions) => ReactNode;

const brl = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export function formatValue(value: number | string | null | undefined, format?: string) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "string") return value;
  switch (format) {
    case "currency": return brl(value);
    case "percent": return `${value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
    case "days": return `${value.toLocaleString("pt-BR")} ${Math.abs(value) === 1 ? "dia" : "dias"}`;
    default: return value.toLocaleString("pt-BR");
  }
}
const dateTime = (iso: string) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

const SOURCE_BADGE: Partial<Record<BlockSource["kind"], { tone: BadgeTone; label: string }>> = {
  demo: { tone: "warning", label: "Demonstração" },
  illustrative: { tone: "neutral", label: "Ilustrativo" },
  local: { tone: "neutral", label: "Local" },
};

/** Origem do dado, sempre visível em blocos com números. */
function SourceNote({ source }: { source: BlockSource }) {
  const badge = SOURCE_BADGE[source.kind];
  return (
    <p className="aiui-source">
      {badge && <Badge tone={badge.tone}>{badge.label}</Badge>}
      <span>Fonte: {source.label}{source.at ? ` · ${dateTime(source.at)}` : ""}</span>
    </p>
  );
}

/* ------------------------------------------------------------------ tabela interativa */

function InteractiveTable({ block, actions }: { block: BlockOf<"table">; actions: PartActions }) {
  const [sort, setSort] = useState<{ key: string; dir: SortDirection } | null>(null);
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const filterId = useId();

  const rows = useMemo(() => {
    const needle = filter.trim().toLocaleLowerCase("pt-BR");
    const visible = needle ? block.rows.filter((row) => Object.values(row.cells).some((value) => String(value ?? "").toLocaleLowerCase("pt-BR").includes(needle))) : block.rows;
    if (!sort || sort.dir === "none") return visible;
    const factor = sort.dir === "ascending" ? 1 : -1;
    return [...visible].sort((a, b) => {
      const x = a.cells[sort.key]; const y = b.cells[sort.key];
      if (typeof x === "number" && typeof y === "number") return (x - y) * factor;
      return String(x ?? "").localeCompare(String(y ?? ""), "pt-BR") * factor;
    });
  }, [block.rows, filter, sort]);

  const toggleSort = (key: string) => setSort((current) => ({ key, dir: current?.key === key && current.dir === "ascending" ? "descending" : "ascending" }));
  const toggleRow = (rowId: string) => setSelected((current) => { const next = new Set(current); if (next.has(rowId)) next.delete(rowId); else next.add(rowId); return next; });
  const allVisibleSelected = rows.length > 0 && rows.every((row) => selected.has(row.id));
  const { sortable, filterable, selectable } = block.interaction;

  return (
    <section className="am-block am-block--table aiui-table" aria-label={block.title}>
      {filterable && (
        <div className="aiui-table__tools">
          <label className="am-sr-only" htmlFor={filterId}>Filtrar {block.title}</label>
          <Input id={filterId} controlSize="sm" placeholder="Filtrar" value={filter} onChange={(event) => setFilter(event.target.value)} />
          <span className="aiui-table__count" aria-live="polite">{rows.length} de {block.rows.length}</span>
        </div>
      )}
      <div className="am-block__scroll" tabIndex={0} role="region" aria-label={`${block.title}, tabela`}>
        <Table caption={block.title} compact hover={false}>
          <TableHead>
            <TableRow>
              {selectable && (
                <TableHeaderCell className="aiui-table__check">
                  <input type="checkbox" aria-label="Selecionar todas as linhas visíveis" checked={allVisibleSelected} onChange={() => setSelected(allVisibleSelected ? new Set() : new Set(rows.map((row) => row.id)))} />
                </TableHeaderCell>
              )}
              {block.columns.map((column) => {
                const numeric = column.numeric ?? ["number", "currency"].includes(column.type);
                return <TableHeaderCell key={column.key} numeric={numeric} sort={sortable ? (sort?.key === column.key ? sort.dir : "none") : undefined} onSort={sortable ? () => toggleSort(column.key) : undefined}>{column.label}</TableHeaderCell>;
              })}
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id} data-selected={selected.has(row.id) || undefined}>
                {selectable && <TableCell className="aiui-table__check"><input type="checkbox" aria-label={`Selecionar ${String(row.cells[block.columns[0].key] ?? row.id)}`} checked={selected.has(row.id)} onChange={() => toggleRow(row.id)} /></TableCell>}
                {block.columns.map((column) => <TableCell key={column.key} numeric={column.numeric ?? ["number", "currency"].includes(column.type)}>{formatValue(row.cells[column.key], column.type)}</TableCell>)}
              </TableRow>
            ))}
            {rows.length === 0 && <TableRow><TableCell colSpan={block.columns.length + (selectable ? 1 : 0)} muted>Nenhuma linha corresponde ao filtro.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </div>
      {(block.footer || (selectable && block.selectionAction)) && (
        <div className="aiui-table__foot">
          {block.footer && <p className="am-block__footer">{block.footer}</p>}
          {selectable && block.selectionAction && (
            <span className="aiui-action">
              <Button size="sm" disabled={!actions.run || selected.size === 0} onClick={() => actions.run?.(block.selectionAction!, { type: "approval.request", reason: "seleção" }, { rowIds: [...selected] })}>
                Pedir aprovação para {selected.size} {selected.size === 1 ? "item" : "itens"}
              </Button>
              {!actions.run && actions.disabledReason && <small>{actions.disabledReason}</small>}
            </span>
          )}
        </div>
      )}
      <SourceNote source={block.source} />
    </section>
  );
}

/* ------------------------------------------------------------------ gráfico */

const SERIES_VAR = ["var(--aiui-series-1)", "var(--aiui-series-2)", "var(--aiui-series-3)", "var(--aiui-series-4)"];

function ChartView({ block }: { block: BlockOf<"chart"> }) {
  const [asTable, setAsTable] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const width = 640; const height = 220; const pad = { top: 16, right: block.reference ? 96 : 12, bottom: 28, left: 56 };
  const values = block.points.flatMap((point) => Object.values(point.values).filter((value): value is number => value !== null));
  if (block.reference) values.push(block.reference.value);
  const max = Math.max(0, ...values); const min = Math.min(0, ...values);
  const span = max - min || 1;
  const y = (value: number) => pad.top + (1 - (value - min) / span) * (height - pad.top - pad.bottom);
  const band = (width - pad.left - pad.right) / block.points.length;
  const x = (index: number) => pad.left + band * index + band / 2;
  const ticks = [min, min + span / 2, max];
  const fmt = (value: number | null) => formatValue(value, block.unit);
  // Eixo compacto ("R$ 42 mil"); tooltip, tabela e rótulos usam o valor completo.
  const axis = (value: number) => block.unit === "currency"
    ? value.toLocaleString("pt-BR", { style: "currency", currency: "BRL", notation: "compact", maximumFractionDigits: 1 })
    : block.unit === "percent" ? `${value.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}%` : value.toLocaleString("pt-BR", { notation: "compact", maximumFractionDigits: 1 });
  const barWidth = Math.min(24, (band - 8) / block.series.length);

  return (
    <section className="am-block aiui-chart" aria-label={block.title}>
      <header className="am-block__head">
        <strong>{block.title}</strong>
        <Button size="sm" variant="ghost" aria-pressed={asTable} onClick={() => setAsTable((value) => !value)}>{asTable ? "Ver gráfico" : "Ver como tabela"}</Button>
      </header>
      {block.series.length > 1 && (
        <ul className="aiui-legend" aria-label="Legenda">
          {block.series.map((series, index) => <li key={series.key}><i style={{ background: SERIES_VAR[index] }} aria-hidden="true" />{series.label}</li>)}
        </ul>
      )}
      {asTable ? (
        <div className="am-block__scroll" tabIndex={0} role="region" aria-label={`${block.title}, tabela`}>
          <Table caption={block.title} captionHidden compact hover={false}>
            <TableHead><TableRow><TableHeaderCell>Período</TableHeaderCell>{block.series.map((series) => <TableHeaderCell key={series.key} numeric>{series.label}</TableHeaderCell>)}</TableRow></TableHead>
            <TableBody>{block.points.map((point) => <TableRow key={point.label}><TableCell>{point.label}</TableCell>{block.series.map((series) => <TableCell key={series.key} numeric>{fmt(point.values[series.key] ?? null)}</TableCell>)}</TableRow>)}</TableBody>
          </Table>
        </div>
      ) : (
        <div className="aiui-chart__plot">
          <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${block.title}. ${block.points.map((point) => `${point.label}: ${block.series.map((series) => fmt(point.values[series.key] ?? null)).join(", ")}`).join("; ")}`} onMouseLeave={() => setHover(null)}>
            {ticks.map((tick) => (
              <g key={tick} className="aiui-chart__grid">
                <line x1={pad.left} x2={width - pad.right} y1={y(tick)} y2={y(tick)} />
                <text x={pad.left - 8} y={y(tick)} dy="0.32em" textAnchor="end">{axis(tick)}</text>
              </g>
            ))}
            {block.points.map((point, index) => <text key={point.label} className="aiui-chart__axis" x={x(index)} y={height - 8} textAnchor="middle">{point.label}</text>)}
            {block.type === "bar" && block.points.map((point, index) => block.series.map((series, s) => {
              const value = point.values[series.key];
              if (value === null || value === undefined) return null;
              const left = x(index) - (barWidth * block.series.length) / 2 + s * barWidth + 1;
              const top = Math.min(y(value), y(0)); const h = Math.max(1, Math.abs(y(value) - y(0)));
              const r = Math.min(4, h, (barWidth - 2) / 2);
              // Ponta arredondada (4px) e base reta, crescendo a partir do zero.
              const d = value >= 0
                ? `M${left},${top + h} V${top + r} Q${left},${top} ${left + r},${top} H${left + barWidth - 2 - r} Q${left + barWidth - 2},${top} ${left + barWidth - 2},${top + r} V${top + h} Z`
                : `M${left},${top} V${top + h - r} Q${left},${top + h} ${left + r},${top + h} H${left + barWidth - 2 - r} Q${left + barWidth - 2},${top + h} ${left + barWidth - 2},${top + h - r} V${top} Z`;
              return <path key={`${point.label}-${series.key}`} d={d} fill={SERIES_VAR[s]} opacity={hover === null || hover === index ? 1 : 0.45} />;
            }))}
            {block.type === "line" && block.series.map((series, s) => (
              <g key={series.key}>
                <polyline fill="none" stroke={SERIES_VAR[s]} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" points={block.points.map((point, index) => point.values[series.key] == null ? null : `${x(index)},${y(point.values[series.key] as number)}`).filter(Boolean).join(" ")} />
                {hover !== null && block.points[hover].values[series.key] != null && <circle cx={x(hover)} cy={y(block.points[hover].values[series.key] as number)} r={4} fill={SERIES_VAR[s]} stroke="var(--am-surface)" strokeWidth={2} />}
              </g>
            ))}
            {block.reference && (
              <g className="aiui-chart__ref">
                <line x1={pad.left} x2={width - pad.right} y1={y(block.reference.value)} y2={y(block.reference.value)} />
                {/* Nome e valor na margem direita, fora da área das barras. */}
                <text x={width - pad.right + 8} y={y(block.reference.value)} dy="-0.2em">{block.reference.label}</text>
                <text x={width - pad.right + 8} y={y(block.reference.value)} dy="1.1em">{fmt(block.reference.value)}</text>
              </g>
            )}
            {block.type === "line" && hover !== null && <line className="aiui-chart__cross" x1={x(hover)} x2={x(hover)} y1={pad.top} y2={height - pad.bottom} />}
            {block.points.map((point, index) => <rect key={point.label} x={pad.left + band * index} y={pad.top} width={band} height={height - pad.top - pad.bottom} fill="transparent" onMouseEnter={() => setHover(index)} />)}
          </svg>
          {hover !== null && (
            <div className="aiui-chart__tip" style={{ left: `${(x(hover) / width) * 100}%` }} aria-hidden="true">
              <strong>{block.points[hover].label}</strong>
              {block.series.map((series, s) => <span key={series.key}>{block.series.length > 1 && <i style={{ background: SERIES_VAR[s] }} />}{block.series.length > 1 ? `${series.label}: ` : ""}{fmt(block.points[hover].values[series.key] ?? null)}</span>)}
            </div>
          )}
        </div>
      )}
      <SourceNote source={block.source} />
    </section>
  );
}

/* ------------------------------------------------------------------ demais blocos */

function ChecklistView({ block }: { block: BlockOf<"checklist"> }) {
  const [done, setDone] = useState(() => new Set(block.items.filter((item) => item.done).map((item) => item.id)));
  return (
    <section className="am-block aiui-checklist" aria-label={block.title}>
      <header className="am-block__head"><strong>{block.title}</strong><span className="aiui-muted">{done.size} de {block.items.length}</span></header>
      <ul>
        {block.items.map((item) => item.checkable
          ? <li key={item.id}><Checkbox label={item.label} checked={done.has(item.id)} onChange={() => setDone((current) => { const next = new Set(current); if (next.has(item.id)) next.delete(item.id); else next.add(item.id); return next; })} /></li>
          : <li key={item.id} data-done={item.done || undefined}>{item.done ? <Check size={14} aria-hidden="true" /> : <span className="aiui-dot" aria-hidden="true" />}<span>{item.label}</span><span className="am-sr-only">{item.done ? ", feito" : ", pendente"}</span></li>)}
      </ul>
    </section>
  );
}

function ComparisonView({ block, actions }: { block: BlockOf<"comparison">; actions: PartActions }) {
  return (
    <section className="am-block am-block--table aiui-compare" aria-label={block.title}>
      <div className="am-block__scroll" tabIndex={0} role="region" aria-label={`${block.title}, comparação`}>
        <Table caption={block.title} compact hover={false}>
          <TableHead>
            <TableRow>
              <TableHeaderCell><span className="am-sr-only">Critério</span></TableHeaderCell>
              {block.options.map((option) => <TableHeaderCell key={option.id}>{option.label}{option.recommended && <Badge tone="success" icon={<Star size={11} />}>Sugerida</Badge>}</TableHeaderCell>)}
            </TableRow>
          </TableHead>
          <TableBody>
            {block.rows.map((row) => (
              <TableRow key={row.key}>
                <TableHeaderCell scope="row">{row.label}</TableHeaderCell>
                {block.options.map((option) => <TableCell key={option.id} numeric={row.type !== "text"}>{formatValue(option.facts[row.key], row.type)}</TableCell>)}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {block.chooseAction && (
        <div className="aiui-table__foot">
          <span className="aiui-action">
            {block.options.map((option) => <Button key={option.id} size="sm" variant={option.recommended ? "primary" : "secondary"} disabled={!actions.run} onClick={() => actions.run?.(block.chooseAction!, { type: "approval.request", reason: option.label }, { optionId: option.id })}>Escolher {option.label}</Button>)}
            {!actions.run && actions.disabledReason && <small>{actions.disabledReason}</small>}
          </span>
        </div>
      )}
      <SourceNote source={block.source} />
    </section>
  );
}

function FormView({ block, actions }: { block: BlockOf<"form">; actions: PartActions }) {
  const formId = useId();
  return (
    <form
      className="am-block aiui-form"
      aria-labelledby={`${formId}-title`}
      onSubmit={(event) => {
        event.preventDefault();
        const values = Object.fromEntries(new FormData(event.currentTarget).entries());
        if (block.submit.type === "task.delegate") actions.run?.(block.submit, { type: "task.delegate", title: String(values.title ?? ""), description: String(values.description ?? ""), priority: (String(values.priority ?? "media")) as "media" }, { values });
      }}
    >
      <strong id={`${formId}-title`} className="aiui-form__title">{block.title}</strong>
      {block.fields.map((field) => {
        const name = field.name; const fieldId = `${formId}-${name}`;
        if (field.type === "checkbox") return <Checkbox key={name} id={fieldId} name={name} label={field.label} defaultChecked={Boolean(field.defaultValue)} />;
        const control = field.type === "textarea"
          ? <Textarea id={fieldId} name={name} required={field.required} defaultValue={String(field.defaultValue ?? "")} rows={3} />
          : field.type === "select"
            ? <Select id={fieldId} name={name} required={field.required} defaultValue={String(field.defaultValue ?? "")}>{field.options?.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</Select>
            : <Input id={fieldId} name={name} required={field.required} type={field.type === "date" ? "date" : field.type === "text" ? "text" : "number"} inputMode={field.type === "currency" ? "decimal" : undefined} step={field.type === "currency" ? "0.01" : undefined} defaultValue={field.defaultValue === undefined ? undefined : String(field.defaultValue)} />;
        return <Field key={name} label={field.label} required={field.required}>{control}</Field>;
      })}
      <span className="aiui-action">
        <Button type="submit" size="sm" disabled={!actions.run}>{block.submitLabel}</Button>
        {!actions.run && actions.disabledReason && <small>{actions.disabledReason}</small>}
      </span>
    </form>
  );
}

const TONE_ICON: Record<string, BadgeTone> = { neutral: "neutral", success: "success", warning: "warning", danger: "danger" };
const INTEGRATION_STATUS: Record<BlockOf<"integration">["status"], { tone: BadgeTone; label: string }> = {
  connected: { tone: "success", label: "Conectado" },
  disconnected: { tone: "neutral", label: "Desconectado" },
  expired: { tone: "warning", label: "Conexão expirada" },
  error: { tone: "danger", label: "Erro na conexão" },
  requires_reauth: { tone: "warning", label: "Precisa reconectar" },
};
const ARTIFACT_ICON = { spreadsheet: FileSpreadsheet, pdf: FileText, "email-draft": Mail, text: FileText };

/** Tipos v1 inalterados: o mesmo renderizador da produção. */
const legacy = (block: Block, actions: PartActions) => <MessageBlocks blocks={[block as MessageBlock]} actions={actions} />;

/** Registro único: um tipo novo não compila até ganhar o seu renderizador. */
export const PART_RENDERERS: { [K in BlockKind]: Renderer<K> } = {
  text: legacy, attachment: legacy, task: legacy, approval: legacy, evidence: legacy, report: legacy, capability: legacy,
  table: (block, actions) => <InteractiveTable block={block} actions={actions} />,
  chart: (block) => <ChartView block={block} />,
  checklist: (block) => <ChecklistView block={block} />,
  comparison: (block, actions) => <ComparisonView block={block} actions={actions} />,
  form: (block, actions) => <FormView block={block} actions={actions} />,

  metric: (block) => (
    <section className="aiui-metrics" aria-label="Indicadores">
      <dl>
        {block.items.map((item) => (
          <div key={item.label} className="aiui-metric">
            <dt>{item.label}</dt>
            <dd>{formatValue(item.value, item.format)}</dd>
            {item.delta && (
              <dd className="aiui-metric__delta" data-good={(item.delta.value >= 0) === (item.delta.goodWhen === "up") || undefined}>
                {item.delta.value >= 0 ? "+" : "−"}{formatValue(Math.abs(item.delta.value), item.format)} {item.delta.period}
              </dd>
            )}
          </div>
        ))}
      </dl>
      <SourceNote source={block.source} />
    </section>
  ),

  timeline: (block) => (
    <section className="am-block aiui-timeline" aria-label={block.title}>
      <header className="am-block__head"><strong>{block.title}</strong></header>
      <ol>
        {block.events.map((event) => (
          <li key={event.id} data-tone={TONE_ICON[event.tone]}>
            <time dateTime={event.at}>{dateTime(event.at)}</time>
            <div><span>{event.title}</span>{event.detail && <small>{event.detail}</small>}</div>
          </li>
        ))}
      </ol>
      <SourceNote source={block.source} />
    </section>
  ),

  document: (block) => (
    <section className="am-block aiui-doc" aria-label={`Documento: ${block.name}`}>
      <header className="am-block__head">
        <strong className="aiui-doc__name"><FileText size={15} aria-hidden="true" />{block.name}</strong>
        {block.href && <Link href={block.href} className="am-block__link">Abrir <ArrowUpRight size={13} aria-hidden="true" /></Link>}
      </header>
      {block.fields.length > 0 && (
        <dl className="aiui-doc__fields">
          {block.fields.map((field) => (
            <div key={field.label} data-low={field.confidence !== undefined && field.confidence < 0.8 || undefined}>
              <dt>{field.label}</dt>
              <dd>{field.value || "—"}{field.confidence !== undefined && field.confidence < 0.8 && <Badge tone="warning">Conferir</Badge>}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  ),

  artifact: (block) => (
    <ul className="aiui-files" aria-label="Arquivos produzidos">
      {block.files.map((file) => {
        const Icon = ARTIFACT_ICON[file.kind];
        return <li key={file.fileId}><Icon size={15} aria-hidden="true" /><Link href={file.href}>{file.name}</Link></li>;
      })}
    </ul>
  ),

  integration: (block) => {
    const status = INTEGRATION_STATUS[block.status];
    const attention = block.status !== "connected" && block.status !== "disconnected";
    return (
      <section className="am-block aiui-integration" data-attention={attention || undefined} aria-label={`${block.label}: ${status.label}`}>
        <header className="am-block__head"><strong><PlugZap size={15} aria-hidden="true" />{block.label}</strong><Badge tone={status.tone}>{status.label}</Badge></header>
        {block.detail && <p className="am-block__body">{block.detail}</p>}
        {attention && block.reconnectHref && <div className="am-block__actions"><Link className={buttonClassName({ size: "sm" })} href={block.reconnectHref}>Reconectar</Link></div>}
      </section>
    );
  },
};

function renderBlock<K extends BlockKind>(block: BlockOf<K>, actions: PartActions) {
  return (PART_RENDERERS[block.kind] as Renderer<K>)(block, actions);
}

/** Uma parte em qualquer estado: pronta, carregando, com erro ou indisponível. */
export function PartView({ part, actions = {} }: { part: MessagePart; actions?: PartActions }) {
  switch (part.state) {
    case "ready": return <>{renderBlock(part.block, actions)}</>;
    case "loading":
      return <div className="am-block aiui-skeleton" role="status" aria-busy="true"><span className="am-sr-only">{part.label}</span><i /><i /><i /></div>;
    case "error":
      return (
        <div className="am-block aiui-state" data-state="error" role="alert">
          <AlertTriangle size={15} aria-hidden="true" />
          <p>{part.message}</p>
          {part.retryable && <Button size="sm" variant="secondary" disabled={!actions.onRetry} onClick={() => actions.onRetry?.(part.id)}><RotateCw size={13} aria-hidden="true" />Tentar de novo</Button>}
        </div>
      );
    case "unavailable":
      return (
        <div className="am-block aiui-state" data-state="unavailable">
          <PlugZap size={15} aria-hidden="true" />
          <p>{part.reason}</p>
          {part.href && <Link className="am-block__link" href={part.href}>Resolver <ArrowUpRight size={13} aria-hidden="true" /></Link>}
        </div>
      );
  }
}

/** Mensagem com várias partes, na ordem em que o runtime as publicou. */
export function MessageParts({ parts, actions }: { parts: MessagePart[]; actions?: PartActions }) {
  return <div className="aiui-parts">{parts.map((part) => <div key={part.id} className="aiui-parts__item" data-kind={part.state === "ready" ? part.block.kind : part.kind} data-state={part.state}><PartView part={part} actions={actions} /></div>)}</div>;
}
