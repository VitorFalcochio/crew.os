"use client";

/**
 * Configurações (redesenho de 2026-12-17): uma coluna, seções empilhadas, só o que funciona de verdade.
 * - Salvar aparece só quando algo mudou.
 * - Nada de opção que não altera o comportamento: autonomia, política e notificações eram só
 *   guardadas no navegador e saíram; o que vale hoje aparece como regra, não como interruptor.
 * - Nada inventado: sem cartão, fatura ou próxima cobrança (não existe cobrança implementada).
 * `?tab=` (links antigos e redirecionamentos) rola até a seção correspondente.
 */
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Pause, Play, Plus, RefreshCw, Trash2 } from "lucide-react";
import { Badge } from "@/design-system/components/badge";
import { Button, buttonClassName } from "@/design-system/components/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/design-system/components/field";
import { ChatTopbar } from "@/components/conversation/chat-ui";
import { useDemo } from "@/features/demo/demo-provider";
import { chatHref } from "@/features/shell/navigation";
import { currency } from "@/lib/utils";
import type { Integration } from "@/types/domain";
import "@/components/conversation/chat.css";
import "./settings.css";

const SECTION_FOR_TAB: Record<string, string> = {
  geral: "empresa", operacao: "seguranca", notificacoes: "seguranca", integracoes: "integracoes", rotinas: "rotinas", assinatura: "assinatura",
};
const ROLE_LABEL: Record<string, string> = { owner: "Proprietário", admin: "Administrador", manager: "Gestor", member: "Membro" };
const CONTA_AZUL_ERROR: Record<string, string> = {
  not_configured: "Revise o Client ID e o Client Secret na Vercel.",
  invalid_state: "A tentativa expirou ou o domínio mudou. Inicie a conexão novamente.",
  forbidden: "Sua sessão ou permissão mudou. Entre novamente como administrador.",
  token_exchange_failed: "O Conta Azul recusou a troca do código. Confira as credenciais e a URL de redirecionamento.",
  storage_failed: "A autorização foi aceita, mas a Afterme não conseguiu proteger as credenciais. Confira o cofre e o Supabase na Vercel.",
};
const PLAN_PRICE = 299;
const PLAN_INCLUDED = 3;

