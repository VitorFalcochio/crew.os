/**
 * Testes de banco EXECUTADOS em Postgres real (PGlite/WASM) com as migrations do repositório.
 * Cobrem isolamento entre duas organizações (RLS), SEC-02/05/06/07 e RUN-01/02/03.
 * Ver limitações do shim em tests/db/pglite-supabase.ts.
 */
import test from "node:test";
import assert from "node:assert/strict";
import type { PGlite } from "@electric-sql/pglite";
import { asUser, createMigratedDatabase } from "./pglite-supabase";

const ORG_A = "aaaaaaaa-0000-4000-8000-000000000001";
const ORG_B = "bbbbbbbb-0000-4000-8000-000000000001";
const OWNER_A = "aaaaaaaa-0000-4000-8000-0000000000a1";
const MANAGER_A = "aaaaaaaa-0000-4000-8000-0000000000a2";
const MEMBER_A = "aaaaaaaa-0000-4000-8000-0000000000a3";
const OWNER_B = "bbbbbbbb-0000-4000-8000-0000000000b1";
const OUTSIDER = "cccccccc-0000-4000-8000-0000000000c1";
const EMP_A = "aaaaaaaa-0000-4000-8000-0000000000e1";
const EMP_B = "bbbbbbbb-0000-4000-8000-0000000000e1";
const TASK_A = "aaaaaaaa-0000-4000-8000-0000000000f1";
const TASK_B = "bbbbbbbb-0000-4000-8000-0000000000f1";
const APPROVAL_A = "aaaaaaaa-0000-4000-8000-0000000000d1";
const INTEGRATION_A = "aaaaaaaa-0000-4000-8000-0000000000c1";
const ACTION_A = "aaaaaaaa-0000-4000-8000-0000000000b1";
const APPROVAL_INT_A = "aaaaaaaa-0000-4000-8000-0000000000d2";

async function seed(db: PGlite) {
  await db.exec(`
    insert into auth.users (id, email) values
      ('${OWNER_A}','owner-a@a.test'), ('${MANAGER_A}','manager-a@a.test'), ('${MEMBER_A}','member-a@a.test'),
      ('${OWNER_B}','owner-b@b.test'), ('${OUTSIDER}','outsider@c.test');
    insert into public.organizations (id, name, slug, owner_id) values ('${ORG_A}','Empresa A','empresa-a','${OWNER_A}'), ('${ORG_B}','Empresa B','empresa-b','${OWNER_B}');
    insert into public.organization_members (organization_id, user_id, role) values
      ('${ORG_A}','${OWNER_A}','owner'), ('${ORG_A}','${MANAGER_A}','manager'), ('${ORG_A}','${MEMBER_A}','member'), ('${ORG_B}','${OWNER_B}','owner');
    insert into public.digital_employees (id, organization_id, name, role_name, department, seniority, description, monthly_price, status) values
      ('${EMP_A}','${ORG_A}','Ana','Analista Financeiro','Financeiro','pleno','Financeiro A',0,'aguardando_aprovacao'),
      ('${EMP_B}','${ORG_B}','Ana','Analista Financeiro','Financeiro','pleno','Financeiro B',0,'disponivel');
    insert into public.tasks (id, organization_id, employee_id, title, description, priority, status, created_by) values
      ('${TASK_A}','${ORG_A}','${EMP_A}','Cobrar vencidos A','Descrição A','alta','aguardando_aprovacao','${OWNER_A}'),
      ('${TASK_B}','${ORG_B}','${EMP_B}','Cobrar vencidos B','Descrição B','alta','recebida','${OWNER_B}');
    update public.jobs set status = 'waiting_approval' where task_id = '${TASK_A}';
    insert into public.approvals (id, organization_id, task_id, employee_id, action_type, title, description, risk_level, status) values
      ('${APPROVAL_A}','${ORG_A}','${TASK_A}','${EMP_A}','send_collection','Enviar cobranças','Cobranças','medio','pendente');
    insert into public.integrations (id, organization_id, provider, status, metadata) values ('${INTEGRATION_A}','${ORG_A}','conta-azul','connected','{}');
    insert into public.subscriptions (organization_id, plan, base_price, additional_price, status, current_period_start, current_period_end) values
      ('${ORG_A}','pro',990,190,'active',now(),now() + interval '30 days'), ('${ORG_B}','pro',990,190,'active',now(),now() + interval '30 days');
    insert into public.financial_accounts (organization_id, customer_name, amount, due_date, direction, status) values
      ('${ORG_A}','Cliente A',100,'2026-01-01','receivable','overdue'), ('${ORG_B}','Cliente B',200,'2026-01-01','receivable','overdue');
  `);
}

async function fresh(options: { upTo?: string } = {}) {
  const db = await createMigratedDatabase(options);
  await seed(db);
  return db;
}

const count = async (tx: Pick<PGlite, "query">, sql: string, params: unknown[] = []) => Number(((await tx.query<{ n: number }>(`select count(*)::int as n from (${sql}) q`, params)).rows[0]).n);
const rejects = async (fn: () => Promise<unknown>, pattern: RegExp) => { await assert.rejects(fn, (error: Error) => pattern.test(error.message)); };

// ------------------------------------------------------------------ isolamento
test("isolamento: cada organização só enxerga os próprios dados", async () => {
  const db = await fresh();
  try {
    for (const table of ["tasks", "approvals", "activities", "financial_accounts", "digital_employees", "jobs", "subscriptions", "organizations"]) {
      const column = table === "organizations" ? "id" : "organization_id";
      const foreignForA = await asUser(db, OWNER_A, (tx) => count(tx, `select 1 from public.${table} where ${column} = $1`, [ORG_B]));
      const foreignForB = await asUser(db, OWNER_B, (tx) => count(tx, `select 1 from public.${table} where ${column} = $1`, [ORG_A]));
      assert.equal(foreignForA, 0, `${table}: A não pode ver B`);
      assert.equal(foreignForB, 0, `${table}: B não pode ver A`);
    }
    assert.ok(await asUser(db, OWNER_A, (tx) => count(tx, "select 1 from public.tasks")) > 0, "A vê as próprias tarefas");
    assert.equal(await asUser(db, OUTSIDER, (tx) => count(tx, "select 1 from public.tasks")), 0, "usuário sem organização não vê nada");
    assert.equal(await asUser(db, null, (tx) => count(tx, "select 1 from public.tasks"), "anon"), 0, "anônimo não vê nada");
  } finally { await db.close(); }
});

test("isolamento: não é possível criar tarefa nem alterar dados em outra organização", async () => {
  const db = await fresh();
  try {
    await rejects(() => asUser(db, OWNER_A, (tx) => tx.query(`insert into public.tasks (organization_id, employee_id, title, description, priority, created_by) values ($1,$2,'x','invasão','alta',$3)`, [ORG_B, EMP_B, OWNER_A])), /row-level security|Task requester is not authorized/);
    const updated = await asUser(db, OWNER_A, (tx) => tx.query(`update public.tasks set title = 'hackeado' where organization_id = $1`, [ORG_B]));
    assert.equal(updated.affectedRows, 0);
    const title = (await db.query<{ title: string }>(`select title from public.tasks where id = $1`, [TASK_B])).rows[0].title;
    assert.equal(title, "Cobrar vencidos B");
  } finally { await db.close(); }
});

