"use client";

/**
 * Revisão de e-mail externo (cobrança da Ana, cotação do Carlos, resposta da Sofia, follow-up do Lucas).
 * Veio da antiga página de Aprovações, removida na limpeza de 2026-12-17: o mesmo fluxo, as mesmas
 * rotas e as mesmas funções do DemoProvider, agora dentro da Central de pendências.
 * O rascunho é sempre lido do servidor; nada é enviado sem "Aprovar e enviar".
 */
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Check, LoaderCircle, RefreshCw, Save, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/design-system/components/button";
import { Field, Input, Textarea } from "@/design-system/components/field";
import { StatusBadge } from "@/design-system/components/badge";
import { useDemo } from "@/features/demo/demo-provider";
import { currency } from "@/lib/utils";
import type { AgentOutboundEmailAction, Approval, CollectionEmailAction, SupplierQuoteRequestEmailAction } from "@/types/domain";

type ExternalEmailAction = CollectionEmailAction | SupplierQuoteRequestEmailAction | AgentOutboundEmailAction;
type ExternalKind = NonNullable<Approval["externalActionKind"]>;
type Draft = { subject: string; body: string };

const BASE: Record<ExternalKind, string> = {
  collection: "/api/ana/collections",
  supplier_quote_request: "/api/carlos/quote-requests",
  support_reply: "/api/sofia/replies",
  sales_followup: "/api/lucas/follow-ups",
};

const dateTime = (value?: string) => value ? new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(value)) : "agora";
const date = (value: string) => new Intl.DateTimeFormat("pt-BR").format(new Date(`${value}T12:00:00`));

