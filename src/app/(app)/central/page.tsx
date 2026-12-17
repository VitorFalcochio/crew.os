"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, BadgeCheck, Check, ClipboardList, CornerDownLeft, History, ReceiptText, UsersRound } from "lucide-react";
import { Badge, StatusBadge } from "@/design-system/components/badge";
import { Button, buttonClassName } from "@/design-system/components/button";
import { Card, CardHeader } from "@/design-system/components/card";
import { CharacterPortrait } from "@/design-system/components/character";
import { EmptyState } from "@/design-system/components/identity";
import { useDemo } from "@/features/demo/demo-provider";
import { buildOverview, greetingFor, plural } from "@/features/overview/overview";
import { currency } from "@/lib/utils";
import type { Employee } from "@/types/domain";
import "./overview.css";

const suggestions = ["Resuma as prioridades de hoje", "Encontre oportunidades paradas", "Revise os pagamentos da semana"];
const RISK_TONE = { baixo: "neutral", "médio": "warning", alto: "danger" } as const;

/** Escolhe o funcionário pela área citada no pedido (mesma regra da Central anterior). */
function chooseEmployee(prompt: string, employees: Employee[]) {
  const normalized = prompt.toLocaleLowerCase("pt-BR");
  const departmentHints = [
    { words: ["pagamento", "finance", "conta", "cobran", "caixa"], department: "Financeiro" },
    { words: ["fornecedor", "compra", "cotação", "material"], department: "Compras" },
    { words: ["cliente", "mensagem", "atendimento", "suporte"], department: "Atendimento" },
    { words: ["lead", "venda", "comercial", "oportunidade"], department: "Comercial" },
    { words: ["conteúdo", "campanha", "marketing", "post"], department: "Marketing" },
  ];
  const match = departmentHints.find((hint) => hint.words.some((word) => normalized.includes(word)));
  return employees.find((employee) => employee.department === match?.department) ?? employees.find((employee) => employee.status === "disponível") ?? employees[0];
}