// ------------------------------------------------------------------ SEC-02
test("SEC-02 (antes da correção): manager conseguia se promover a owner — vulnerabilidade reproduzida", async () => {
  const db = await fresh({ upTo: "202608110001_conta_azul_financial_sync.sql" });
  try {
    const result = await asUser(db, MANAGER_A, (tx) => tx.query(`update public.organization_members set role = 'owner' where user_id = $1 and organization_id = $2`, [MANAGER_A, ORG_A]));
    assert.equal(result.affectedRows, 1);
  } finally { await db.close(); }
});

test("SEC-02: manager não se promove a owner nem adiciona membros pelo PostgREST", async () => {
  const db = await fresh();
  try {
    const promoted = await asUser(db, MANAGER_A, (tx) => tx.query(`update public.organization_members set role = 'owner' where user_id = $1 and organization_id = $2`, [MANAGER_A, ORG_A]));
    assert.equal(promoted.affectedRows, 0);
    await rejects(() => asUser(db, MANAGER_A, (tx) => tx.query(`insert into public.organization_members (organization_id, user_id, role) values ($1,$2,'owner')`, [ORG_A, OUTSIDER])), /row-level security/);
    await rejects(() => asUser(db, OWNER_A, (tx) => tx.query(`insert into public.organization_members (organization_id, user_id, role) values ($1,$2,'admin')`, [ORG_A, OUTSIDER])), /row-level security/);
    const removed = await asUser(db, MANAGER_A, (tx) => tx.query(`delete from public.organization_members where organization_id = $1 and user_id = $2`, [ORG_A, OWNER_A]));
    assert.equal(removed.affectedRows, 0);
    const role = (await db.query<{ role: string }>(`select role from public.organization_members where user_id = $1`, [MANAGER_A])).rows[0].role;
    assert.equal(role, "manager");
    assert.equal(await asUser(db, MEMBER_A, (tx) => count(tx, "select 1 from public.organization_members")), 3, "membros continuam visíveis à própria organização");
  } finally { await db.close(); }
});

// ------------------------------------------------------------------ SEC-05 / SEC-06
test("SEC-05/06: managers leem integrações mas não alteram integrações nem assinatura", async () => {
  const db = await fresh();
  try {
    assert.equal(await asUser(db, MANAGER_A, (tx) => count(tx, "select 1 from public.integrations")), 1);
    const integration = await asUser(db, MANAGER_A, (tx) => tx.query(`update public.integrations set status = 'disconnected', capabilities = '["finance.accountsPayable.create"]'::jsonb where id = $1`, [INTEGRATION_A]));
    assert.equal(integration.affectedRows, 0);
    await rejects(() => asUser(db, OWNER_A, (tx) => tx.query(`insert into public.integrations (organization_id, provider, status) values ($1,'fake','connected')`, [ORG_A])), /row-level security/);
    const subscription = await asUser(db, OWNER_A, (tx) => tx.query(`update public.subscriptions set base_price = 0 where organization_id = $1`, [ORG_A]));
    assert.equal(subscription.affectedRows, 0);
    assert.equal(await asUser(db, MEMBER_A, (tx) => count(tx, "select 1 from public.integrations")), 0, "member comum não lê integrações");
  } finally { await db.close(); }
});

// ------------------------------------------------------------------ SEC-07
test("SEC-07: atividades não podem ser forjadas e aprovações não podem ser resolvidas fora da RPC", async () => {
  const db = await fresh();
  try {
    await rejects(() => asUser(db, MEMBER_A, (tx) => tx.query(`insert into public.activities (organization_id, activity_type, title) values ($1,'collections_sent','Cobranças enviadas')`, [ORG_A])), /row-level security/);
    const direct = await asUser(db, MANAGER_A, (tx) => tx.query(`update public.approvals set status = 'aprovada' where id = $1`, [APPROVAL_A]));
    assert.equal(direct.affectedRows, 0);
    const status = (await db.query<{ status: string }>(`select status from public.approvals where id = $1`, [APPROVAL_A])).rows[0].status;
    assert.equal(status, "pendente");
  } finally { await db.close(); }
});

test("SEC-07: criar tarefa registra a atividade pelo banco (trigger), não pelo cliente", async () => {
  const db = await fresh();
  try {
    await asUser(db, MEMBER_A, (tx) => tx.query(`insert into public.tasks (organization_id, employee_id, title, description, priority, created_by) values ($1,$2,'Nova tarefa','Descrição da tarefa','media',$3)`, [ORG_A, EMP_A, MEMBER_A]));
    const activity = (await db.query<{ title: string; description: string }>(`select title, description from public.activities where activity_type = 'task_created' and organization_id = $1 and description = 'Nova tarefa'`, [ORG_A])).rows;
    assert.deepEqual(activity, [{ title: "Nova delegação recebida", description: "Nova tarefa" }]);
  } finally { await db.close(); }
});

// ------------------------------------------------------------------ resolve_task_approval
const resolve = (db: PGlite, user: string, status: string, org = ORG_A, approval = APPROVAL_A, note: string | null = null) =>
  asUser(db, user, (tx) => tx.query(`select public.resolve_task_approval($1,$2,$3,$4) as result`, [approval, org, status, note]));

test("resolve_task_approval: só managers da própria organização", async () => {
  const db = await fresh();
  try {
    await rejects(() => resolve(db, MEMBER_A, "aprovada"), /FORBIDDEN/);
    await rejects(() => resolve(db, OWNER_B, "aprovada"), /FORBIDDEN/);
    await rejects(() => resolve(db, OWNER_B, "aprovada", ORG_B), /APPROVAL_NOT_FOUND_OR_RESOLVED/);
    await rejects(() => resolve(db, MANAGER_A, "executada"), /INVALID_STATUS/);
  } finally { await db.close(); }
});

test("RUN-01: aprovação de tarefa enfileira resume_after_approval com o action_type", async () => {
  const db = await fresh();
  try {
    await resolve(db, MANAGER_A, "aprovada");
    const jobs = (await db.query<{ job_type: string; status: string; payload: Record<string, unknown> }>(`select job_type, status, payload from public.jobs where task_id = $1 order by created_at`, [TASK_A])).rows;
    assert.equal(jobs.find((job) => job.job_type === "execute_task")?.status, "succeeded");
    const resume = jobs.find((job) => job.job_type === "resume_after_approval");
    assert.equal(resume?.status, "queued");
    assert.equal(resume?.payload.action_type, "send_collection");
    assert.equal(resume?.payload.approval_id, APPROVAL_A);
  } finally { await db.close(); }
});

async function seedIntegrationApproval(db: PGlite) {
  await db.exec(`
    insert into public.integration_actions (id, organization_id, employee_id, task_id, connection_id, provider, capability, idempotency_key, status)
      values ('${ACTION_A}','${ORG_A}','${EMP_A}','${TASK_A}','${INTEGRATION_A}','conta-azul','finance.accountsPayable.create','pay-1','awaiting_approval');
    insert into public.approvals (id, organization_id, task_id, employee_id, action_type, title, description, risk_level, status, integration_action_id, capability, provider)
      values ('${APPROVAL_INT_A}','${ORG_A}','${TASK_A}','${EMP_A}','finance.accountsPayable.create','Pagar','Pagar fornecedor','alto','pendente','${ACTION_A}','finance.accountsPayable.create','conta-azul');
  `);
}

