import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, CircleAlert, CircleDashed, FileText, Loader, Paperclip, ShieldCheck } from "lucide-react";
// Importa os módulos diretamente (e não o índice), para não puxar fontes/ThemeRoot em testes e no servidor.
import { Badge, StatusBadge, statusBadgeProps } from "@/design-system/components/badge";
import { Button } from "@/design-system/components/button";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/design-system/components/table";
import { CAPABILITY_STAGE_LABEL, type MessageBlock, type MessageBlockKind, type StepState } from "@/features/conversation/blocks";

/**
 * Ações que a conversa oferece para blocos interativos. Ausentes ⇒ o bloco é só leitura.
 * No produto, estas funções chamarão as rotas existentes (ex.: PATCH /api/approvals/:id),
 * nunca um caminho paralelo.
 */
export interface MessageBlockActions {
  onApprovalDecision?: (approvalId: string, decision: "aprovada" | "recusada" | "ajuste solicitado") => void;
}

type Renderer<K extends MessageBlockKind> = (block: Extract<MessageBlock, { kind: K }>, actions: MessageBlockActions) => ReactNode;

const brl = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const RISK_TONE = { baixo: "neutral", médio: "warning", alto: "danger" } as const;
const STEP_ICON: Record<StepState, ReactNode> = {
  done: <Check size={13} aria-hidden="true" />,
  current: <Loader size={13} aria-hidden="true" />,
  pending: <CircleDashed size={13} aria-hidden="true" />,
  failed: <CircleAlert size={13} aria-hidden="true" />,
};
const STEP_LABEL: Record<StepState, string> = { done: "concluído", current: "em andamento", pending: "pendente", failed: "falhou" };

/** Registro de renderizadores: um tipo novo de bloco não compila até ganhar o seu. */
const RENDERERS: { [K in MessageBlockKind]: Renderer<K> } = {
  text: (block) => <p className="am-block-text">{block.text}</p>,

  attachment: (block) => (
    <ul className="am-block-files" aria-label="Anexos">
      {block.files.map((file) => <li key={file.name}><Paperclip size={13} aria-hidden="true" /><span>{file.name}</span>{file.size && <small>{file.size}</small>}</li>)}
    </ul>
  ),

  table: (block) => (
    <section className="am-block am-block--table">
      {/* Rolagem horizontal em telas estreitas: a região precisa ser alcançável pelo teclado. */}
      <div className="am-block__scroll" tabIndex={0} role="region" aria-label={block.title}>
        <Table caption={block.title} compact hover={false}>
          <TableHead><TableRow>{block.columns.map((column) => <TableHeaderCell key={column.key} numeric={column.numeric}>{column.label}</TableHeaderCell>)}</TableRow></TableHead>
          <TableBody>{block.rows.map((row, index) => <TableRow key={index}>{block.columns.map((column) => <TableCell key={column.key} numeric={column.numeric}>{row[column.key]}</TableCell>)}</TableRow>)}</TableBody>
        </Table>
      </div>
      {block.footer && <p className="am-block__footer">{block.footer}</p>}
    </section>
  ),

  task: (block) => (
    <section className="am-block" aria-label={`Tarefa: ${block.title}`}>
      <header className="am-block__head"><strong>{block.title}</strong><StatusBadge status={block.status} /></header>
      {block.steps.length > 0 && (
        <ol className="am-block-steps">
          {block.steps.map((step) => <li key={step.label} data-state={step.state}>{STEP_ICON[step.state]}<span>{step.label}</span><span className="am-sr-only">, {STEP_LABEL[step.state]}</span></li>)}
        </ol>
      )}
      {block.detail && <p className="am-block__body">{block.detail}</p>}
    </section>
  ),

  approval: (block, actions) => {
    const pending = block.status === "pendente";
    const decide = actions.onApprovalDecision;
    return (
      <section className="am-block am-block--approval" aria-label={`Aprovação: ${block.title}`} data-status={block.status}>
        <header className="am-block__head">
          <strong>{block.title}</strong>
          {pending ? <Badge tone={RISK_TONE[block.risk]}>Risco {block.risk}</Badge> : <Badge tone={statusBadgeProps(block.status).tone}>{statusBadgeProps(block.status).label}</Badge>}
        </header>
        <p className="am-block__body">{block.description}</p>
        <dl className="am-block__facts">
          <div><dt>Impacto</dt><dd>{block.impact}</dd></div>
          {block.amount !== undefined && <div><dt>Valor</dt><dd>{brl(block.amount)}</dd></div>}
        </dl>
        {pending && block.reviewHref && (
          <div className="am-block__actions">
            <Link href={block.reviewHref} className="am-block__review">Revisar e decidir <ArrowUpRight size={13} aria-hidden="true" /></Link>
          </div>
        )}
        {pending && !block.reviewHref && (
          <div className="am-block__actions">
            <Button size="sm" onClick={() => decide?.(block.approvalId, "aprovada")} disabled={!decide}>Aprovar</Button>
            <Button size="sm" variant="secondary" onClick={() => decide?.(block.approvalId, "ajuste solicitado")} disabled={!decide}>Pedir ajuste</Button>
            <Button size="sm" variant="ghost" onClick={() => decide?.(block.approvalId, "recusada")} disabled={!decide}>Recusar</Button>
          </div>
        )}
      </section>
    );
  },

  evidence: (block) => (
    <ul className="am-block-evidence" aria-label="Evidências">
      {block.items.map((item) => (
        <li key={item.label}>
          <ShieldCheck size={13} aria-hidden="true" />
          <span><strong>{item.label}</strong> · {item.detail}</span>
          {item.href && <Link href={item.href} aria-label={`Abrir ${item.label}`}><ArrowUpRight size={13} /></Link>}
        </li>
      ))}
    </ul>
  ),

  report: (block) => (
    <section className="am-block am-block--report">
      <FileText size={16} aria-hidden="true" />
      <div><strong>{block.title}</strong><p>{block.summary}</p></div>
      {block.href && <Link href={block.href} className="am-block__link">Abrir <ArrowUpRight size={13} /></Link>}
    </section>
  ),

  capability: (block) => (
    <section className="am-block am-block--capability" data-stage={block.stage}>
      <header className="am-block__head"><strong>{block.capability}</strong><Badge tone={block.stage === "available" ? "success" : block.stage === "validation" ? "info" : "neutral"}>{CAPABILITY_STAGE_LABEL[block.stage]}</Badge></header>
      <p className="am-block__body">{block.note}</p>
    </section>
  ),
};

function renderBlock<K extends MessageBlockKind>(block: Extract<MessageBlock, { kind: K }>, actions: MessageBlockActions) {
  return (RENDERERS[block.kind] as Renderer<K>)(block, actions);
}

export function MessageBlocks({ blocks, actions = {} }: { blocks: MessageBlock[]; actions?: MessageBlockActions }) {
  return <div className="am-blocks">{blocks.map((block, index) => <div key={index} className="am-blocks__item" data-kind={block.kind}>{renderBlock(block, actions)}</div>)}</div>;
}
