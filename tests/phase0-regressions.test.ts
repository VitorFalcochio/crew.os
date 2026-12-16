/** Regressões da Fase 0 — um ou mais testes por achado corrigido (docs/v2/AUDIT.md). */
import test from "node:test";
import assert from "node:assert/strict";
import { parseMoney, parseFirstMoney } from "../src/lib/money";
import { decideAutonomy } from "../src/integrations/core/policy-engine";
import { ActionGateway } from "../src/integrations/core/action-gateway";
import { ProviderRegistry } from "../src/integrations/core/provider-registry";
import { MemoryIntegrationStore } from "../src/integrations/core/store";
import type { AutonomyPolicy, IntegrationConnection } from "../src/integrations/core/types";
import { MockProviderAdapter } from "../src/integrations/providers/mock-adapter";
import { canOverwriteWithMock, getIntegrationMode, isMockIntegrationEnabled } from "../src/integrations/providers/mock-mode";
import { normalizeContaAzulBalance, normalizeContaAzulFinancialEvent, parseProviderDate } from "../src/integrations/providers/conta-azul/normalizers";
import { isPlatformAdmin } from "../src/features/waitlist/platform-admin";
import { approvalExecutorFor } from "../src/agents/orchestration/approval-dispatch";

// ---------------------------------------------------------------- SEC-01
test("SEC-01: lista de espera só para administradores da plataforma (fail closed)", () => {
  const confirmed = { email: "Admin@Crew.dev", email_confirmed_at: "2026-01-01T00:00:00Z" };
  assert.equal(isPlatformAdmin(confirmed, "admin@crew.dev, outro@crew.dev"), true);
  assert.equal(isPlatformAdmin(confirmed, ""), false, "allowlist vazia nega todos");
  assert.equal(isPlatformAdmin(confirmed, undefined), false);
  assert.equal(isPlatformAdmin({ email: "admin@crew.dev", email_confirmed_at: null }, "admin@crew.dev"), false, "e-mail não confirmado");
  assert.equal(isPlatformAdmin({ email: "owner-de-outra-empresa@x.com", email_confirmed_at: "2026-01-01" }, "admin@crew.dev"), false, "ser owner de uma organização não basta");
  assert.equal(isPlatformAdmin(null, "admin@crew.dev"), false);
});

// ---------------------------------------------------------------- SEC-03 / parser monetário
test("parser monetário: formatos aceitos", () => {
  const cases: Array<[unknown, number]> = [[1250.5, 1250.5], ["1250", 1250], ["1250.50", 1250.5], ["1250,50", 1250.5], ["1.250,50", 1250.5], ["R$ 1.250,50", 1250.5], ["1.250.000", 1250000], ["1,250.50", 1250.5], ["1,250,000", 1250000], ["-10,5", -10.5], ["0,99", 0.99]];
  for (const [input, expected] of cases) assert.deepEqual(parseMoney(input), { ok: true, value: expected }, String(input));
});

test("parser monetário: ausente, inválido e ambíguo falham — nunca viram 0", () => {
  assert.deepEqual(parseMoney(undefined), { ok: false, reason: "missing" });
  assert.deepEqual(parseMoney(""), { ok: false, reason: "missing" });
  assert.deepEqual(parseMoney("1.000"), { ok: false, reason: "ambiguous" });
  assert.deepEqual(parseMoney("1,000"), { ok: false, reason: "ambiguous" });
  assert.deepEqual(parseMoney("abc"), { ok: false, reason: "invalid" });
  assert.deepEqual(parseMoney("1.2.3,4,5"), { ok: false, reason: "invalid" });
  assert.deepEqual(parseMoney(Number.NaN), { ok: false, reason: "non_finite" });
  assert.deepEqual(parseMoney({ valor: 10 }), { ok: false, reason: "invalid" });
  assert.deepEqual(parseFirstMoney(undefined, "", "12,30"), { ok: true, value: 12.3 });
  assert.deepEqual(parseFirstMoney("x", "12,30"), { ok: false, reason: "invalid" }, "primeiro valor presente e inválido não é ignorado");
});

const limitPolicy = (level: AutonomyPolicy["level"], amount?: number): AutonomyPolicy => ({ id: "p", organizationId: "org-a", capability: "finance.accountsPayable.create", level, limits: amount === undefined ? undefined : { amount }, active: true });
const decide = (payload: Record<string, unknown>, policy: AutonomyPolicy, critical = true) => decideAutonomy({ capability: "finance.accountsPayable.create", payload: payload as never, policies: [policy], critical, amountPath: "amount" });

test("SEC-03: valor em string pt-BR acima do limite exige aprovação (bypass confirmado na auditoria)", () => {
  const decision = decide({ amount: "1.000,00" }, limitPolicy("automatic_with_limits", 500));
  assert.equal(decision.requiresApproval, true);
  assert.equal(decision.blocked, false);
});