test("RUN-01: aprovação do Integration Engine enfileira execute_integration_approval (nunca cobrança)", async () => {
  const db = await fresh();
  try {
    await seedIntegrationApproval(db);
    await resolve(db, MANAGER_A, "aprovada", ORG_A, APPROVAL_INT_A);
    const jobs = (await db.query<{ job_type: string }>(`select job_type from public.jobs where idempotency_key = $1`, [`approval:${APPROVAL_INT_A}`])).rows;
    assert.deepEqual(jobs.map((job) => job.job_type), ["execute_integration_approval"]);
    const approval = (await db.query<{ integration_status: string }>(`select integration_status from public.approvals where id = $1`, [APPROVAL_INT_A])).rows[0];
    assert.equal(approval.integration_status, "approved");
  } finally { await db.close(); }
});

test("RUN-02: recusa encerra o job, cancela a tarefa, libera o funcionário e rejeita a ação de integração", async () => {
  const db = await fresh();
  try {
    await seedIntegrationApproval(db);
    await resolve(db, MANAGER_A, "recusada", ORG_A, APPROVAL_A, "Não enviar agora");
    await resolve(db, MANAGER_A, "recusada", ORG_A, APPROVAL_INT_A, "Fornecedor errado");
    const task = (await db.query<{ status: string }>(`select status from public.tasks where id = $1`, [TASK_A])).rows[0];
    assert.equal(task.status, "cancelada");
    const orphans = await count(db, `select 1 from public.jobs where task_id = $1 and status in ('waiting_approval','queued','running')`, [TASK_A]);
    assert.equal(orphans, 0, "nenhum job órfão");
    const job = (await db.query<{ status: string; last_error: Record<string, unknown> }>(`select status, last_error from public.jobs where task_id = $1 and job_type = 'execute_task'`, [TASK_A])).rows[0];
    assert.equal(job.status, "failed");
    assert.equal(job.last_error.code, "APPROVAL_REJECTED");
    const employee = (await db.query<{ status: string }>(`select status from public.digital_employees where id = $1`, [EMP_A])).rows[0];
    assert.equal(employee.status, "disponivel");
    const action = (await db.query<{ status: string }>(`select status from public.integration_actions where id = $1`, [ACTION_A])).rows[0];
    assert.equal(action.status, "rejected");
  } finally { await db.close(); }
});

test("RUN-02: ajuste solicitado encerra o job atual e enfileira um novo com a observação do gestor", async () => {
  const db = await fresh();
  try {
    await resolve(db, MANAGER_A, "ajuste_solicitado", ORG_A, APPROVAL_A, "Somente acima de R$ 1.000");
    const jobs = (await db.query<{ job_type: string; status: string; payload: Record<string, unknown>; last_error: Record<string, unknown> | null }>(`select job_type, status, payload, last_error from public.jobs where task_id = $1 order by created_at`, [TASK_A])).rows;
    assert.equal(jobs.length, 2);
    assert.equal(jobs[0].status, "failed");
    assert.equal(jobs[0].last_error?.code, "ADJUSTMENT_REQUESTED");
    assert.equal(jobs[1].job_type, "execute_task");
    assert.equal(jobs[1].status, "queued");
    assert.equal(jobs[1].payload.adjustment_note, "Somente acima de R$ 1.000");
    const task = (await db.query<{ status: string }>(`select status from public.tasks where id = $1`, [TASK_A])).rows[0];
    assert.equal(task.status, "planejando");
  } finally { await db.close(); }
});

// ------------------------------------------------------------------ RUN-03
test("RUN-03: lease expirado respeita max_attempts; claim_next_job é exclusivo do service_role", async () => {
  const db = await fresh();
  try {
    await db.exec(`
      insert into public.jobs (id, organization_id, job_type, idempotency_key, status, attempt, max_attempts, locked_at, locked_by)
      values ('dddddddd-0000-4000-8000-000000000001','${ORG_B}','execute_task','lease-final','running',5,5, now() - interval '1 hour','w-old'),
             ('dddddddd-0000-4000-8000-000000000002','${ORG_B}','execute_task','lease-retry','running',2,5, now() - interval '1 hour','w-old');
      update public.jobs set status = 'succeeded' where idempotency_key like 'task:%';
    `);
    await rejects(() => asUser(db, OWNER_B, (tx) => tx.query(`select * from public.claim_next_job('intruso', 10)`)), /permission denied/);
    const claimed = await asUser(db, null, (tx) => tx.query(`select * from public.claim_next_job('w-new', 10)`), "service_role");
    assert.equal(claimed.rows.length, 0, "job recuperado só volta após o backoff");
    const rows = (await db.query<{ idempotency_key: string; status: string; last_error: Record<string, unknown>; future: boolean }>(`select idempotency_key, status, last_error, run_after > now() as future from public.jobs where idempotency_key like 'lease-%' order by idempotency_key`)).rows;
    assert.equal(rows[0].idempotency_key, "lease-final");
    assert.equal(rows[0].status, "dead", "esgotou tentativas ⇒ dead");
    assert.equal(rows[1].status, "queued");
    assert.equal(rows[1].future, true, "backoff aplicado");
    assert.equal(rows[1].last_error.code, "LEASE_EXPIRED");
  } finally { await db.close(); }
});

// ------------------------------------------------------------------ evidência "antes"
test("antes da correção: SEC-05/06/07 e RUN-01/02/03 reproduzidos no schema anterior", async () => {
  const db = await fresh({ upTo: "202608110001_conta_azul_financial_sync.sql" });
  try {
    assert.equal((await asUser(db, MANAGER_A, (tx) => tx.query(`update public.integrations set status = 'disconnected' where id = $1`, [INTEGRATION_A]))).affectedRows, 1, "SEC-05");
    assert.equal((await asUser(db, MANAGER_A, (tx) => tx.query(`update public.subscriptions set base_price = 0 where organization_id = $1`, [ORG_A]))).affectedRows, 1, "SEC-06");
    assert.equal((await asUser(db, MEMBER_A, (tx) => tx.query(`insert into public.activities (organization_id, activity_type, title) values ($1,'collections_sent','Cobranças enviadas')`, [ORG_A]))).affectedRows, 1, "SEC-07 atividade forjada");
    await seedIntegrationApproval(db);
    await resolve(db, MANAGER_A, "aprovada", ORG_A, APPROVAL_INT_A);
    const wrongJob = (await db.query<{ job_type: string }>(`select job_type from public.jobs where idempotency_key = $1`, [`approval:${APPROVAL_INT_A}`])).rows[0];
    assert.equal(wrongJob.job_type, "resume_after_approval", "RUN-01: aprovação de conta a pagar caía no fluxo de cobrança");
    await resolve(db, MANAGER_A, "recusada", ORG_A, APPROVAL_A);
    assert.equal(await count(db, `select 1 from public.jobs where task_id = $1 and status = 'waiting_approval'`, [TASK_A]) + await count(db, `select 1 from public.jobs where task_id = $1 and status = 'queued'`, [TASK_A]) > 0, true, "RUN-02: job órfão");
    await db.exec(`insert into public.jobs (organization_id, job_type, idempotency_key, status, attempt, max_attempts, locked_at) values ('${ORG_B}','execute_task','lease-final','running',5,5, now() - interval '1 hour')`);
    await asUser(db, null, (tx) => tx.query(`select * from public.claim_next_job('w', 10)`), "service_role");
    const lease = (await db.query<{ status: string }>(`select status from public.jobs where idempotency_key = 'lease-final'`)).rows[0];
    assert.notEqual(lease.status, "dead", "RUN-03: job com tentativas esgotadas voltava à fila");
  } finally { await db.close(); }
});

