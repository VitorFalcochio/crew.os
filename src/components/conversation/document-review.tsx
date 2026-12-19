"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useDemo } from "@/features/demo/demo-provider";
import { isChatSessionCurrent } from "@/features/conversation/chat-cache";
import { documentApprovalSchema, type DocumentReview as Review } from "@/features/documents/contracts";

export function DocumentReview({ value }: { value: Review }) {
  const { backendEnabled, chatSession, financialEntries, financialDocuments, confirmFinancialDocument } = useDemo();
  const [recorded, setRecorded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [beneficiary, setBeneficiary] = useState(value.fields.beneficiary ?? "");
  const [amount, setAmount] = useState(value.fields.amount?.toFixed(2) ?? "");
  const [dueDate, setDueDate] = useState(value.fields.dueDate ?? "");
  const [category, setCategory] = useState("Não categorizado");
  const duplicate = financialDocuments.some(item => item.id === value.documentId && item.status === "duplicate");
  const done = recorded || (!backendEnabled && financialEntries.some(entry => entry.sourceDocumentIds.includes(value.documentId)));

  useEffect(() => {
    if (!backendEnabled) return;
    let active = true;
    void fetch(`/api/documents/${value.taskId}`, { cache: "no-store" }).then(async response => {
      if (!response.ok) return;
      const data = await response.json();
      if (active && isChatSessionCurrent(chatSession)) setRecorded(Boolean(data.accountId));
    }).catch(() => undefined);
    return () => { active = false; };
  }, [backendEnabled, chatSession, value.taskId]);

  async function approve(event: FormEvent) {
    event.preventDefault();
    if (busy || done || !confirmed || !isChatSessionCurrent(chatSession)) return;
    const parsed = documentApprovalSchema.safeParse({ beneficiary, amount: Number(amount), dueDate, category });
    if (!parsed.success) { setError("Confira beneficiário, valor positivo, vencimento e categoria."); return; }
    setBusy(true); setError("");
    try {
      if (backendEnabled) {
        const response = await fetch(`/api/documents/${value.taskId}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(parsed.data) });
        if (!response.ok) { const data = await response.json(); throw new Error(typeof data.error === "string" ? data.error : "Não foi possível aprovar."); }
      } else if (!confirmFinancialDocument(value.documentId, { direction: "payable", counterparty: parsed.data.beneficiary, amount: parsed.data.amount, dueDate: parsed.data.dueDate, category: parsed.data.category })) throw new Error("Documento indisponível para lançamento. Confira a revisão e as duplicidades.");
      if (isChatSessionCurrent(chatSession)) setRecorded(true);
    } catch (error) { if (isChatSessionCurrent(chatSession)) setError(error instanceof Error ? error.message : "Falha ao aprovar."); }
    finally { setBusy(false); }
  }

  const names = { beneficiary: "Beneficiário", payer: "Pagador", amount: "Valor", dueDate: "Vencimento", digitLine: "Linha digitável", documentNumber: "Número do documento", bank: "Instituição financeira" };
  return <section className="am-document-review" aria-label="Conferência do documento">
    <header><span>DOCUMENTO · {value.method.includes("ocr") ? "LEITURA POR OCR" : "TEXTO EXTRAÍDO"}</span><strong>{value.fileName}</strong><p>{done ? "Lançamento aprovado e registrado. Nenhum pagamento enviado." : "Aguardando sua conferência. Nenhum lançamento criado."}</p></header>
    <dl>{Object.entries(names).map(([key, label]) => {
      const raw = value.fields[key as keyof typeof names];
      return <div key={key}><dt>{label}</dt><dd>{raw === null ? <em>Não identificado</em> : key === "amount" ? Number(raw).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : key === "dueDate" ? String(raw).split("-").reverse().join("/") : String(raw)}</dd></div>;
    })}</dl>
    <a href={value.original.href} target="_blank" rel="noopener noreferrer">Abrir arquivo para conferir</a>
    {value.warnings.length > 0 && <details><summary>{value.warnings.length} aviso(s) da leitura</summary><ul>{value.warnings.map((warning, i) => <li key={i}>{warning}</li>)}</ul></details>}
    {duplicate && <p role="status">Possível duplicidade. Revise o documento original na área financeira.</p>}
    {!done && !duplicate && <details><summary>Conferir e aprovar lançamento</summary><form onSubmit={approve}>
      <label>Beneficiário<input required maxLength={180} value={beneficiary} onChange={e => setBeneficiary(e.target.value)} /></label>
      <div className="am-document-review__row"><label>Valor (R$)<input required type="number" min="0.01" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} /></label><label>Vencimento<input required type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} /></label></div>
      <label>Categoria<input required maxLength={100} value={category} onChange={e => setCategory(e.target.value)} /></label>
      <label className="am-document-review__consent"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} required />Conferi o original e autorizo criar esta conta a pagar. Isso não autoriza pagamento.</label>
      <button type="submit" disabled={busy || !confirmed}>{busy ? "Registrando…" : "Aprovar e criar lançamento"}</button>
      {error && <p role="alert">{error}</p>}
    </form></details>}
  </section>;
}