test("SEC-03: valor ausente, ambíguo, inválido, zero ou negativo exige revisão humana", () => {
  for (const amount of [undefined, "1.000", "mil reais", 0, -50, "NaN"]) {
    const decision = decide(amount === undefined ? {} : { amount }, limitPolicy("automatic_with_limits", 500));
    assert.equal(decision.requiresApproval, true, `amount=${String(amount)}`);
  }
});

test("SEC-03: limite sem valor máximo válido exige aprovação; dentro do limite executa", () => {
  assert.equal(decide({ amount: 10 }, limitPolicy("automatic_with_limits")).requiresApproval, true);
  assert.equal(decide({ amount: "499,99" }, limitPolicy("automatic_with_limits", 500)).requiresApproval, false);
  assert.equal(decide({ amount: 500 }, limitPolicy("automatic_with_limits", 500)).requiresApproval, false);
});

test("SEC-03: amountPath da capability é respeitado", () => {
  const decision = decideAutonomy({ capability: "finance.accountsPayable.create", payload: { amount: 1, valor: { total: "9.999,00" } } as never, policies: [limitPolicy("automatic_with_limits", 500)], critical: true, amountPath: "valor.total" });
  assert.equal(decision.requiresApproval, true);
});

test("SEC-03: observe_only e suggest bloqueiam ação crítica e permitem leitura", () => {
  for (const level of ["observe_only", "suggest"] as const) {
    const critical = decide({ amount: 1 }, limitPolicy(level), true);
    assert.equal(critical.blocked, true, level);
    assert.equal(critical.requiresApproval, false, level);
    const read = decide({}, limitPolicy(level), false);
    assert.equal(read.blocked, false);
    assert.equal(read.requiresApproval, false);
  }
});

test("SEC-03: política inativa é ignorada (cai no padrão seguro)", () => {
  const decision = decide({ amount: 10 }, { ...limitPolicy("automatic"), active: false });
  assert.equal(decision.requiresApproval, true);
});