// ------------------------------------------------------------------ seeds
test("seed: catálogo é idempotente e não cria empresa; demo é separado e aplicável", async () => {
  const { readFileSync } = await import("node:fs");
  const db = await createMigratedDatabase();
  try {
    const catalog = readFileSync("supabase/seed.sql", "utf8");
    await db.exec(catalog);
    await db.exec(catalog);
    assert.equal(await count(db, "select 1 from public.employee_templates where published"), 7);
    assert.equal(await count(db, "select 1 from public.organizations"), 0, "catálogo não cria tenant");
    await db.exec(`insert into auth.users (id, email) values ('30000000-0000-0000-0000-000000000001','demo@crew.test')`);
    await db.exec(readFileSync("supabase/seed/demo.sql", "utf8"));
    assert.equal(await count(db, "select 1 from public.organizations where slug = 'construtora-alpha'"), 1);
    assert.equal(await count(db, "select 1 from public.digital_employees"), 7, "demo com a equipe completa, sem duplicar");
  } finally { await db.close(); }
});

// ------------------------------------------------------------------ rollback (staging)
async function phase0Catalog(db: PGlite) {
  const fns = await db.query<{ sig: string; def: string }>(`
    select p.oid::regprocedure::text as sig, pg_get_functiondef(p.oid) as def from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('enqueue_approved_job','resolve_task_approval','claim_next_job','record_task_created_activity')
    order by 1`);
  const privileges = await db.query(`
    select p.oid::regprocedure::text as sig, r.rolname, has_function_privilege(r.rolname, p.oid, 'execute') as can_execute
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    cross join (select rolname from pg_roles where rolname in ('anon','authenticated','service_role')) r
    where n.nspname = 'public' and p.proname in ('enqueue_approved_job','resolve_task_approval','claim_next_job','record_task_created_activity')
    order by 1, 2`);
  const policies = await db.query(`select tablename, policyname, cmd, roles::text, qual, with_check from pg_policies
    where schemaname = 'public' order by 1, 2`);
  const triggers = await db.query(`select tgrelid::regclass::text as tbl, tgname from pg_trigger where not tgisinternal order by 1, 2`);
  return { fns: fns.rows, privileges: privileges.rows, policies: policies.rows, triggers: triggers.rows };
}

test("rollback da Fase 0 restaura o schema anterior e a migration pode ser reaplicada", async () => {
  const { readFileSync } = await import("node:fs");
  const before = await createMigratedDatabase({ upTo: "202608110001_conta_azul_financial_sync.sql" });
  const db = await createMigratedDatabase({ upTo: "202612160001_phase0_security_runtime_hardening.sql" });
  try {
    const expectedBefore = await phase0Catalog(before);
    const expectedAfter = await phase0Catalog(db);
    assert.notDeepEqual(expectedAfter, expectedBefore, "a migration da Fase 0 altera o catálogo");

    await db.exec(readFileSync("supabase/rollback/202612160001_phase0_security_runtime_hardening.down.sql", "utf8"));
    assert.deepEqual(await phase0Catalog(db), expectedBefore, "rollback devolve policies, funções, privilégios e triggers ao estado anterior");

    await db.exec(readFileSync("supabase/migrations/202612160001_phase0_security_runtime_hardening.sql", "utf8"));
    assert.deepEqual(await phase0Catalog(db), expectedAfter, "reaplicar a migration após o rollback chega ao mesmo estado");
  } finally { await before.close(); await db.close(); }
});

// ------------------------------------------------------------------ auditoria Conta Azul (somente leitura)
test("auditoria Conta Azul: sinaliza indícios de INT-02/03 sem alterar nenhum dado", async () => {
  const { readFileSync } = await import("node:fs");
  const db = await fresh();
  try {
    const sync = "2026-11-10 14:00:00+00";
    await db.exec(`
      insert into public.integration_sync_runs (organization_id, connection_id, provider, status, started_at, completed_at)
        values ('${ORG_A}','${INTEGRATION_A}','conta-azul','succeeded','${sync}','${sync}');
      insert into public.financial_accounts (organization_id, external_id, customer_name, amount, due_date, direction, status, source, created_at) values
        ('${ORG_A}','ok-1','Normal 1',100,'2026-10-01','receivable','overdue','conta-azul','${sync}'),
        ('${ORG_A}','ok-2','Normal 2',120,'2026-10-05','receivable','overdue','conta-azul','${sync}'),
        ('${ORG_A}','ok-3','Normal 3',90,'2026-12-01','receivable','open','conta-azul','${sync}'),
        ('${ORG_A}','due-today','Sem vencimento',80,'2026-11-10','receivable','open','conta-azul','${sync}'),
        ('${ORG_A}','zero','Valor ilegível',0,'2026-10-02','receivable','overdue','conta-azul','${sync}'),
        ('${ORG_A}','x100','Valor inflado',15000,'2026-10-03','receivable','overdue','conta-azul','${sync}'),
        ('${ORG_A}','manual-zero','Manual',0,'2026-11-10','receivable','open','manual','${sync}');
      insert into public.financial_balances (organization_id, provider, external_account_id, account_name, balance, balance_at) values
        ('${ORG_A}','conta-azul','acc-1','Conta corrente',123456,'${sync}');
      update public.tasks set output_data = '{"due_total": 15390, "collection_total": 15220}' where id = '${TASK_A}';
    `);
    const tables = ["financial_accounts", "financial_balances", "approvals", "tasks", "integration_sync_runs"];
    const before = await Promise.all(tables.map((t) => db.query(`select md5(string_agg(t::text, '|' order by t::text)) as h from public.${t} t`)));

    const sql = readFileSync("supabase/audit/conta_azul_normalization_audit.sql", "utf8");
    assert.doesNotMatch(sql.replace(/--.*$/gm, ""), /\b(insert|update|delete|merge|truncate|alter|drop|create|grant|revoke)\b/i, "a auditoria não contém comandos de escrita");
    const results = await db.exec(sql);
    const flagged = (signal: string) => results.flatMap((r) => r.rows as Record<string, unknown>[]).filter((row) => row.sinal === signal);

    assert.deepEqual(flagged("A_vencimento_igual_data_do_sync").map((r) => r.external_id), ["due-today"]);
    assert.deepEqual(flagged("B_valor_zero").map((r) => r.external_id), ["zero"], "linhas manuais não entram");
    const outliers = flagged("C_valor_atipico");
    assert.deepEqual(outliers.map((r) => r.external_id), ["x100"]);
    assert.equal(Number(outliers[0].se_fosse_x100), 150);
    const integerShare = flagged("F_proporcao_sem_centavos");
    assert.equal(integerShare.length, 1);
    assert.equal(Number(integerShare[0].linhas), 5);
    assert.equal(Number(integerShare[0].pct_sem_centavos), 100, "todos os valores sintéticos são inteiros");
    assert.equal(flagged("D_saldo_anterior_a_correcao").length, 1);
    assert.deepEqual(flagged("E_aprovacao_de_cobranca").map((r) => r.approval_id), [APPROVAL_A]);
    assert.deepEqual(flagged("E_tarefa_com_totais_financeiros").map((r) => r.task_id), [TASK_A]);
    assert.equal(flagged("E_tarefa_com_totais_financeiros").some((r) => r.organization_id === ORG_B), false, "ORG_B não tem dados do Conta Azul");

    const after = await Promise.all(tables.map((t) => db.query(`select md5(string_agg(t::text, '|' order by t::text)) as h from public.${t} t`)));
    assert.deepEqual(after.map((r) => r.rows), before.map((r) => r.rows), "nenhum dado foi alterado");

    const afterFix = (await db.exec(sql.replace("fix_deployed_at = 'infinity'", "fix_deployed_at = '2026-11-01 00:00:00+00'"))).flatMap((r) => r.rows as Record<string, unknown>[]);
    assert.equal(afterFix.filter((row) => typeof row.sinal === "string").length, 0, "linhas importadas depois da correção não são sinalizadas");
  } finally { await db.close(); }
});

