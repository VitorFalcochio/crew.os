import "server-only";
import type { EngineAccess } from "../engine/access";
import type { ChatTool } from "../engine/contracts";
import { executeRuntimeTask, type RuntimeTask } from "./execute";
import { resolveRuntimeSkill, runtimeSkills } from "./registry";
import { LocalExecutionStore, SupabaseExecutionStore } from "./store";

export function runtimeTool(access: EngineAccess, employeeId: string, tool: ChatTool, options: { task?: RuntimeTask; origin?: "chat" | "worker" } = {}): ChatTool {
  const definition = runtimeSkills.find((skill) => skill.id === tool.name);
  if (!definition) return tool;
  return { ...tool, async execute(input, progress) {
    const binding = options.task ?? {
      id: crypto.randomUUID(), organizationId: access.mode === "connected" ? access.organizationId : "local",
      actorId: access.mode === "connected" ? access.userId : access.actor, employeeId,
      skillId: definition.id, skillVersion: definition.version, input,
    };
    resolveRuntimeSkill(binding.skillId, binding.skillVersion).input.parse(binding.input);
    const store = access.mode === "connected" ? new SupabaseExecutionStore(access) : new LocalExecutionStore();
    await store.authorize(binding);
    if (!options.task && access.mode === "connected") {
      const { error } = await access.db.from("tasks").insert({ id: binding.id, organization_id: binding.organizationId, employee_id: employeeId, created_by: access.userId,
        title: tool.label, description: `Habilidade operacional: ${binding.skillId}`, priority: "media", requires_approval: false,
        skill_id: binding.skillId, skill_version: binding.skillVersion, skill_input: binding.input });
      if (error) throw error;
    }
    return executeRuntimeTask(store, binding, options.origin ?? "chat", async () => tool, progress ?? { step: async (_label, run) => run() });
  } };
}
