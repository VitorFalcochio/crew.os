"use client";

import Link from "next/link";
import { ArrowUpRight, Inbox, PlugZap } from "lucide-react";
import { Badge, StatusBadge } from "@/design-system/components/badge";
import { Button, buttonClassName } from "@/design-system/components/button";
import { CharacterPortrait } from "@/design-system/components/character";
import { EmptyState } from "@/design-system/components/identity";
import { ChatTopbar } from "@/components/conversation/chat-ui";
import { useDemo } from "@/features/demo/demo-provider";
import { INTEGRATION_STATUS_LABEL, buildPending } from "@/features/conversation/pending";
import { chatHref } from "@/features/shell/navigation";
import { currency } from "@/lib/utils";
import "@/components/conversation/chat.css";

const RISK_TONE = { baixo: "neutral", "médio": "warning", alto: "danger" } as const;

/** Central de pendências: decisões, falhas e conexões que dependem do gestor. */
export default function PendingCenterPage() {
  const { ready, approvals, tasks, integrations, employees, resolveApproval } = useDemo();
  const pending = buildPending({ approvals, tasks, integrations });
  const employeeOf = (id: string) => employees.find((employee) => employee.id === id);

  return (
    <>
      <ChatTopbar><h1>Central de pendências</h1></ChatTopbar>
      {!ready ? (
        <div className="am-chat-skeleton" aria-busy="true"><span /><span /><span /><span className="am-sr-only">Carregando</span></div>
      ) : (
        <div className="am-pending">
          <div className="am-pending__inner">
            <p className="am-pending__lead">O que depende de você, de todas as conversas.</p>

            {pending.total === 0 && (
              <EmptyState icon={<Inbox size={20} />} title="Nada depende de você agora" description="Quando um funcionário precisar de uma decisão ou algo falhar, aparece aqui." />
            )}

            {pending.approvals.length > 0 && (
              <section aria-labelledby="pend-aprovacoes">
                <h2 className="am-pending__label" id="pend-aprovacoes">Aguardando sua decisão · {pending.approvals.length}</h2>
                <ul className="am-pending__list">
                  {pending.approvals.map((approval) => {
                    const employee = employeeOf(approval.employeeId);
                    return (
                      <li key={approval.id} className="am-pending__item">
                        <CharacterPortrait name={employee?.name ?? "Funcionário"} size="sm" />
                        <div className="am-pending__text">
                          <strong>{approval.title}</strong>
                          <span>{[employee?.name, approval.impact, approval.amount !== undefined ? currency(approval.amount) : undefined].filter(Boolean).join(" · ")}</span>
                        </div>
                        <Badge tone={RISK_TONE[approval.risk]}>Risco {approval.risk}</Badge>
                        <div className="am-pending__actions">
                          {approval.externalActionId
                            ? <Link href="/aprovacoes" className={buttonClassName({ size: "sm" })}>Revisar e decidir</Link>
                            : <>
                                <Button size="sm" onClick={() => resolveApproval(approval.id, "aprovada")}>Aprovar</Button>
                                <Button size="sm" variant="ghost" onClick={() => resolveApproval(approval.id, "recusada")}>Recusar</Button>
                              </>}
                          {employee && <Link href={chatHref(employee)} className={buttonClassName({ size: "sm", variant: "secondary" })}>Abrir conversa</Link>}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            {pending.failed.length > 0 && (
              <section aria-labelledby="pend-falhas">
                <h2 className="am-pending__label" id="pend-falhas">Tarefas com falha · {pending.failed.length}</h2>
                <ul className="am-pending__list">
                  {pending.failed.map((task) => {
                    const employee = employeeOf(task.employeeId);
                    return (
                      <li key={task.id} className="am-pending__item">
                        <CharacterPortrait name={employee?.name ?? "Funcionário"} size="sm" />
                        <div className="am-pending__text">
                          <strong>{task.title}</strong>
                          <span>{[employee?.name, task.result || "Sem motivo registrado"].filter(Boolean).join(" · ")}</span>
                        </div>
                        <StatusBadge status="falhou" />
                        <div className="am-pending__actions">
                          {employee && <Link href={chatHref(employee)} className={buttonClassName({ size: "sm", variant: "secondary" })}>Abrir conversa</Link>}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            {pending.integrations.length > 0 && (
              <section aria-labelledby="pend-integracoes">
                <h2 className="am-pending__label" id="pend-integracoes">Conexões · {pending.integrations.length}</h2>
                <ul className="am-pending__list">
                  {pending.integrations.map((integration) => (
                    <li key={integration.id} className="am-pending__item">
                      <span className="am-pending__icon" aria-hidden="true"><PlugZap size={16} /></span>
                      <div className="am-pending__text">
                        <strong>{integration.name}</strong>
                        <span>{integration.healthMessage || INTEGRATION_STATUS_LABEL[integration.status ?? ""] || "Precisa de atenção"}</span>
                      </div>
                      <Badge tone="danger">{INTEGRATION_STATUS_LABEL[integration.status ?? ""] ?? "Atenção"}</Badge>
                      <div className="am-pending__actions">
                        <Link href="/configuracoes?tab=integracoes" className={buttonClassName({ size: "sm", variant: "secondary" })}>Abrir integrações</Link>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <p className="am-pending__more">
              <Link href="/aprovacoes">Histórico de aprovações <ArrowUpRight size={13} aria-hidden="true" /></Link>
              <Link href="/atividades">Atividades <ArrowUpRight size={13} aria-hidden="true" /></Link>
              <Link href="/delegacoes">Todas as tarefas <ArrowUpRight size={13} aria-hidden="true" /></Link>
            </p>
          </div>
        </div>
      )}
    </>
  );
}