// ------------------------------------------------------------------ Afterme Engine
const VIEWER_A = "aaaaaaaa-0000-4000-8000-0000000000a4";
const openChat = async (db: PGlite, user: string, org = ORG_A, employee = EMP_A, channel = "direct") =>
  (await asUser(db, user, (tx) => tx.query<{ id: string }>(`insert into public.conversations (organization_id, employee_id, created_by, channel, title) values ($1,$2,$3,$4,'Ana') returning id`, [org, employee, user, channel]))).rows[0].id;
const say = (db: PGlite, user: string, conversation: string, type = "user", sender = user, metadata = "{}") =>
  asUser(db, user, (tx) => tx.query(`insert into public.messages (conversation_id, sender_type, sender_id, content, metadata) values ($1,$2,$3,'oi',$4::jsonb)`, [conversation, type, sender, metadata]));

test("Fase 0: viewer lê a própria empresa, mas não cria tarefas, eventos nem memória operacional", async () => {
  const db = await fresh();
  try {
    await db.exec(`insert into auth.users (id,email) values ('${VIEWER_A}','viewer@a.test'); insert into public.organization_members (organization_id,user_id,role) values ('${ORG_A}','${VIEWER_A}','viewer')`);
    assert.ok(await asUser(db, VIEWER_A, (tx) => count(tx, "select 1 from public.tasks")) > 0);
    assert.equal(await asUser(db, VIEWER_A, (tx) => count(tx, `select 1 from public.tasks where organization_id='${ORG_B}'`)), 0);
    const commands = [
      `insert into public.tasks (organization_id,employee_id,title,description,priority,created_by) values ('${ORG_A}','${EMP_A}','Tentativa','Bloqueada','alta','${VIEWER_A}')`,
      `insert into public.automation_events (organization_id,source,event_type,idempotency_key) values ('${ORG_A}','viewer','test','viewer-test')`,
      `insert into public.employee_memories (organization_id,employee_id,memory_type,title,content) values ('${ORG_A}','${EMP_A}','operational','Instrução','Tentativa')`,
    ];
    for (const sql of commands) await assert.rejects(asUser(db, VIEWER_A, (tx) => tx.query(sql)), /row-level security|Task requester is not authorized/);
    await assert.rejects(asUser(db, null, (tx) => tx.query(commands[0]), "service_role"), /Task requester is not authorized/);
    for (const rpc of ["claim_next_job('viewer',10)", "enqueue_due_recurring_delegations(10)"])
      await assert.rejects(asUser(db, VIEWER_A, (tx) => tx.query(`select public.${rpc}`)), /permission denied/);
    await asUser(db, MEMBER_A, (tx) => tx.query(`insert into public.tasks (organization_id,employee_id,title,description,priority,created_by) values ('${ORG_A}','${EMP_A}','Permitida','Preserva escrita de member','alta','${MEMBER_A}')`));
  } finally { await db.close(); }
});

test("Fase 0: FKs compostas rejeitam referências cruzadas inclusive com service_role", async () => {
  const db = await fresh();
  try {
    const updates = [
      [`tasks`, `employee_id='${EMP_B}'`, `id='${TASK_A}'`],
      [`tasks`, `parent_task_id='${TASK_B}'`, `id='${TASK_A}'`],
      [`approvals`, `task_id='${TASK_B}'`, `id='${APPROVAL_A}'`],
      [`approvals`, `employee_id='${EMP_B}'`, `id='${APPROVAL_A}'`],
      [`jobs`, `task_id='${TASK_B}'`, `task_id='${TASK_A}'`],
      [`jobs`, `employee_id='${EMP_B}'`, `task_id='${TASK_A}'`],
    ];
    for (const [table, change, where] of updates)
      await assert.rejects(asUser(db, null, (tx) => tx.query(`update public.${table} set ${change} where ${where}`), "service_role"), /p0_tenant_|foreign key/);
    for (const org of [ORG_A, ORG_B]) {
      const foreignEmployee = org === ORG_A ? EMP_B : EMP_A;
      await assert.rejects(asUser(db, null, (tx) => tx.query(`insert into public.employee_memories (organization_id,employee_id,memory_type,title,content) values ('${org}','${foreignEmployee}','operational','x','x')`), "service_role"), /p0_tenant_|foreign key/);
      await assert.rejects(asUser(db, null, (tx) => tx.query(`insert into public.provider_runs (organization_id,employee_id,operation,provider,model,model_route,status) values ('${org}','${foreignEmployee}','chat','test','test','chat','succeeded')`), "service_role"), /p0_tenant_|foreign key/);
    }
    await assert.rejects(asUser(db, null, (tx) => tx.query(`update public.tasks set organization_id='${ORG_B}',employee_id='${EMP_B}' where id='${TASK_A}'`), "service_role"), /organization_id is immutable/);
    const uncovered = await db.query(`select c.conname from pg_constraint c
      join pg_class child on child.oid=c.conrelid join pg_namespace ns on ns.oid=child.relnamespace
      join pg_class parent on parent.oid=c.confrelid
      where c.contype='f' and cardinality(c.conkey)=1 and ns.nspname='public'
      and exists(select 1 from pg_attribute where attrelid=child.oid and attname='organization_id')
      and exists(select 1 from pg_attribute where attrelid=parent.oid and attname='organization_id')
      and not exists(select 1 from pg_constraint fence where fence.conrelid=c.conrelid and fence.confrelid=c.confrelid and fence.conname like 'p0_tenant_%' and fence.convalidated and c.conkey[1]=any(fence.conkey))`);
    assert.deepEqual(uncovered.rows, [], "nenhuma FK entre tabelas de tenant fica sem proteção composta");
  } finally { await db.close(); }
});

