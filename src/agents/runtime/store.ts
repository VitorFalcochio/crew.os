import "server-only";
import type { EngineAccess } from "../engine/access";
import { canOperateOrganization } from "@/lib/auth/roles";
import type { ExecutionClaim, ExecutionStore, RuntimeTask } from "./execute";
import { resolveRuntimeSkill } from "./registry";

export class SupabaseExecutionStore implements ExecutionStore {
  constructor(private readonly access: Extract<EngineAccess, { mode: "connected" }>) {}
  async authorize(task: RuntimeTask) {
    const { admin, organizationId, userId } = this.access;
    if (task.organizationId !== organizationId || task.actorId !== userId) throw new Error("Runtime principal mismatch");
    const definition = resolveRuntimeSkill(task.skillId, task.skillVersion);
    const [member, employee, permissions] = await Promise.all([
      admin.from("organization_members").select("role").eq("organization_id", organizationId).eq("user_id", userId).maybeSingle(),
      admin.from("digital_employees").select("configuration").eq("organization_id", organizationId).eq("id", task.employeeId).maybeSingle(),
      admin.from("employee_permissions").select("capability,allowed").eq("organization_id", organizationId).eq("employee_id", task.employeeId).in("capability", [...definition.capabilities]),
    ]);
    for (const result of [member, employee, permissions]) if (result.error) throw result.error;
    if (!canOperateOrganization(member.data?.role) || employee.data?.configuration?.brainKey !== definition.brainKey || permissions.data?.some((row) => row.allowed === false)) throw new Error("Runtime permission denied");
  }
  async claim(task: RuntimeTask, origin: "chat" | "worker"): Promise<ExecutionClaim | null> {
    const { data, error } = await this.access.admin.rpc("claim_skill_execution", { p_organization: task.organizationId, p_task: task.id, p_actor: task.actorId, p_origin: origin });
    if (error) throw error;
    const row = data?.[0];
    return row ? { id: row.id, token: row.owner_token, correlationId: row.correlation_id } : null;
  }
  async finish(task: RuntimeTask, claim: ExecutionClaim, result: Parameters<ExecutionStore["finish"]>[2]) {
    const { error } = await this.access.admin.rpc("finish_skill_execution", {
      p_organization: task.organizationId, p_execution: claim.id, p_token: claim.token, p_status: result.status,
      p_output: result.output ?? null, p_error: result.errorCode ?? null, p_tools: result.tools,
    });
    if (error) throw error;
  }
}

/** Development only. Connected execution ownership always lives in PostgreSQL. */
export class LocalExecutionStore implements ExecutionStore {
  private readonly executions = new Map<string, { task: string; claim: ExecutionClaim; status: string }>();
  async authorize() {}
  async claim(task: RuntimeTask): Promise<ExecutionClaim | null> {
    if (this.executions.has(task.id)) return null;
    const claim = { id: crypto.randomUUID(), token: crypto.randomUUID(), correlationId: crypto.randomUUID() };
    this.executions.set(task.id, { task: JSON.stringify(task), claim, status: "running" });
    return claim;
  }
  async finish(task: RuntimeTask, claim: ExecutionClaim, result: Parameters<ExecutionStore["finish"]>[2]) {
    const entry = this.executions.get(task.id);
    if (!entry || entry.status !== "running" || entry.claim.token !== claim.token || entry.task !== JSON.stringify(task)) throw new Error("Execution ownership lost");
    entry.status = result.status;
  }
}
