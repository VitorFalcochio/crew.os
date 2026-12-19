"use client";

/**
 * O que está em andamento e o que depende do gestor, dentro da conversa.
 * Substitui a antiga Central de pendências: na conversa de um funcionário aparece o que é dele; na
 * geral, o da equipe toda, mais as conexões que pedem ação. Só estados reais do DemoProvider.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { Badge } from "@/design-system/components/badge";
import { Button, buttonClassName } from "@/design-system/components/button";
import { CharacterPortrait } from "@/design-system/components/character";
import { ExternalEmailReview } from "@/components/approvals/external-email-review";
import { MessageParts } from "@/components/interactive-ui/message-parts";
import { useDemo } from "@/features/demo/demo-provider";
import { INTEGRATION_STATUS_LABEL, buildPending } from "@/features/conversation/pending";
import { employeeWorkParts } from "@/features/conversation/work";
import type { Approval, Employee } from "@/types/domain";

export function useChatWork(employees: Employee[], withIntegrations = false) {
  const { tasks, approvals, integrations } = useDemo();
  const pending = buildPending({ approvals, tasks, integrations });
  const groups = employees
    .map((employee) => ({
      employee,
      emails: pending.approvals.filter((approval) => approval.employeeId === employee.id && approval.externalActionId),
      parts: employeeWorkParts(employee.id, tasks, approvals),
    }))
    .filter((group) => group.emails.length || group.parts.length);
  const connections = withIntegrations ? pending.integrations : [];
  return { groups, connections, count: groups.reduce((sum, group) => sum + group.emails.length + group.parts.length, connections.length) };
}

export function ChatWork({ work }: { work: ReturnType<typeof useChatWork> }) {
  const { resolveApproval } = useDemo();
  return (
    <>
      {work.groups.map(({ employee, emails, parts }) => (
        <li key={employee.id} className="am-chat-work" aria-labelledby={`am-chat-work-${employee.id}`}>
          <p className="am-chat-work__label" id={`am-chat-work-${employee.id}`}>
            <CharacterPortrait name={employee.name} size="xs" />Em andamento com {employee.name} · estado atual
          </p>
          {emails.map((approval) => <EmailDecision key={approval.id} approval={approval} />)}
          {parts.length > 0 && <MessageParts parts={parts} actions={{ onApprovalDecision: resolveApproval }} />}
        </li>
      ))}
      {work.connections.length > 0 && (
        <li className="am-chat-work" aria-labelledby="am-chat-work-conexoes">
          <p className="am-chat-work__label" id="am-chat-work-conexoes">Conexões que precisam de você</p>
          {work.connections.map((integration) => (
            <section key={integration.id} className="am-block" aria-label={integration.name}>
              <header className="am-block__head"><strong>{integration.name}</strong><Badge tone="danger">{INTEGRATION_STATUS_LABEL[integration.status ?? ""] ?? "Atenção"}</Badge></header>
              {integration.healthMessage && <p className="am-block__body">{integration.healthMessage}</p>}
              <div className="am-block__actions"><Link href="/configuracoes?tab=integracoes" className={buttonClassName({ size: "sm", variant: "secondary" })}>Abrir integrações</Link></div>
            </section>
          ))}
        </li>
      )}
    </>
  );
}

/** E-mail externo: rascunho, destinatário e envio são revisados aqui mesmo. `?revisar=<id>` já abre. */
function EmailDecision({ approval }: { approval: Approval }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("revisar") !== approval.id) return;
    const timeout = window.setTimeout(() => {
      setOpen(true);
      document.getElementById(`email-${approval.id}`)?.scrollIntoView({ block: "start" });
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [approval.id]);
  const state = approval.status === "pendente" ? undefined : approval.externalActionStatus;
  return (
    <section className="am-block am-block--approval" id={`email-${approval.id}`} aria-label={`E-mail: ${approval.title}`}>
      <header className="am-block__head">
        <strong>{approval.title}</strong>
        {state === "failed" ? <Badge tone="danger">Envio falhou</Badge> : state === "sending" ? <Badge tone="info">Enviando</Badge> : <Badge tone="warning">Aguarda você</Badge>}
      </header>
      <p className="am-block__body">{approval.impact}</p>
      <div className="am-block__actions">
        <Button size="sm" variant={open ? "secondary" : "primary"} aria-expanded={open} aria-controls={`email-review-${approval.id}`} onClick={() => setOpen((value) => !value)}>
          {open ? "Fechar revisão" : state === "failed" ? "Ver e tentar de novo" : "Revisar e decidir"}
        </Button>
      </div>
      {open && <div className="am-chat-work__review" id={`email-review-${approval.id}`} role="region" aria-label={`Revisão: ${approval.title}`}><ExternalEmailReview approval={approval} /></div>}
    </section>
  );
}