export function ExternalEmailReview({ approval }: { approval: Approval }) {
  const demo = useDemo();
  const kind: ExternalKind = approval.externalActionKind ?? "collection";
  const actionId = approval.externalActionId!;
  const [action, setAction] = useState<ExternalEmailAction>();
  const [draft, setDraft] = useState<Draft>();
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState(false);
  const { reconcileCollectionAction, reconcileSupplierQuoteRequest, reconcileAgentOutbound } = demo;

  const load = useCallback(async (resetDraft: boolean) => {
    const response = await fetch(`${BASE[kind]}/${actionId}`, { cache: "no-store" }).catch(() => undefined);
    const payload = response?.ok ? await response.json().catch(() => undefined) as { data?: ExternalEmailAction } | undefined : undefined;
    if (!payload?.data) { setLoadError(true); return; }
    const data = payload.data;
    setLoadError(false);
    setAction(data);
    if (resetDraft) setDraft({ subject: data.subject, body: data.body });
    if (kind === "supplier_quote_request") reconcileSupplierQuoteRequest(data as SupplierQuoteRequestEmailAction);
    else if (kind === "support_reply" || kind === "sales_followup") reconcileAgentOutbound(data as AgentOutboundEmailAction);
    else reconcileCollectionAction(data as CollectionEmailAction);
  }, [actionId, kind, reconcileAgentOutbound, reconcileCollectionAction, reconcileSupplierQuoteRequest]);

  useEffect(() => {
    const timeout = window.setTimeout(() => void load(true), 0);
    return () => window.clearTimeout(timeout);
  }, [load]);

  async function run(operation: () => Promise<void>) {
    setBusy(true);
    try { await operation(); }
    catch (error) { toast.error("Não foi possível concluir a ação", { description: error instanceof Error ? error.message : "Tente novamente" }); }
    finally { await load(false); setBusy(false); }
  }

  const saveDraft = (value: Draft) => kind === "supplier_quote_request" ? demo.saveSupplierQuoteRequestDraft(actionId, value)
    : kind === "support_reply" || kind === "sales_followup" ? demo.saveAgentOutboundDraft(actionId, kind, value)
      : demo.saveCollectionDraft(actionId, value);
  const approve = () => kind === "supplier_quote_request" ? demo.approveSupplierQuoteRequest(actionId)
    : kind === "support_reply" || kind === "sales_followup" ? demo.approveAgentOutbound(actionId, kind)
      : demo.approveCollection(actionId);
  const reject = () => kind === "supplier_quote_request" ? demo.rejectSupplierQuoteRequest(actionId)
    : kind === "support_reply" || kind === "sales_followup" ? demo.rejectAgentOutbound(actionId, kind)
      : demo.rejectCollection(actionId);
  const retry = () => kind === "supplier_quote_request" ? demo.retrySupplierQuoteRequest(actionId)
    : kind === "support_reply" || kind === "sales_followup" ? demo.retryAgentOutbound(actionId, kind)
      : demo.retryCollection(actionId);

  if (loadError && !action) {
    return (
      <div className="am-email-review" role="alert">
        <p className="am-email-review__error"><AlertTriangle size={14} aria-hidden="true" />Não foi possível carregar o rascunho deste e-mail.</p>
        <div className="am-email-review__actions"><Button size="sm" variant="secondary" onClick={() => void load(true)}><RefreshCw size={13} aria-hidden="true" />Tentar de novo</Button></div>
      </div>
    );
  }
  if (!action || !draft) {
    return <div className="am-email-review" role="status" aria-busy="true"><p className="am-email-review__hint"><LoaderCircle className="am-email-review__spin" size={14} aria-hidden="true" />Carregando o rascunho…</p></div>;
  }

  const editable = action.status === "awaiting_approval" && !busy;
  return (
    <div className="am-email-review">
      <Field label="Destinatário"><Input value={action.to} readOnly /></Field>
      <Field label="Assunto"><Input value={draft.subject} disabled={!editable} onChange={(event) => setDraft({ ...draft, subject: event.target.value })} /></Field>
      <Field label="Mensagem"><Textarea rows={8} value={draft.body} disabled={!editable} onChange={(event) => setDraft({ ...draft, body: event.target.value })} /></Field>
      <ul className="am-email-review__context">
        {"accounts" in action
          ? action.accounts.map((item) => <li key={item.id}>{item.document} · {currency(item.amount)} · vence {date(item.dueDate)}</li>)
          : "supplierName" in action
            ? <><li>Fornecedor: {action.supplierName}</li><li>Solicitação de cotação sem compromisso de compra</li></>
            : <><li>{action.kind === "support_reply" ? "Atendimento" : "Oportunidade"}: {action.recipientName}</li><li>{action.kind === "support_reply" ? "Resposta ao cliente com aprovação humana" : "Follow-up sem desconto ou promessa vinculante"}</li></>}
      </ul>
      {action.error && <p className="am-email-review__error"><AlertTriangle size={14} aria-hidden="true" />{action.error}</p>}
      {action.externalMessageId && <p className="am-email-review__hint">Gmail confirmou o envio em {dateTime(action.sentAt)}. ID {action.externalMessageId}{action.externalThreadId ? ` · thread ${action.externalThreadId}` : ""}.</p>}
      <div className="am-email-review__actions" aria-live="polite">
        {action.status === "awaiting_approval" ? (
          <>
            <Button size="sm" disabled={busy} onClick={() => void run(async () => { await saveDraft(draft); await approve(); })}>{busy ? <LoaderCircle className="am-email-review__spin" size={13} aria-hidden="true" /> : <Check size={13} aria-hidden="true" />}Aprovar e enviar</Button>
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => void run(() => saveDraft(draft))}><Save size={13} aria-hidden="true" />Salvar ajustes</Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(reject)}><X size={13} aria-hidden="true" />Recusar</Button>
          </>
        ) : action.status === "failed" ? (
          <Button size="sm" disabled={busy} onClick={() => void run(retry)}>{busy ? <LoaderCircle className="am-email-review__spin" size={13} aria-hidden="true" /> : <RefreshCw size={13} aria-hidden="true" />}Tentar enviar de novo</Button>
        ) : action.status === "sending" ? (
          <p className="am-email-review__hint" role="status"><LoaderCircle className="am-email-review__spin" size={14} aria-hidden="true" />Enviando pelo Gmail</p>
        ) : (
          <p className="am-email-review__hint">{action.status === "sent" ? "Envio confirmado" : "Decisão registrada"} <StatusBadge status={action.status === "sent" ? "aprovada" : "recusada"} /></p>
        )}
      </div>
    </div>
  );
}
