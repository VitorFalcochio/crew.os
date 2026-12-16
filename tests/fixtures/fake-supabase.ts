/**
 * Cliente Supabase em memória, mínimo, para testar o ContinuousWorker real.
 * Suporta: select/insert/update/upsert + eq/in/lte/order/limit + single/maybeSingle.
 * NÃO simula RLS, triggers nem funções SQL — esses comportamentos são cobertos
 * (estaticamente) em tests/phase0-migration.test.ts e exigem Supabase real para
 * validação de ponta a ponta.
 */
type Row = Record<string, unknown>;
type Filter = (row: Row) => boolean;

export class FakeSupabase {
  readonly tables = new Map<string, Row[]>();
  private sequence = 0;

  table(name: string) {
    if (!this.tables.has(name)) this.tables.set(name, []);
    return this.tables.get(name)!;
  }

  seed(name: string, rows: Row[]) { this.table(name).push(...rows.map((row) => ({ ...row }))); return this; }

  nextId() { this.sequence += 1; return `00000000-0000-4000-8000-${String(this.sequence).padStart(12, "0")}`; }

  from(name: string) { return new FakeQuery(this, name); }
}

class FakeQuery implements PromiseLike<{ data: unknown; error: unknown }> {
  private filters: Filter[] = [];
  private operation: "select" | "insert" | "update" | "upsert" = "select";
  private values: Row[] = [];
  private changes: Row = {};
  private conflictKeys: string[] = [];
  private returnRows = false;
  private mode: "many" | "single" | "maybe" = "many";

  constructor(private readonly db: FakeSupabase, private readonly name: string) {}

  select() { this.returnRows = true; return this; }
  insert(values: Row | Row[]) { this.operation = "insert"; this.values = Array.isArray(values) ? values : [values]; return this; }
  upsert(values: Row | Row[], options?: { onConflict?: string }) { this.operation = "upsert"; this.values = Array.isArray(values) ? values : [values]; this.conflictKeys = options?.onConflict?.split(",") ?? ["id"]; return this; }
  update(changes: Row) { this.operation = "update"; this.changes = changes; return this; }
  eq(column: string, value: unknown) { this.filters.push((row) => row[column] === value); return this; }
  in(column: string, values: unknown[]) { this.filters.push((row) => values.includes(row[column])); return this; }
  lte(column: string, value: unknown) { this.filters.push((row) => String(row[column]) <= String(value)); return this; }
  order() { return this; }
  limit() { return this; }
  single() { this.mode = "single"; return this; }
  maybeSingle() { this.mode = "maybe"; return this; }

  private execute(): { data: unknown; error: unknown } {
    const rows = this.db.table(this.name);
    let affected: Row[] = [];
    if (this.operation === "select") affected = rows.filter((row) => this.filters.every((filter) => filter(row)));
    if (this.operation === "insert") {
      affected = this.values.map((value) => ({ id: this.db.nextId(), ...value }));
      rows.push(...affected);
    }
    if (this.operation === "upsert") {
      affected = this.values.map((value) => {
        const existing = rows.find((row) => this.conflictKeys.every((key) => row[key] === value[key]));
        if (existing) { Object.assign(existing, value); return existing; }
        const created = { id: this.db.nextId(), ...value }; rows.push(created); return created;
      });
    }
    if (this.operation === "update") {
      affected = rows.filter((row) => this.filters.every((filter) => filter(row)));
      for (const row of affected) Object.assign(row, Object.fromEntries(Object.entries(this.changes).filter(([, value]) => value !== undefined)));
    }
    const copy = affected.map((row) => ({ ...row }));
    if (this.mode === "single") return copy.length === 1 ? { data: copy[0], error: null } : { data: null, error: { message: `expected 1 row, got ${copy.length}` } };
    if (this.mode === "maybe") return { data: copy[0] ?? null, error: null };
    return { data: this.operation === "select" || this.returnRows ? copy : null, error: null };
  }

  then<TResult1 = { data: unknown; error: unknown }, TResult2 = never>(onfulfilled?: ((value: { data: unknown; error: unknown }) => TResult1 | PromiseLike<TResult1>) | null, onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null) {
    return Promise.resolve().then(() => this.execute()).then(onfulfilled, onrejected);
  }
}

export class FakeQueue {
  readonly events: Array<{ type: "succeed" | "waitForApproval" | "fail"; jobId: string; retryable?: boolean; message?: string }> = [];
  async succeed(jobId: string) { this.events.push({ type: "succeed", jobId }); }
  async waitForApproval(jobId: string) { this.events.push({ type: "waitForApproval", jobId }); }
  async fail(job: { id: string }, error: unknown, retryable = true) { this.events.push({ type: "fail", jobId: job.id, retryable, message: error instanceof Error ? error.message : String(error) }); }
}
