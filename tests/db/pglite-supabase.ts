/**
 * Banco Postgres real (PGlite/WASM) com um "shim" mínimo do Supabase para executar as
 * migrations do repositório e testar RLS e funções SQL sem Docker.
 *
 * Shim: papéis anon/authenticated/service_role, schema auth com auth.users e auth.uid()
 * lendo request.jwt.claim.sub (como o PostgREST faz), e os grants padrão do Supabase.
 * Limitações: não é o Supabase completo (sem PostgREST, GoTrue, Storage, Realtime);
 * a versão do Postgres do PGlite pode diferir da do projeto Supabase.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const MIGRATIONS_DIR = path.join(process.cwd(), "supabase", "migrations");

const SHIM = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb not null default '{}', created_at timestamptz not null default now());
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
`;

const SUPABASE_DEFAULT_GRANTS = `
grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
`;

export function migrationFiles() {
  return readdirSync(MIGRATIONS_DIR).filter((name) => name.endsWith(".sql")).sort();
}

export async function createMigratedDatabase(options: { upTo?: string } = {}) {
  const db = await PGlite.create({ extensions: { pgcrypto } });
  await db.exec(SHIM);
  for (const file of migrationFiles()) {
    if (options.upTo && file > options.upTo) break;
    try {
      await db.exec(readFileSync(path.join(MIGRATIONS_DIR, file), "utf8"));
    } catch (error) {
      throw new Error(`Falha ao aplicar ${file}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  await db.exec(SUPABASE_DEFAULT_GRANTS);
  return db;
}

/** Executa fn como um usuário autenticado (RLS ativa), dentro de uma transação revertida ao final se rollback=true. */
export async function asUser<T>(db: PGlite, userId: string | null, fn: (tx: Pick<PGlite, "query" | "exec">) => Promise<T>, role: "authenticated" | "anon" | "service_role" = "authenticated"): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role ${role}`);
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId ?? ""]);
    return fn(tx);
  });
}
