import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInThisContext } from "node:vm";
import ts from "typescript";
import { canOperateOrganization } from "../src/lib/auth/roles";
import { FakeSupabase } from "./fixtures/fake-supabase";

// Load the actual handlers with only IO dependencies replaced. No network, OCR or provider calls.
const realRequire = createRequire(import.meta.url);
function load(file: string, dependencies: Record<string, unknown>): Record<string, any> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const output = ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const loadedModule = { exports: {} };
  const requireDependency = (id: string) => {
    if (id in dependencies) return dependencies[id];
    if (id === "server-only") return {};
    if (id.startsWith("@/")) return {};
    return realRequire(id);
  };
  runInThisContext(`(function(require,module,exports){${output}\n})`, { filename: file })(requireDependency, loadedModule, loadedModule.exports);
  return loadedModule.exports;
}

function access(role: unknown = "viewer", selected = "tenant-a", user = "user-a") {
  const db = new FakeSupabase().seed("organization_members", [
    { organization_id: "tenant-a", user_id: "user-a", role },
    { organization_id: "tenant-b", user_id: "user-b", role: "owner" },
  ]);
  const client = Object.assign(db, { auth: { getUser: async () => ({ data: { user: { id: user } }, error: null }) } });
  const session = load("src/lib/auth/session.ts", {
    "next/headers": { cookies: async () => ({ get: () => ({ value: selected }) }) },
    "@/lib/supabase/server": { createClient: async () => client },
    "./roles": { canOperateOrganization },
  });
  return { session, db };
}

test("autorização: matriz compartilhada nega viewer, papéis desconhecidos e valores inválidos", async () => {
  for (const role of ["owner", "admin", "manager", "member"]) {
    assert.equal(canOperateOrganization(role), true);
    assert.equal((await access(role).session.requireOrganizationWrite()).organizationId, "tenant-a");
  }
  for (const role of ["viewer", "administrator", "", null, {}, 1]) {
    assert.equal(canOperateOrganization(role), false);
    const { session } = access(role);
    await assert.rejects(session.requireOrganizationWrite(), session.OrganizationAccessError);
  }
});

test("autorização: cookie de outra organização não concede associação", async () => {
  const { session } = access("owner", "tenant-b");
  await assert.rejects(session.requireOrganizationWrite(), session.OrganizationAccessError);
});

for (const route of ["tasks", "events", "integrations/actions", "integrations/mock/gmail/events", "financial/documents", "chat/coordinator"]) {
  test(`API ${route}: viewer é recusado antes de ler o corpo, criar admin ou executar`, async () => {
    const { session } = access();
    let privilegedCalls = 0;
    const privileged = () => { privilegedCalls += 1; throw new Error("Operação privilegiada indevida"); };
    const respond = (error: Error) => Response.json({ error: error.message }, { status: error instanceof session.OrganizationAccessError ? 403 : 500 });
    const { POST } = load(`src/app/api/${route}/route.ts`, {
      "@/lib/auth/session": session,
      "@/lib/api/responses": { apiError: respond },
      "@/agents/engine/responses": { engineError: respond },
      "@/agents/engine/access": { requireEngineAccess: async (options: { write: boolean }) => { assert.equal(options.write, true); return session.requireOrganizationWrite(); } },
      "@/lib/supabase/admin": { createAdminClient: privileged },
      "@/integrations/providers/mock-mode": { isMockIntegrationEnabled: () => true },
      "@/lib/rate-limit": { rateLimit: privileged },
    });
    const response = await POST({ json: privileged, formData: privileged });
    assert.equal(response.status, 403);
    assert.equal(privilegedCalls, 0);
  });
}

test("engine: viewer é recusado antes da criação do cliente administrativo", async () => {
  const { session } = access();
  let adminCalls = 0;
  const engine = load("src/agents/engine/access.ts", {
    "../providers/errors": {},
    "./usage-recorder": {},
    "@/lib/auth/session": session,
    "@/lib/auth/roles": { canOperateOrganization },
    "@/lib/supabase/config": { isSupabaseConfigured: () => true },
    "@/lib/supabase/admin": { createAdminClient: () => { adminCalls += 1; } },
  });
  await assert.rejects(engine.requireEngineAccess({ write: true }), session.OrganizationAccessError);
  assert.equal(adminCalls, 0);
});

test("API Coordinator: funcionário de outro tenant é recusado antes de chamar o modelo", async () => {
  let providerCalls = 0;
  const { POST } = load("src/app/api/chat/coordinator/route.ts", {
    "@/agents/engine/access": { requireEngineAccess: async () => ({ mode: "connected", actor: "A", organizationId: "tenant-a" }) },
    "@/agents/engine/employee-directory": { loadEmployee: async () => undefined },
    "@/agents/providers/provider-registry": { isAIConfigured: () => { providerCalls++; return true; } },
    "@/lib/rate-limit": { rateLimit: () => ({ allowed: true }) },
  });
  const response = await POST(new Request("http://localhost/api/chat/coordinator", { method: "POST", body: JSON.stringify({ message: "Ajuda", teamIds: ["foreign"] }) }));
  assert.equal(response.status, 403); assert.equal(providerCalls, 0);
});