test("Fase 0: filhos sem organization_id e mensagens administrativas validam seu tenant", async () => {
  const db = await fresh();
  try {
    const chatA = await openChat(db, OWNER_A);
    const chatB = await openChat(db, OWNER_B, ORG_B, EMP_B);
    const admin = (sql: string) => asUser(db, null, (tx) => tx.query(sql), "service_role");
    await assert.rejects(admin(`insert into public.task_steps(task_id,employee_id,step_order,title) values ('${TASK_A}','${EMP_B}',1,'x')`), /Invalid inherited tenant/);
    await assert.rejects(admin(`insert into public.messages(conversation_id,sender_type,sender_id,content) values ('${chatA}','employee','${EMP_B}','vazamento')`), /Message employee/);
    await assert.rejects(admin(`insert into public.messages(conversation_id,sender_type,sender_id,content) values ('${chatA}','user','${OWNER_B}','vazamento')`), /Message user/);
    const message = (await admin(`insert into public.messages(conversation_id,sender_type,content) values ('${chatA}','system','aviso') returning id`)).rows[0] as { id: string };
    await assert.rejects(admin(`update public.messages set conversation_id='${chatB}' where id='${message.id}'`), /Invalid inherited tenant/);
    await admin(`insert into public.task_steps(task_id,employee_id,step_order,title) values ('${TASK_A}','${EMP_A}',1,'válida')`);
    await assert.rejects(admin(`update public.task_steps set task_id='${TASK_B}',employee_id='${EMP_B}' where task_id='${TASK_A}'`), /Invalid inherited tenant/);
    const briefing = (await admin(`insert into public.crew_briefings(organization_id,period_type,period_start,period_end,title,summary,created_by) values ('${ORG_A}','day',current_date,current_date,'x','x','${OWNER_A}') returning id`)).rows[0] as { id: string };
    await assert.rejects(admin(`insert into public.briefing_items(briefing_id,employee_id,item_order,headline,message) values ('${briefing.id}','${EMP_B}',1,'x','x')`), /Invalid inherited tenant/);
    const tool = (await db.query<{ id: string }>("insert into public.tools(key,name,description,category) values ('phase0-test','Teste','Teste','test') returning id")).rows[0];
    const assignment = (await admin(`insert into public.employee_tools(employee_id,tool_id) values ('${EMP_A}','${tool.id}') on conflict(employee_id,tool_id) do update set enabled=true returning id`)).rows[0] as { id: string };
    await assert.rejects(admin(`update public.employee_tools set employee_id='${EMP_B}' where id='${assignment.id}'`), /Invalid inherited tenant/);
  } finally { await db.close(); }
});

test("Fase 0: referências válidas preservam ON DELETE SET NULL sem apagar o tenant", async () => {
  const db = await fresh();
  try {
    const extra = (await db.query<{ id: string }>(`insert into public.digital_employees(organization_id,name,role_name,department,seniority,description,monthly_price,status) values ('${ORG_A}','Extra','Analista','Operação','pleno','x',0,'disponivel') returning id`)).rows[0].id;
    await db.query(`update public.approvals set employee_id=$1 where id=$2`, [extra, APPROVAL_A]);
    await db.query(`delete from public.digital_employees where id=$1`, [extra]);
    assert.deepEqual((await db.query(`select employee_id,organization_id from public.approvals where id=$1`, [APPROVAL_A])).rows, [{ employee_id: null, organization_id: ORG_A }]);
  } finally { await db.close(); }
});

test("Fase 0: migration aborta em dados inconsistentes sem excluir linhas e permite reconciliação", async () => {
  const { readFileSync } = await import("node:fs");
  const db = await fresh({ upTo: "202612180003_chat_artifacts.sql" });
  const migration = readFileSync("supabase/migrations/202612190001_phase0_tenant_boundaries.sql", "utf8");
  try {
    await db.query(`update public.tasks set employee_id=$1 where id=$2`, [EMP_B, TASK_A]);
    await assert.rejects(db.exec(migration), /p0_tenant_|foreign key/);
    await db.exec("rollback");
    assert.equal((await db.query<{ employee_id: string }>(`select employee_id from public.tasks where id=$1`, [TASK_A])).rows[0].employee_id, EMP_B);
    assert.equal((await db.query("select 1 from pg_constraint where conname like 'p0_tenant_%'")).rows.length, 0);
    await db.query(`update public.tasks set employee_id=$1 where id=$2`, [EMP_A, TASK_A]);
    await db.exec(migration);
    await assert.rejects(db.query(`update public.tasks set employee_id=$1 where id=$2`, [EMP_B, TASK_A]), /p0_tenant_|foreign key/);
  } finally { await db.close(); }
});

test("Fase 0: preflight, rollback e reaplicação preservam dados e catálogo", async () => {
  const { readFileSync } = await import("node:fs");
  // Reversing an older release is tested before dependent runtime migrations exist.
  const db = await fresh({ upTo: "202612190001_phase0_tenant_boundaries.sql" });
  try {
    await db.exec(readFileSync("supabase/preflight/202612190001_phase0_tenant_boundaries.sql", "utf8"));
    const catalog = async () => (await db.query(`select conname,convalidated,pg_get_constraintdef(oid) as definition from pg_constraint where conname like 'p0_tenant_%' order by conname`)).rows;
    const after = await catalog();
    assert.ok(after.length > 25);
    await db.exec(readFileSync("supabase/rollback/202612190001_phase0_tenant_boundaries.down.sql", "utf8"));
    assert.equal((await catalog()).length, 0);
    assert.equal(await count(db, "select 1 from public.tasks"), 2);
    await db.exec(readFileSync("supabase/migrations/202612190001_phase0_tenant_boundaries.sql", "utf8"));
    assert.deepEqual(await catalog(), after);
    assert.equal(await count(db, "select 1 from public.tasks"), 2);
  } finally { await db.close(); }
});

test("Fase 0: agendamento administrativo ignora criador rebaixado ou removido", async () => {
  const db = await fresh();
  try {
    await db.query(`insert into public.recurring_delegations(organization_id,employee_id,title,description,cadence_minutes,next_run_at,created_by) values ($1,$2,'Recorrente','Somente autorizado',15,now()-interval '1 hour',$3)`, [ORG_A, EMP_A, MEMBER_A]);
    await db.query(`update public.organization_members set role='viewer' where user_id=$1`, [MEMBER_A]);
    const enqueue = () => asUser(db, null, (tx) => tx.query<{ n: number }>("select public.enqueue_due_recurring_delegations(10) as n"), "service_role");
    assert.equal((await enqueue()).rows[0].n, 0);
    await db.query(`delete from public.organization_members where user_id=$1`, [MEMBER_A]);
    assert.equal((await enqueue()).rows[0].n, 0);
    await db.query(`insert into public.organization_members(organization_id,user_id,role) values ($1,$2,'member')`, [ORG_A, MEMBER_A]);
    assert.equal((await enqueue()).rows[0].n, 1);
  } finally { await db.close(); }
});