export default function OverviewPage() {
  const demo = useDemo();
  const { ready, account, employees, backendEnabled, delegateTask, resolveApproval, runAnaAnalysis } = demo;
  const [command, setCommand] = useState("");
  const overview = buildOverview(demo);

  if (!ready) return <OverviewSkeleton />;

  const firstName = account.name.trim().split(/\s+/)[0] ?? "";
  const employeeById = (id: string) => employees.find((employee) => employee.id === id);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const prompt = command.trim();
    if (!prompt) return;
    const employee = chooseEmployee(prompt, overview.hired);
    if (!employee) return;
    if (!backendEnabled && employee.id === "ana") runAnaAnalysis();
    else delegateTask({ employeeId: employee.id, title: prompt.slice(0, 90), description: prompt, priority: "média", requiresApproval: true });
    setCommand("");
  }

  return (
    <div className="am-overview">
      <header className="am-overview__intro">
        <p className="am-overview__org">{account.organization}</p>
        <h1 className="am-overview__title">{greetingFor(new Date().getHours())}{firstName ? `, ${firstName}` : ""}.</h1>
        <p className="am-overview__lead">Acompanhe o que sua equipe digital está fazendo e decida o que precisa da sua aprovação.</p>
      </header>

      {!backendEnabled && (
        <Link href="/financeiro" className="am-card am-card--interactive am-overview__local">
          <ReceiptText size={18} aria-hidden="true" />
          <span><strong>Abrir Financeiro</strong><small>Organize documentos, acompanhe contas e valide as análises da Ana.</small></span>
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      )}

      {overview.hired.length > 0 && (
        <Card className="am-overview__composer">
          <form onSubmit={submit}>
            <label htmlFor="overview-command" className="am-overview__composer-label">O que sua equipe deve fazer?</label>
            <p id="overview-command-hint" className="am-overview__composer-hint">A tarefa vai para o funcionário da área citada e só avança com a sua aprovação.</p>
            <div className="am-overview__composer-row">
              <input id="overview-command" className="am-input" aria-describedby="overview-command-hint" value={command} onChange={(event) => setCommand(event.target.value)} placeholder="Ex.: verifique os clientes com pagamentos atrasados" />
              <Button type="submit" disabled={!command.trim()} trailingIcon={<CornerDownLeft size={15} aria-hidden="true" />}>Delegar</Button>
            </div>
            <div className="am-overview__suggestions">
              <span>Sugestões</span>
              {suggestions.map((suggestion) => <button type="button" key={suggestion} onClick={() => setCommand(suggestion)}>{suggestion}</button>)}
            </div>
          </form>
        </Card>
      )}

      <section className="am-overview__metrics" aria-label="Indicadores">
        <Metric label="Funcionários contratados" value={overview.hired.length} detail={overview.workingNow ? plural(overview.workingNow, "trabalhando agora", "trabalhando agora") : "Nenhum trabalhando agora"} />
        <Metric label="Tarefas em andamento" value={overview.inProgress.length} detail={overview.waitingDecision ? plural(overview.waitingDecision, "outra aguarda decisão", "outras aguardam decisão") : "Recebidas, em planejamento ou execução"} />
        <Metric label="Aprovações pendentes" value={overview.pendingApprovals.length} detail="Dependem da sua decisão" emphasis={overview.pendingApprovals.length > 0} />
        <Metric label="Tarefas concluídas" value={overview.completed} detail={overview.failed ? plural(overview.failed, "falhou", "falharam") : "Registradas no painel"} />
      </section>

      <div className="am-overview__grid">
        <div className="am-overview__column">
          <Card>
            <CardHeader as="h2" title="Funcionários contratados" actions={<Link className={buttonClassName({ variant: "ghost", size: "sm" })} href="/equipe">Ver equipe</Link>} />
            {overview.hired.length ? (
              <ul className="am-overview__list">
                {overview.hired.map((employee) => (
                  <li key={employee.id}>
                    <Link href={`/equipe/${employee.id}`} className="am-overview__row">
                      <CharacterPortrait name={employee.name} employeeStatus={employee.status} />
                      <span className="am-overview__row-text"><strong>{employee.name}</strong><small>{employee.role}{employee.currentTask ? ` · ${employee.currentTask}` : ""}</small></span>
                      <StatusBadge status={employee.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <EmptyState icon={<UsersRound size={20} />} title="Nenhum funcionário contratado" description="Escolha no catálogo quem vai assumir a primeira rotina." action={<Link className={buttonClassName({ size: "sm" })} href="/store">Ver catálogo</Link>} />}
          </Card>

          <Card>
            <CardHeader as="h2" title="Tarefas em andamento" actions={<Link className={buttonClassName({ variant: "ghost", size: "sm" })} href="/delegacoes">Ver delegações</Link>} />
            {overview.inProgress.length ? (
              <ul className="am-overview__list">
                {overview.inProgress.slice(0, 6).map((task) => {
                  const employee = employeeById(task.employeeId);
                  return (
                    <li key={task.id} className="am-overview__row">
                      {employee ? <CharacterPortrait name={employee.name} size="sm" /> : <ClipboardList size={18} aria-hidden="true" />}
                      <span className="am-overview__row-text"><strong>{task.title}</strong><small>{employee?.name ?? "Equipe"}{task.dueAt ? ` · ${task.dueAt}` : ""}</small></span>
                      <StatusBadge status={task.status} />
                    </li>
                  );
                })}
              </ul>
            ) : <EmptyState icon={<ClipboardList size={20} />} title="Nenhuma tarefa em andamento" description={overview.hired.length ? "Delegue um objetivo acima ou crie uma delegação detalhada." : "As tarefas aparecem aqui quando você delegar trabalho para a equipe."} action={overview.hired.length ? <Link className={buttonClassName({ variant: "secondary", size: "sm" })} href="/delegacoes?nova=1">Nova delegação</Link> : undefined} />}
          </Card>
        </div>

        <div className="am-overview__column">
          <Card>
            <CardHeader as="h2" title="Aprovações pendentes" actions={<Link className={buttonClassName({ variant: "ghost", size: "sm" })} href="/aprovacoes">Ver todas</Link>} />
            {overview.pendingApprovals.length ? (
              <ul className="am-overview__list">
                {overview.pendingApprovals.slice(0, 4).map((approval) => {
                  const employee = employeeById(approval.employeeId);
                  return (
                    <li key={approval.id} className="am-overview__approval">
                      <div className="am-overview__approval-head">
                        {employee && <CharacterPortrait name={employee.name} size="sm" />}
                        <span className="am-overview__row-text"><strong>{approval.title}</strong><small>{employee?.name ?? "Equipe"} · {approval.requestedAt}</small></span>
                        <Badge tone={RISK_TONE[approval.risk]}>Risco {approval.risk}</Badge>
                      </div>
                      {approval.impact && <p>{approval.impact}</p>}
                      <div className="am-overview__approval-foot">
                        {typeof approval.amount === "number" && <span className="am-overview__amount">{currency(approval.amount)}</span>}
                        <Link className={buttonClassName({ variant: "secondary", size: "sm" })} href="/aprovacoes">Revisar</Link>
                        {!approval.externalActionId && <Button size="sm" leadingIcon={<Check size={14} aria-hidden="true" />} onClick={() => resolveApproval(approval.id, "aprovada")}>Aprovar</Button>}
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : <EmptyState icon={<BadgeCheck size={20} />} title="Nenhuma decisão aguardando você" description="Quando um funcionário precisar da sua aprovação, o pedido aparece aqui." />}
          </Card>

          <Card>
            <CardHeader as="h2" title="Atividades recentes" actions={<Link className={buttonClassName({ variant: "ghost", size: "sm" })} href="/atividades">Histórico</Link>} />
            {overview.recentActivities.length ? (
              <ol className="am-overview__list am-overview__feed">
                {overview.recentActivities.map((activity) => {
                  const employee = activity.employeeId ? employeeById(activity.employeeId) : undefined;
                  return (
                    <li key={activity.id}>
                      <span className="am-overview__row-text"><strong>{employee ? `${employee.name}: ` : ""}{activity.title}</strong>{activity.description && <small>{activity.description}</small>}</span>
                      <time>{activity.createdAt}</time>
                    </li>
                  );
                })}
              </ol>
            ) : <EmptyState icon={<History size={20} />} title="Nenhuma atividade registrada" description="O histórico mostra o que cada funcionário fez, com data e contexto." />}
          </Card>
        </div>
      </div>
    </div>
  );
}

function Metric({ label, value, detail, emphasis }: { label: string; value: number; detail: string; emphasis?: boolean }) {
  return (
    <Card className="am-overview__metric">
      <span className="am-overview__metric-label">{label}</span>
      <strong className="am-overview__metric-value" data-emphasis={emphasis ? "true" : undefined}>{value}</strong>
      <span className="am-overview__metric-detail">{detail}</span>
    </Card>
  );
}

function OverviewSkeleton() {
  return (
    <div className="am-overview" aria-busy="true">
      <p className="am-sr-only" role="status">Carregando a visão geral</p>
      <div className="am-overview__intro"><span className="am-shell-skeleton" style={{ width: 160 }} /><span className="am-shell-skeleton" style={{ width: 280, height: 28 }} /></div>
      <div className="am-overview__metrics">{[0, 1, 2, 3].map((index) => <Card key={index} className="am-overview__metric"><span className="am-shell-skeleton" /><span className="am-shell-skeleton" style={{ width: 48, height: 28 }} /></Card>)}</div>
    </div>
  );
}