const connection = (organizationId: string, provider = "omie"): IntegrationConnection => ({ id: `${organizationId}-${provider}`, organizationId, provider, status: "connected", scopes: [], capabilities: ["finance.accountsPayable.create"], priority: 10, createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z", metadata: {}, health: { status: "healthy", lastCheckedAt: "2026-01-01T00:00:00Z" } } as IntegrationConnection);

function gatewayWith(policy: AutonomyPolicy) {
  const store = new MemoryIntegrationStore();
  store.connections.push(connection("org-a"));
  store.allow("org-a", "ana", "finance.accountsPayable.create");
  store.policies.push({ ...policy, employeeId: "ana" });
  const adapter = new MockProviderAdapter("omie", "Omie", ["finance.accountsPayable.create"]);
  return { store, adapter, gateway: new ActionGateway(store, new ProviderRegistry().register(adapter)) };
}

test("SEC-03 (Gateway): string acima do limite não chega ao provider", async () => {
  process.env.INTEGRATION_MODE = "mock";
  const { adapter, gateway } = gatewayWith(limitPolicy("automatic_with_limits", 500));
  const result = await gateway.execute({ organizationId: "org-a", employeeId: "ana", capability: "finance.accountsPayable.create", input: { amount: "1.000,00" }, idempotencyKey: "sec03-bypass-0001" });
  assert.equal(result.requiresApproval, true);
  assert.equal(adapter.calls.length, 0);
});

test("SEC-03 (Gateway): observe_only bloqueia, marca a ação como rejected e audita", async () => {
  process.env.INTEGRATION_MODE = "mock";
  const { store, adapter, gateway } = gatewayWith(limitPolicy("observe_only"));
  const result = await gateway.execute({ organizationId: "org-a", employeeId: "ana", capability: "finance.accountsPayable.create", input: { amount: 1 }, idempotencyKey: "sec03-block-0001" });
  assert.equal(result.success, false);
  assert.equal(result.requiresApproval, false);
  assert.equal(result.error?.code, "POLICY_BLOCKED");
  assert.equal(adapter.calls.length, 0);
  assert.equal(store.approvals.length, 0);
  assert.equal(store.actions[0].status, "rejected");
  assert.equal(store.audits.length, 1);
});

// ---------------------------------------------------------------- SEC-04
test("SEC-04: mock exige opt-in explícito e nunca roda em produção", () => {
  assert.equal(isMockIntegrationEnabled({}), false, "variável ausente ⇒ desabilitado");
  assert.equal(isMockIntegrationEnabled({ INTEGRATION_MODE: "official" }), false);
  assert.equal(isMockIntegrationEnabled({ INTEGRATION_MODE: "mock" }), true);
  assert.equal(isMockIntegrationEnabled({ INTEGRATION_MODE: "mock", NODE_ENV: "production" }), false);
  assert.equal(getIntegrationMode({ INTEGRATION_MODE: "mock", NODE_ENV: "production" }), "official");
});

test("SEC-04: conexão real (sem simulated ou com credenciais) não é sobrescrita por mock", () => {
  assert.equal(canOverwriteWithMock(null), true);
  assert.equal(canOverwriteWithMock({ metadata: { simulated: true } }), true);
  assert.equal(canOverwriteWithMock({ metadata: {} }), false);
  assert.equal(canOverwriteWithMock({ metadata: { simulated: true }, credentials_reference: "vault:abc" }), false);
  assert.equal(canOverwriteWithMock({ metadata: null, credentials_reference: "vault:abc" }), false);
});

test("SEC-04: adapter mock recusa executar sem opt-in", async () => {
  const previous = process.env.INTEGRATION_MODE;
  delete process.env.INTEGRATION_MODE;
  try {
    const adapter = new MockProviderAdapter("conta-azul", "Conta Azul", ["finance.accountsPayable.create"]);
    await assert.rejects(adapter.executeAction({ capability: "finance.accountsPayable.create", input: {}, idempotencyKey: "k", connection: connection("org-a", "conta-azul") }), /PROVIDER_UNAVAILABLE|simulado/);
    assert.equal(adapter.calls.length, 0);
  } finally { process.env.INTEGRATION_MODE = previous; }
});

test("SEC-04: execução simulada é rotulada como simulada na atividade e no resultado", async () => {
  process.env.INTEGRATION_MODE = "mock";
  const { store, gateway } = gatewayWith(limitPolicy("automatic"));
  const result = await gateway.execute({ organizationId: "org-a", employeeId: "ana", capability: "finance.accountsPayable.create", input: { amount: 1 }, idempotencyKey: "sec04-label-0001" });
  assert.equal(result.success, true);
  assert.equal((result.data as Record<string, unknown>).simulated, true);
  const activity = store.activities.at(-1) as { title: string; metadata?: Record<string, unknown> };
  assert.match(activity.title, /simulada/i);
  assert.equal(activity.metadata?.simulated, true);
});

// ---------------------------------------------------------------- INT-02 / INT-03
const event = (extra: Record<string, unknown>) => normalizeContaAzulFinancialEvent({ id: "r-1", data_vencimento: "2026-08-01", status: "EM_ABERTO", cliente: { nome: "Cliente" }, ...extra }, "receivable", "2026-08-11");

test("INT-02: valor em string com ponto decimal não é inflado 100×", () => {
  const result = event({ valor: "1250.50" });
  assert.equal(result.kind, "ok");
  assert.equal(result.kind === "ok" && result.row.amount, 1250.5);
  const brazilian = event({ valor: "1.250,50" });
  assert.equal(brazilian.kind === "ok" && brazilian.row.amount, 1250.5);
  const nested = event({ valor: { total: 99.9 } });
  assert.equal(nested.kind === "ok" && nested.row.amount, 99.9, "valor como objeto usa detalhe_valor/total");
});

test("INT-02: valor ausente, ambíguo ou negativo vai para revisão — não vira 0", () => {
  for (const extra of [{}, { valor: "1.000" }, { valor: "abc" }, { valor: -10 }]) {
    const result = event(extra);
    assert.equal(result.kind, "review", JSON.stringify(extra));
  }
});

test("INT-03: vencimento ausente ou inválido vai para revisão — não vira hoje", () => {
  for (const due of [undefined, "", "31/12/2026", "2026-02-30", "amanhã"]) {
    const result = event({ valor: 10, data_vencimento: due });
    assert.equal(result.kind, "review", String(due));
    assert.ok(result.kind === "review" && result.reasons.some((reason) => reason.includes("vencimento")));
  }
});

test("INT-03: data com horário/fuso preserva o dia informado pelo ERP", () => {
  assert.equal(parseProviderDate("2026-08-01T23:30:00-03:00"), "2026-08-01");
  assert.equal(parseProviderDate("2026-08-01"), "2026-08-01");
  assert.equal(parseProviderDate("2026-13-01"), undefined);
});

test("INT-02: saldo ausente vai para revisão — não vira 0", () => {
  assert.equal(normalizeContaAzulBalance({ id: "b-1", nome: "Conta" }, {}).kind, "review");
  const negative = normalizeContaAzulBalance({ id: "b-1", nome: "Conta" }, { saldo_atual: "-1.234,56" });
  assert.equal(negative.kind === "ok" && negative.row.balance, -1234.56, "saldo negativo é legítimo");
});

// ---------------------------------------------------------------- RUN-01
test("RUN-01: nenhum action_type tem executor fictício", () => {
  const collection = approvalExecutorFor("send_collection");
  assert.equal(collection.executable, false);
  assert.equal(collection.code, "EXECUTOR_UNAVAILABLE");
  assert.match(collection.reason, /Nenhuma cobrança foi enviada/);
  assert.equal(approvalExecutorFor("finance.accountsPayable.create").code, "UNKNOWN_ACTION_TYPE");
  assert.equal(approvalExecutorFor("").code, "UNKNOWN_ACTION_TYPE");
});
