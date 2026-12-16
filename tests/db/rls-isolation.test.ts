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
    await rejects(() => asUser(db, OWNER_A, (tx) => tx.query(`insert into public.tasks (organization_id, employee_id, title, description, priority, created_by) values ($1,$2,'x','invasão','alta',$3)`, [ORG_B, EMP_B, OWNER_A])), /row-level security/);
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
    assert.equal(await count(db, "select 1 from public.employee_templates"), 5);
    assert.equal(await count(db, "select 1 from public.organizations"), 0, "catálogo não cria tenant");
    await db.exec(`insert into auth.users (id, email) values ('30000000-0000-0000-0000-000000000001','demo@crew.test')`);
    await db.exec(readFileSync("supabase/seed/demo.sql", "utf8"));
    assert.equal(await count(db, "select 1 from public.organizations where slug = 'construtora-alpha'"), 1);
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
  const db = await createMigratedDatabase();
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