export default function SettingsPage() {
  const { ready, account, employees, backendEnabled, resetLocalMvp } = useDemo();

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      const params = new URLSearchParams(window.location.search);
      const contaAzul = params.get("contaAzul");
      if (contaAzul === "connected") toast.success("Conta Azul conectado", { description: "A empresa foi identificada e os tokens ficaram no servidor." });
      else if (contaAzul === "denied") toast.warning("Conexão cancelada", { description: "A autorização do Conta Azul não foi concedida." });
      else if (contaAzul) toast.error("Não foi possível conectar o Conta Azul", { description: CONTA_AZUL_ERROR[contaAzul] ?? "Revise a configuração e tente novamente." });
      if (contaAzul) {
        params.delete("contaAzul");
        const query = params.toString();
        window.history.replaceState(window.history.state, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
      }
      const section = SECTION_FOR_TAB[params.get("tab") ?? ""];
      if (section) document.getElementById(section)?.scrollIntoView({ block: "start" });
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [ready]);

  const hired = employees.filter((employee) => employee.hired);

  return (
    <>
      <ChatTopbar><h1>Configurações</h1></ChatTopbar>
      {!ready ? (
        <div className="am-chat-skeleton" aria-busy="true"><span /><span /><span /><span className="am-sr-only">Carregando</span></div>
      ) : (
        <div className="am-settings">
          <div className="am-settings__inner">
            <CompanySection />

            <section className="am-settings__section" id="conta" aria-labelledby="conta-title">
              <h2 id="conta-title">Sua conta</h2>
              <dl className="am-settings__facts">
                <div><dt>Nome</dt><dd>{account.name}</dd></div>
                <div><dt>E-mail</dt><dd>{account.email ?? "Conta local, sem e-mail"}</dd></div>
                <div><dt>Permissão</dt><dd>{ROLE_LABEL[account.role] ?? account.role}</dd></div>
              </dl>
            </section>

            <section className="am-settings__section" id="seguranca" aria-labelledby="seguranca-title">
              <h2 id="seguranca-title">Segurança e autonomia</h2>
              <ul className="am-settings__rules">
                <li>Ações externas (e-mails, compras, pagamentos, publicações) sempre pedem a sua aprovação.</li>
                <li>Nenhuma tarefa é marcada como concluída sem evidência registrada.</li>
                {!backendEnabled && <li>Neste ambiente local nada é enviado para fora: as ações são simuladas e aparecem marcadas como tal.</li>}
              </ul>
              <p className="am-settings__note">Ajustar a autonomia por funcionário chega com a política única de autonomia (Fase 1). Até lá, as regras acima valem para toda a equipe.</p>
              {hired.length > 0 && (
                <p className="am-settings__links">
                  Permissões e ferramentas de cada funcionário: {hired.map((employee, index) => <span key={employee.id}>{index > 0 && " · "}<Link href={`/equipe/${encodeURIComponent(employee.id)}`}>{employee.name}</Link></span>)}
                </p>
              )}
            </section>

            <IntegrationsSection />
            <RoutinesSection />

            <section className="am-settings__section" id="assinatura" aria-labelledby="assinatura-title">
              <h2 id="assinatura-title">Assinatura</h2>
              <PlanSummary />
            </section>

            {!backendEnabled && (
              <section className="am-settings__section am-settings__section--danger" id="ambiente-local" aria-labelledby="local-title">
                <h2 id="local-title">Ambiente local</h2>
                <p className="am-settings__note">Apaga todos os dados guardados neste navegador e volta ao cadastro.</p>
                <div><Button variant="danger" size="sm" onClick={() => { if (window.confirm("Apagar todo o ambiente local e voltar ao cadastro?")) resetLocalMvp(); }}><Trash2 size={14} aria-hidden="true" />Apagar ambiente local</Button></div>
              </section>
            )}
          </div>
        </div>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ empresa */

function CompanySection() {
  const { account, updateOrganization } = useDemo();
  const initial = useMemo(() => ({ name: account.organization, industry: account.industry ?? "" }), [account.organization, account.industry]);
  const [company, setCompany] = useState(initial);
  const [saving, setSaving] = useState(false);
  const dirty = company.name.trim() !== initial.name || company.industry.trim() !== initial.industry;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      await updateOrganization({ name: company.name.trim(), industry: company.industry.trim() });
      toast.success("Empresa atualizada");
    } catch (error) {
      toast.error("Não foi possível salvar", { description: error instanceof Error ? error.message : "Tente novamente." });
    } finally { setSaving(false); }
  }

  return (
    <form className="am-settings__section" id="empresa" aria-labelledby="empresa-title" onSubmit={save}>
      <h2 id="empresa-title">Empresa</h2>
      <div className="am-settings__grid">
        <Field label="Nome da empresa" required><Input value={company.name} minLength={2} maxLength={160} onChange={(event) => setCompany({ ...company, name: event.target.value })} /></Field>
        <Field label="Segmento" required hint="Orienta o vocabulário e os exemplos da equipe."><Input value={company.industry} minLength={2} maxLength={120} placeholder="Ex.: construção civil" onChange={(event) => setCompany({ ...company, industry: event.target.value })} /></Field>
      </div>
      {dirty && (
        <div className="am-settings__save" role="status">
          <span>Alterações não salvas</span>
          <Button type="button" size="sm" variant="ghost" disabled={saving} onClick={() => setCompany(initial)}>Descartar</Button>
          <Button type="submit" size="sm" disabled={saving}>{saving ? "Salvando…" : "Salvar"}</Button>
        </div>
      )}
    </form>
  );
}

/* ------------------------------------------------------------------ integrações */

/** Provedores com conexão real (OAuth no servidor). No modo local, os demais só mudam uma marcação. */
const REAL_PROVIDERS = ["google-workspace", "conta-azul"];

function integrationStatus(integration: Integration, simulated: boolean): { tone: "success" | "warning" | "danger" | "neutral" | "info"; label: string } {
  if (simulated && integration.connected) return { tone: "info", label: "Simulada" };
  if (integration.status === "requires_reauth" || integration.status === "expired") return { tone: "warning", label: "Precisa reconectar" };
  if (integration.status === "error") return { tone: "danger", label: "Erro na conexão" };
  if (integration.connected) return { tone: "success", label: "Conectada" };
  return { tone: "neutral", label: "Não conectada" };
}

function IntegrationsSection() {
  const { integrations, toggleIntegration, backendEnabled } = useDemo();
  const [syncing, setSyncing] = useState(false);

  async function syncContaAzul() {
    setSyncing(true);
    try {
      const response = await fetch("/api/integrations/conta-azul/sync", { method: "POST" });
      const payload = await response.json() as { error?: string; counts?: { customers: number; receivables: number; payables: number; balances: number } };
      if (!response.ok || !payload.counts) throw new Error(payload.error ?? "Não foi possível sincronizar o Conta Azul");
      toast.success("Conta Azul sincronizado", { description: `${payload.counts.receivables} a receber, ${payload.counts.payables} a pagar, ${payload.counts.customers} clientes e ${payload.counts.balances} saldos atualizados.` });
      window.setTimeout(() => window.location.reload(), 700);
    } catch (error) {
      toast.error("Falha na sincronização", { description: error instanceof Error ? error.message : "Tente novamente." });
    } finally { setSyncing(false); }
  }

  return (
    <section className="am-settings__section" id="integracoes" aria-labelledby="integracoes-title">
      <h2 id="integracoes-title">Integrações</h2>
      {!backendEnabled && <p className="am-settings__note">Neste ambiente local só Google Workspace e Conta Azul conectam de verdade. As demais podem ser simuladas para testar a interface e aparecem como “Simulada”.</p>}
      <ul className="am-settings__rows">
        {integrations.map((integration) => {
          const simulated = !backendEnabled && !REAL_PROVIDERS.includes(integration.provider ?? "");
          const status = integrationStatus(integration, simulated);
          const needsReauth = status.label === "Precisa reconectar";
          const detail = needsReauth ? integration.healthMessage ?? integration.description
            : integration.connected && integration.lastSyncAt ? `Sincronizada em ${new Date(integration.lastSyncAt).toLocaleString("pt-BR")}` : integration.description;
          return (
            <li key={integration.provider ?? integration.id} className="am-settings__row">
              <span className="am-settings__mark" aria-hidden="true">{integration.initials}</span>
              <div className="am-settings__row-text"><strong>{integration.name}</strong><span>{detail}</span></div>
              <Badge tone={status.tone}>{status.label}</Badge>
              <div className="am-settings__row-actions">
                {integration.provider === "conta-azul" && integration.connected && (
                  <Button size="sm" variant="ghost" disabled={syncing} onClick={() => void syncContaAzul()}><RefreshCw size={13} aria-hidden="true" className={syncing ? "am-settings__spin" : undefined} />{syncing ? "Sincronizando" : "Sincronizar"}</Button>
                )}
                {(() => {
                  const label = integration.connected && !needsReauth ? (simulated ? "Desfazer" : "Desconectar") : needsReauth ? "Reconectar" : simulated ? "Simular" : "Conectar";
                  return <Button size="sm" variant={integration.connected && !needsReauth ? "secondary" : "primary"} onClick={() => toggleIntegration(integration.id)} aria-label={`${label} ${integration.name}`}>{label}</Button>;
                })()}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ------------------------------------------------------------------ rotinas */

interface Routine { id: string; employeeId: string; title: string; description: string; cadenceMinutes: number; nextRunAt: string; active: boolean }
const CADENCE: Record<number, string> = { 60: "A cada hora", 1440: "Diariamente", 10080: "Semanalmente", 43200: "Mensalmente" };

function RoutinesSection() {
  const { employees, backendEnabled } = useDemo();
  const hired = employees.filter((employee) => employee.hired);
  const [routines, setRoutines] = useState<Routine[]>();
  const [loadError, setLoadError] = useState<string>();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ employeeId: hired[0]?.id ?? "", title: "", description: "", cadenceMinutes: 1440, requiresApproval: true });

  useEffect(() => {
    if (!backendEnabled) return;
    void fetch("/api/recurring", { cache: "no-store" }).then(async (response) => {
      if (!response.ok) throw new Error(((await response.json().catch(() => ({}))) as { error?: string }).error ?? "Erro ao carregar");
      const payload = await response.json() as { data: Record<string, unknown>[] };
      setRoutines(payload.data.map((row) => ({
        id: String(row.id), employeeId: String(row.employee_id), title: String(row.title), description: String(row.description),
        cadenceMinutes: Number(row.cadence_minutes), active: Boolean(row.active),
        nextRunAt: new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(String(row.next_run_at))),
      })));
    }).catch((error: Error) => setLoadError(error.message));
  }, [backendEnabled]);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    const response = await fetch("/api/recurring", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, employeeId: form.employeeId || hired[0]?.id, priority: "media", timezone: "America/Sao_Paulo" }) });
    if (!response.ok) { toast.error("Não foi possível criar a rotina", { description: ((await response.json().catch(() => ({}))) as { error?: string }).error }); return; }
    const { data } = await response.json() as { data: { id: string } };
    setRoutines((current) => [...(current ?? []), { id: data.id, ...form, employeeId: form.employeeId || hired[0]?.id || "", nextRunAt: "Na próxima janela", active: true }]);
    setShowForm(false);
    setForm((current) => ({ ...current, title: "", description: "" }));
    toast.success("Rotina criada", { description: "A primeira execução foi agendada." });
  }

  async function toggle(routine: Routine) {
    const response = await fetch(`/api/recurring/${routine.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ active: !routine.active }) });
    if (!response.ok) { toast.error("Não foi possível alterar a rotina"); return; }
    setRoutines((current) => current?.map((item) => item.id === routine.id ? { ...item, active: !routine.active } : item));
  }

  async function remove(routine: Routine) {
    if (!window.confirm(`Excluir a rotina “${routine.title}”?`)) return;
    const response = await fetch(`/api/recurring/${routine.id}`, { method: "DELETE" });
    if (!response.ok) { toast.error("Não foi possível excluir a rotina"); return; }
    setRoutines((current) => current?.filter((item) => item.id !== routine.id));
  }

  return (
    <section className="am-settings__section" id="rotinas" aria-labelledby="rotinas-title">
      <div className="am-settings__head">
        <h2 id="rotinas-title">Rotinas</h2>
        {backendEnabled && hired.length > 0 && !showForm && <Button size="sm" variant="secondary" onClick={() => setShowForm(true)}><Plus size={13} aria-hidden="true" />Nova rotina</Button>}
      </div>
      {!backendEnabled ? (
        <p className="am-settings__note">Rotinas automáticas rodam só no modo conectado. Neste ambiente local nada é agendado.</p>
      ) : loadError ? (
        <p className="am-settings__note" role="alert">Não foi possível carregar as rotinas: {loadError}</p>
      ) : !routines ? (
        <p className="am-settings__note" role="status">Carregando rotinas…</p>
      ) : (
        <>
          {showForm && (
            <form className="am-settings__form" onSubmit={create}>
              <div className="am-settings__grid">
                <Field label="Responsável"><Select value={form.employeeId} onChange={(event) => setForm({ ...form, employeeId: event.target.value })}>{hired.map((employee) => <option key={employee.id} value={employee.id}>{employee.name}</option>)}</Select></Field>
                <Field label="Frequência"><Select value={form.cadenceMinutes} onChange={(event) => setForm({ ...form, cadenceMinutes: Number(event.target.value) })}>{Object.entries(CADENCE).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select></Field>
              </div>
              <Field label="Título" required><Input minLength={4} maxLength={160} value={form.title} placeholder="Ex.: Revisar pagamentos vencidos" onChange={(event) => setForm({ ...form, title: event.target.value })} /></Field>
              <Field label="Instruções" required><Textarea minLength={10} rows={3} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></Field>
              <Checkbox label="Pedir minha aprovação para ações sensíveis" checked={form.requiresApproval} onChange={(event) => setForm({ ...form, requiresApproval: event.target.checked })} />
              <div className="am-settings__save"><Button type="button" size="sm" variant="ghost" onClick={() => setShowForm(false)}>Cancelar</Button><Button type="submit" size="sm">Criar rotina</Button></div>
            </form>
          )}
          {routines.length === 0 && !showForm ? <p className="am-settings__note">Nenhuma rotina configurada.</p> : (
            <ul className="am-settings__rows">
              {routines.map((routine) => {
                const employee = employees.find((item) => item.id === routine.employeeId);
                return (
                  <li key={routine.id} className="am-settings__row" data-paused={!routine.active || undefined}>
                    <div className="am-settings__row-text am-settings__row-text--wide">
                      <strong>{routine.title}</strong>
                      <span>{[employee?.name, CADENCE[routine.cadenceMinutes] ?? `A cada ${routine.cadenceMinutes} min`, routine.active ? `próxima: ${routine.nextRunAt}` : "pausada"].filter(Boolean).join(" · ")}</span>
                    </div>
                    <div className="am-settings__row-actions">
                      <Button size="sm" variant="ghost" onClick={() => void toggle(routine)}>{routine.active ? <Pause size={13} aria-hidden="true" /> : <Play size={13} aria-hidden="true" />}{routine.active ? "Pausar" : "Reativar"}</Button>
                      <Button size="sm" variant="ghost" onClick={() => void remove(routine)} aria-label={`Excluir ${routine.title}`}><Trash2 size={13} aria-hidden="true" />Excluir</Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ assinatura */

function PlanSummary() {
  const { employees } = useDemo();
  const hired = employees.filter((employee) => employee.hired);
  const extras = hired.slice(PLAN_INCLUDED);
  const total = PLAN_PRICE + extras.reduce((sum, employee) => sum + employee.monthlyPrice, 0);
  return (
    <>
      <dl className="am-settings__facts">
        <div><dt>Plano</dt><dd>Crew Starter · {currency(PLAN_PRICE)}/mês, até {PLAN_INCLUDED} funcionários</dd></div>
        <div><dt>Equipe</dt><dd>{hired.length === 0 ? "Nenhum funcionário contratado" : hired.map((employee, index) => <span key={employee.id}>{index > 0 && ", "}<Link href={chatHref(employee)}>{employee.name}</Link>{index >= PLAN_INCLUDED && ` (+${currency(employee.monthlyPrice)})`}</span>)}</dd></div>
        <div><dt>Valor mensal</dt><dd>{currency(total)}</dd></div>
      </dl>
      <p className="am-settings__note">A cobrança ainda não está ativa: nenhum valor é cobrado e não há forma de pagamento cadastrada.</p>
      <div><Link href="/catalogo" className={buttonClassName({ size: "sm", variant: "secondary" })}>Ajustar equipe</Link></div>
    </>
  );
}