test("engine: conversa é só de quem a criou, dentro e fora da empresa", async () => {
  const db = await fresh();
  try {
    const chat = await openChat(db, MEMBER_A);
    await say(db, MEMBER_A, chat);
    assert.equal(await asUser(db, MEMBER_A, (tx) => count(tx, "select 1 from public.messages")), 1);
    for (const other of [OWNER_A, MANAGER_A, OWNER_B, OUTSIDER]) {
      assert.equal(await asUser(db, other, (tx) => count(tx, "select 1 from public.conversations")), 0);
      assert.equal(await asUser(db, other, (tx) => count(tx, "select 1 from public.messages")), 0);
      await rejects(() => say(db, other, chat), /row-level security|Message user does not own conversation/);
    }
    await rejects(() => openChat(db, OWNER_A, ORG_B, EMP_B), /row-level security/);
    await rejects(() => openChat(db, OWNER_A, ORG_A, EMP_B), /row-level security/);
    await rejects(() => asUser(db, OWNER_A, (tx) => tx.query(`insert into public.conversations (organization_id, employee_id, created_by, title) values ($1,$2,$3,'x')`, [ORG_A, EMP_A, MEMBER_A])), /row-level security/);
    await rejects(() => openChat(db, MEMBER_A), /conversations_one_per_channel/);
    await openChat(db, MEMBER_A, ORG_A, EMP_A, "team");
  } finally { await db.close(); }
});

test("engine: ninguém forja a fala da Ana, altera mensagem ou conversa como viewer", async () => {
  const db = await fresh();
  try {
    await db.exec(`insert into auth.users (id, email) values ('${VIEWER_A}','viewer@a.test'); insert into public.organization_members (organization_id, user_id, role) values ('${ORG_A}','${VIEWER_A}','viewer');`);
    const chat = await openChat(db, OWNER_A);
    await say(db, OWNER_A, chat);
    await rejects(() => say(db, OWNER_A, chat, "employee", EMP_A), /row-level security/);
    await rejects(() => say(db, OWNER_A, chat, "user", MEMBER_A), /row-level security|Message user does not own conversation/);
    await rejects(() => say(db, OWNER_A, chat, "user", OWNER_A, '{"engine":{}}'), /row-level security/);
    assert.equal((await asUser(db, OWNER_A, (tx) => tx.query("update public.messages set content = 'outra'"))).affectedRows, 0);
    await rejects(() => openChat(db, VIEWER_A), /row-level security/);
    await asUser(db, null, (tx) => tx.query(`insert into public.messages (conversation_id, sender_type, sender_id, content) values ($1,'employee',$2,'resposta')`, [chat, EMP_A]), "service_role");
    assert.equal(await asUser(db, OWNER_A, (tx) => count(tx, "select 1 from public.messages where sender_type = 'employee'")), 1);
  } finally { await db.close(); }
});

test("engine: consumo é gravado só pelo servidor e lido só por managers da empresa", async () => {
  const db = await fresh();
  try {
    const insert = `insert into public.provider_runs (organization_id, employee_id, user_id, operation, provider, model, model_route, status, input_tokens, output_tokens) values ('${ORG_A}','${EMP_A}','${MEMBER_A}','chat','openai','m','chat','succeeded',10,5)`;
    await rejects(() => asUser(db, OWNER_A, (tx) => tx.query(insert)), /row-level security/);
    await asUser(db, null, (tx) => tx.query(insert), "service_role");
    assert.equal(await asUser(db, MANAGER_A, (tx) => count(tx, "select 1 from public.provider_runs")), 1);
    for (const other of [MEMBER_A, OWNER_B]) assert.equal(await asUser(db, other, (tx) => count(tx, "select 1 from public.provider_runs")), 0);
  } finally { await db.close(); }
});

test("rollback do engine devolve o schema anterior e a migration pode ser reaplicada", async () => {
  const { readFileSync } = await import("node:fs");
  const before = await createMigratedDatabase({ upTo: "202612160001_phase0_security_runtime_hardening.sql" });
  const db = await createMigratedDatabase({ upTo: "202612180001_afterme_engine.sql" });
  const catalog = async (target: PGlite) => ({ ...(await phase0Catalog(target)), columns: (await target.query(`select table_name, column_name from information_schema.columns where table_schema = 'public' order by 1, 2`)).rows });
  try {
    const after = await catalog(db);
    await db.exec(readFileSync("supabase/rollback/202612180001_afterme_engine.down.sql", "utf8"));
    assert.deepEqual(await catalog(db), await catalog(before));
    await db.exec(readFileSync("supabase/migrations/202612180001_afterme_engine.sql", "utf8"));
    assert.deepEqual(await catalog(db), after);
  } finally { await before.close(); await db.close(); }
});

// ------------------------------------------------------------------ equipe padrão
const TEAM = ["Ana", "Carlos", "Júlia", "Lucas", "Marta", "Rafael", "Sofia"];
const DEFAULT_TEAM = "supabase/migrations/202612180002_default_team.sql";
const teamOf = async (db: PGlite, org: string) => (await db.query<{ name: string }>("select name from public.digital_employees where organization_id = $1", [org])).rows.map((row) => row.name).sort((a, b) => a.localeCompare(b, "pt-BR"));
const createCompany = (db: PGlite, args = "p_context => '{\"difficulties\":\"prazo\"}'") => asUser(db, OUTSIDER, async (tx) =>
  (await tx.query<{ id: string }>(`select public.create_organization_with_owner(p_name => 'Nova', p_slug => 'nova-' || gen_random_uuid(), p_industry => 'x', p_size => '1-10', ${args}) as id`)).rows[0].id);

test("equipe padrão: empresa nova nasce com todos, cada um com as próprias ferramentas e sem permissão extra", async () => {
  const { readFileSync } = await import("node:fs");
  const db = await fresh();
  try {
    await db.exec(readFileSync("supabase/seed.sql", "utf8"));
    const org = await createCompany(db);
    assert.deepEqual(await teamOf(db, org), TEAM);
    const levels = (await db.query<{ name: string; seniority: string; status: string; price: string; context: string }>("select name, seniority, status, monthly_price::text as price, configuration #>> '{onboarding_context,difficulties}' as context from public.digital_employees where organization_id = $1", [org])).rows;
    assert.equal(levels.find((row) => row.name === "Ana")?.seniority, "Especialista");
    assert.equal(levels.find((row) => row.name === "Marta")?.seniority, "Sênior");
    assert.ok(levels.every((row) => row.status === "disponivel" && Number(row.price) === 0 && row.context === "prazo"));
    assert.equal(await count(db, "select 1 from public.employee_tools t join public.digital_employees e on e.id = t.employee_id where e.organization_id = $1 and e.name = 'Marta'", [org]), 1);
    assert.equal(await count(db, "select 1 from public.employee_permissions where organization_id = $1", [org]), 0, "estar na equipe não concede acesso");
    assert.equal(await count(db, "select 1 from public.employee_autonomy_policies where organization_id = $1", [org]), 0);
    // Qualquer funcionário recebe conversa e tarefa, sem passo de contratação.
    const marta = (await db.query<{ id: string }>("select id from public.digital_employees where organization_id = $1 and name = 'Marta'", [org])).rows[0].id;
    await openChat(db, OUTSIDER, org, marta);
    await asUser(db, OUTSIDER, (tx) => tx.query("insert into public.tasks (organization_id, employee_id, title, description, priority, created_by) values ($1,$2,'Revisar notas','Revisar notas do mês','media',$3)", [org, marta, OUTSIDER]));
    // Versão anterior do app, durante o deploy: a escolha é ignorada.
    assert.deepEqual(await teamOf(db, await createCompany(db, "p_template_ids => array['10000000-0000-0000-0000-000000000001']::uuid[]")), TEAM);
  } finally { await db.close(); }
});

