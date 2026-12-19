/**
 * Testes do ContinuousWorker REAL (substituem o antigo orchestration.test.mjs, que
 * testava uma função definida dentro do próprio teste — TD-23).
 * Banco: FakeSupabase em memória (sem RLS/triggers). Sem OPENAI_API_KEY ⇒ plano fallback.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { ContinuousWorker } from "../src/agents/orchestration/continuous-worker";
import type { JobRecord } from "../src/services/job-queue";
import { FakeQueue, FakeSupabase } from "./fixtures/fake-supabase";

delete process.env.OPENAI_API_KEY;

const ORG = "org-a";
const today = new Date().toISOString().slice(0, 10);

function world(role = "Analista Financeiro") {
  const db = new FakeSupabase()
    .seed("organization_members", [{ organization_id: ORG, user_id: "requester", role: "member" }])
    .seed("digital_employees", [{ id: "emp-ana", organization_id: ORG, name: "Ana", role_name: role, department: "Financeiro", status: "disponivel", configuration: role === "Analista Financeiro" ? { legacyWorkflow: "financial-collections" } : {} }])
    .seed("tasks", [{ id: "task-1", organization_id: ORG, employee_id: "emp-ana", created_by: "requester", title: "Cobrar vencidos", description: "Verificar recebíveis vencidos", priority: "alta", status: "recebida", requires_approval: true }])
    .seed("financial_accounts", [
      { id: "fa-1", organization_id: ORG, customer_name: "Cliente A", document: "NF 1", amount: 1200, due_date: "2020-01-10", direction: "receivable", status: "overdue" },
      { id: "fa-2", organization_id: ORG, customer_name: "Cliente B", document: "NF 2", amount: 300, due_date: today, direction: "receivable", status: "open" },
    ]);
  const queue = new FakeQueue();
  const worker = new ContinuousWorker(queue, db as never);
  return { db, queue, worker };
}

const job = (overrides: Partial<JobRecord>): JobRecord => ({ id: "job-1", organization_id: ORG, task_id: "task-1", employee_id: "emp-ana", job_type: "execute_task", payload: { task_id: "task-1" }, status: "running", priority: 50, attempt: 1, max_attempts: 5, ...overrides });

for (const kind of ["viewer", "removed", "foreign-tenant", "foreign-employee"] as const) {
  test(`Fase 0 worker: ${kind} não inicia execução administrativa`, async () => {
    const { db, queue, worker } = world();
    if (kind === "viewer") db.table("organization_members")[0].role = "viewer";
    if (kind === "removed") db.table("organization_members").splice(0);
    const result = await worker.process(job(kind === "foreign-tenant" ? { organization_id: "org-b" } : kind === "foreign-employee" ? { employee_id: "emp-b" } : {}));
    assert.equal(result.status, "failed");
    assert.equal(queue.events.at(-1)?.retryable, false);
    for (const table of ["provider_runs", "tool_executions", "approvals", "activities", "task_steps"]) assert.equal(db.table(table).length, 0, table);
    assert.equal(db.table("tasks")[0].status, "recebida");
  });
}

test("ação financeira sensível para antes da autorização e não executa ferramenta de envio", async () => {
  const { db, queue, worker } = world();
  const result = await worker.process(job({}));
  assert.equal(result.status, "processed");
  const approvals = db.table("approvals");
  assert.equal(approvals.length, 1);
  assert.equal(approvals[0].action_type, "send_collection");
  assert.equal(approvals[0].status, "pendente");
  assert.equal(db.table("tasks")[0].status, "aguardando_aprovacao");
  assert.deepEqual(queue.events.map((event) => event.type), ["waitForApproval"]);
  assert.ok(!db.table("tool_executions").some((row) => row.tool_key === "generate_collection" || row.tool_key === "send_collection"));
});

test("RUN-01: retomar cobrança aprovada NÃO registra envio nem conclui a tarefa sem executor real", async () => {
  const { db, queue, worker } = world();
  await worker.process(job({}));
  const approval = db.table("approvals")[0];
  approval.status = "aprovada";
  const result = await worker.process(job({ id: "job-2", job_type: "resume_after_approval", payload: { approval_id: approval.id, action_type: "send_collection" } }));
  assert.equal(result.status, "processed");
  const task = db.table("tasks")[0];
  assert.equal(task.status, "aguardando_ferramenta");
  assert.equal((task.output_data as Record<string, unknown>).executed, false);
  const titles = db.table("activities").map((row) => row.title);
  assert.ok(!titles.includes("Cobranças enviadas"), "não pode afirmar envio");
  assert.ok(titles.includes("Cobranças aprovadas, mas não enviadas"));
  const execution = db.table("tool_executions").find((row) => row.tool_key === "send_collection");
  assert.equal(execution?.status, "failed");
  assert.equal((execution?.error_data as Record<string, unknown>).code, "EXECUTOR_UNAVAILABLE");
  assert.ok(!db.table("tool_executions").some((row) => (row.output_data as Record<string, unknown> | null)?.simulated === true));
  assert.equal(db.table("digital_employees")[0].status, "disponivel");
  assert.equal(queue.events.at(-1)?.type, "succeed");
});

test("RUN-01: aprovação de outro tipo (ex.: conta a pagar) nunca vira 'Cobranças enviadas'", async () => {
  const { db, worker } = world();
  db.seed("approvals", [{ id: "ap-x", organization_id: ORG, task_id: "task-1", employee_id: "emp-ana", action_type: "finance.accountsPayable.create", status: "aprovada", payload: { amount: 10 } }]);
  await worker.process(job({ job_type: "resume_after_approval", payload: { approval_id: "ap-x" } }));
  const titles = db.table("activities").map((row) => row.title);
  assert.ok(!titles.includes("Cobranças enviadas"));
  assert.ok(titles.includes("Ação aprovada sem executor"));
  assert.equal(db.table("tool_executions")[0].tool_key, "finance.accountsPayable.create");
  assert.equal((db.table("tool_executions")[0].error_data as Record<string, unknown>).code, "UNKNOWN_ACTION_TYPE");
  assert.notEqual(db.table("tasks")[0].status, "concluida");
});

test("RUN-01: retomada exige aprovação com status aprovada", async () => {
  const { db, queue, worker } = world();
  db.seed("approvals", [{ id: "ap-p", organization_id: ORG, task_id: "task-1", employee_id: "emp-ana", action_type: "send_collection", status: "pendente", payload: {} }]);
  const result = await worker.process(job({ job_type: "resume_after_approval", payload: { approval_id: "ap-p" } }));
  assert.equal(result.status, "failed");
  assert.equal(queue.events.at(-1)?.retryable, false);
  assert.equal(db.table("tool_executions").length, 0);
});

test("RUN-02: novo job após ajuste gera NOVA aprovação (não reaproveita a resolvida)", async () => {
  const { db, worker } = world();
  await worker.process(job({}));
  db.table("approvals")[0].status = "ajuste_solicitado";
  db.table("tasks")[0].status = "planejando";
  await worker.process(job({ id: "job-adjust", payload: { task_id: "task-1", adjustment_note: "Só clientes acima de R$ 1.000" } }));
  const approvals = db.table("approvals");
  assert.equal(approvals.length, 2);
  assert.notEqual(approvals[0].idempotency_key, approvals[1].idempotency_key);
  assert.equal(approvals[1].status, "pendente");
});

test("RUN-05: tarefa sem ferramenta executável não é marcada como concluída", async () => {
  const { db, queue, worker } = world("Comprador");
  await worker.process(job({}));
  const task = db.table("tasks")[0];
  assert.equal(task.status, "aguardando_ferramenta");
  assert.equal((task.output_data as Record<string, unknown>).executed, false);
  assert.ok(!db.table("activities").some((row) => row.title === "Tarefa concluída"));
  assert.equal(queue.events.at(-1)?.type, "succeed");
});

test("tipo de job desconhecido falha sem retentativa infinita", async () => {
  const { queue, worker } = world();
  const result = await worker.process(job({ job_type: "nao_existe" }));
  assert.equal(result.status, "failed");
  assert.equal(queue.events.at(-1)?.type, "fail");
});
