import { z } from "zod";
import { requireEngineAccess } from "@/agents/engine/access";
import { engineError } from "@/agents/engine/responses";
import { loadEmployee, toolsFor } from "@/agents/engine/employee-directory";
import { runtimeTool } from "@/agents/runtime/tool-adapter";
import { ExecutionBusyError } from "@/agents/runtime/execute";
import { rateLimit } from "@/lib/rate-limit";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const access = await requireEngineAccess({ write: true });
    if (access.mode !== "connected") return Response.json({ error: "Esta operação exige uma tarefa persistida" }, { status: 409 });
    if (!rateLimit(`runtime:${access.actor}`, 30).allowed) return Response.json({ error: "Limite de execuções atingido" }, { status: 429 });
    const id = z.uuid().parse((await params).id);
    const { data: task, error } = await access.db.from("tasks").select("id,employee_id,created_by,skill_id,skill_version,skill_input").eq("organization_id", access.organizationId).eq("id", id).eq("created_by", access.userId).maybeSingle();
    if (error) throw error;
    if (!task?.skill_id) return Response.json({ error: "Tarefa sem skill executável" }, { status: 409 });
    const employee = await loadEmployee(access, task.employee_id);
    if (!employee?.brain) return Response.json({ error: "Funcionário indisponível" }, { status: 409 });
    const tools = await toolsFor(access, { ...employee, brain: employee.brain }, undefined, { rawRuntimeTools: true });
    const tool = tools.find((item) => item.name === task.skill_id);
    if (!tool) return Response.json({ error: "Skill sem executor autorizado" }, { status: 403 });
    const result = await runtimeTool(access, employee.id, tool, { task: { id, organizationId: access.organizationId, actorId: access.userId, employeeId: employee.id, skillId: task.skill_id, skillVersion: task.skill_version, input: task.skill_input } }).execute(task.skill_input);
    return Response.json({ taskId: id, result }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof ExecutionBusyError) return Response.json({ error: error.message }, { status: 409 });
    return engineError(error);
  }
}