test("equipe padrão: empresa existente recebe só quem falta; conversas, tarefas e ajustes ficam intactos", async () => {
  const { readFileSync } = await import("node:fs");
  const db = await fresh({ upTo: "202612180001_afterme_engine.sql" });
  try {
    // Catálogo como estava em produção: os cinco modelos antigos, com preço.
    await db.exec(`insert into public.employee_templates (id,name,role_name,department,description,default_instructions,monthly_price,published)
      select ('10000000-0000-0000-0000-00000000000' || n)::uuid, name, name, 'x', 'x', 'x', 99, true
      from (values (1,'Ana'),(2,'Carlos'),(3,'Sofia'),(4,'Júlia'),(5,'Lucas')) t(n, name);
      insert into public.digital_employees (organization_id, template_id, name, role_name, department, seniority, description, monthly_price, status, configuration)
      values ('${ORG_A}','10000000-0000-0000-0000-000000000002','Carlão','Compras','Compras','Pleno','x',99,'pausado','{"instructions":"só fornecedor local","onboarding_context":{"difficulties":"caixa"}}');
      insert into public.employee_permissions (organization_id, employee_id, capability, allowed) values ('${ORG_A}','${EMP_A}','finance.balance.read',false);`);
    await say(db, MEMBER_A, await openChat(db, MEMBER_A));
    const tables = ["conversations", "messages", "tasks", "approvals", "employee_permissions"];
    const snapshot = async () => ({
      rows: await Promise.all(tables.map(async (table) => (await db.query(`select * from public.${table} order by id`)).rows)),
      employees: (await db.query("select * from public.digital_employees where id = any($1) or name = 'Carlão' order by id", [[EMP_A, EMP_B]])).rows,
    });
    const before = await snapshot();

    await db.exec(readFileSync(DEFAULT_TEAM, "utf8"));
    assert.deepEqual(await snapshot(), before);
    assert.deepEqual(await teamOf(db, ORG_A), ["Ana", "Carlão", "Júlia", "Lucas", "Marta", "Rafael", "Sofia"], "renomeado pelo modelo e Ana sem modelo não duplicam");
    assert.deepEqual(await teamOf(db, ORG_B), TEAM);
    assert.equal((await db.query<{ value: string }>("select configuration #>> '{onboarding_context,difficulties}' as value from public.digital_employees where organization_id = $1 and name = 'Marta'", [ORG_A])).rows[0].value, "caixa", "novos conhecem o contexto da empresa");

    await db.exec("select public.provision_default_employees(id) from public.organizations");
    await db.exec(readFileSync(DEFAULT_TEAM, "utf8"));
    assert.equal(await count(db, "select 1 from public.digital_employees"), 14, "repetir não duplica");
    for (const user of [OWNER_A, OUTSIDER]) await rejects(() => asUser(db, user, (tx) => tx.query("select public.provision_default_employees($1)", [ORG_A])), /permission denied/);
  } finally { await db.close(); }
});

test("rollback da equipe padrão devolve o schema e mantém funcionários e conversas", async () => {
  const { readFileSync } = await import("node:fs");
  const before = await createMigratedDatabase({ upTo: "202612180001_afterme_engine.sql" });
  const db = await fresh({ upTo: "202612180002_default_team.sql" });
  const schema = async (target: PGlite) => ({
    columns: (await target.query("select table_name, column_name, column_default from information_schema.columns where table_schema = 'public' order by 1, 2")).rows,
    fns: (await target.query(`select p.oid::regprocedure::text as sig, replace(pg_get_functiondef(p.oid), E'\\r', '') as def, has_function_privilege('anon', p.oid, 'execute') as anon, has_function_privilege('authenticated', p.oid, 'execute') as authenticated
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('create_organization_with_owner','provision_default_employees') order by 1`)).rows,
  });
  try {
    const after = await schema(db);
    const people = await count(db, "select 1 from public.digital_employees");
    await db.exec(readFileSync("supabase/rollback/202612180002_default_team.down.sql", "utf8"));
    assert.deepEqual(await schema(db), await schema(before));
    assert.equal(await count(db, "select 1 from public.digital_employees"), people);
    await db.exec(readFileSync(DEFAULT_TEAM, "utf8"));
    assert.deepEqual(await schema(db), after);
  } finally { await before.close(); await db.close(); }
});

test("arquivos da conversa: só quem pediu lê; navegador não grava, não apaga e não fala com o bucket", async () => {
  const { readFileSync } = await import("node:fs");
  const db = await fresh();
  try {
    const conversation = await openChat(db, MEMBER_A);
    const insert = (org: string, storagePath: string) => asUser(db, null, (tx) => tx.query("insert into public.artifacts (id, organization_id, employee_id, conversation_id, created_by, name, kind, size_bytes, storage_path) values (gen_random_uuid(),$1,$2,$3,$4,'r.pdf','pdf',10,$5)", [org, EMP_A, conversation, MEMBER_A, storagePath]), "service_role");
    await insert(ORG_A, `${ORG_A}/um.pdf`);
    await rejects(() => insert(ORG_A, `${ORG_B}/outro.pdf`), /artifacts_path_in_organization/);
    await db.exec("insert into storage.objects (bucket_id, name) values ('artifacts','x')");
    const seen = (user: string | null, table = "public.artifacts") => asUser(db, user, async (tx) => (await tx.query(`select 1 from ${table}`)).rows.length, user ? "authenticated" : "anon");
    assert.equal(await seen(MEMBER_A), 1);
    for (const user of [OWNER_A, OUTSIDER, null]) assert.equal(await seen(user), 0, "nem colega, nem outra empresa, nem anônimo");
    for (const user of [MEMBER_A, null]) assert.equal(await seen(user, "storage.objects"), 0);
    await rejects(() => asUser(db, MEMBER_A, (tx) => tx.query("insert into public.artifacts (id, organization_id, created_by, name, kind, size_bytes, storage_path) values (gen_random_uuid(),$1,$2,'x.pdf','pdf',1,$3)", [ORG_A, MEMBER_A, `${ORG_A}/x.pdf`])), /row-level security/);
    await asUser(db, MEMBER_A, async (tx) => { await tx.query("update public.artifacts set storage_path = $1", [`${ORG_A}/y.pdf`]); await tx.query("delete from public.artifacts"); });
    assert.equal(await count(db, "select 1 from public.artifacts where storage_path = $1", [`${ORG_A}/um.pdf`]), 1);
    // Saiu da empresa: perde o acesso aos arquivos que pediu.
    await db.query("delete from public.organization_members where organization_id = $1 and user_id = $2", [ORG_A, MEMBER_A]);
    assert.equal(await seen(MEMBER_A), 0);
    assert.deepEqual((await db.query("select public from storage.buckets where id = 'artifacts'")).rows, [{ public: false }]);
    await db.exec(readFileSync("supabase/rollback/202612180003_chat_artifacts.down.sql", "utf8"));
    await db.exec(readFileSync("supabase/migrations/202612180003_chat_artifacts.sql", "utf8"));
  } finally { await db.close(); }
});
