import { ToolDelivery, ToolInputError, type ChatTool, type ToolProgress } from "../engine/contracts";
import { resolveRuntimeSkill, validateSkillOutput } from "./registry";

export interface RuntimeTask {
  id: string; organizationId: string; employeeId: string; actorId: string;
  skillId: string; skillVersion: string; input: unknown;
}
export interface ExecutionClaim { id: string; token: string; correlationId: string }
export type RuntimeErrorCode = "TOOL_UNAVAILABLE" | "EXECUTION_FAILED";
export interface ExecutionFailure { code: RuntimeErrorCode; retryable: false; message: string }
export interface ExecutionStore {
  claim(task: RuntimeTask, origin: "chat" | "worker"): Promise<ExecutionClaim | null>;
  authorize(task: RuntimeTask): Promise<void>;
  finish(task: RuntimeTask, claim: ExecutionClaim, result: { status: "succeeded" | "failed"; output?: unknown; errorCode?: RuntimeErrorCode; tools: string[]; durationMs: number }): Promise<void>;
}
export class ExecutionBusyError extends ToolInputError {}

/** Both entry points use this function. A proposal, plan or SSE completion cannot finalize a task. */
export async function executeRuntimeTask(store: ExecutionStore, task: RuntimeTask, origin: "chat" | "worker", loadTool: () => Promise<ChatTool | undefined>, progress: ToolProgress) {
  const definition = resolveRuntimeSkill(task.skillId, task.skillVersion);
  const input = definition.input.parse(task.input);
  await store.authorize(task);
  const claim = await store.claim(task, origin);
  if (!claim) throw new ExecutionBusyError("Esta tarefa já possui uma execução. Aguarde o resultado; ela não foi executada novamente.");
  const started = Date.now();
  const tools: string[] = [];
  try {
    await store.authorize(task);
    const tool = await loadTool();
    if (!tool || tool.name !== definition.id) throw new ToolInputError("Ferramenta indisponível ou sem permissão");
    tools.push(tool.name);
    const result = await tool.execute(tool.schema.parse(input), { ...progress, execution: { taskId: task.id, executionId: claim.id, correlationId: claim.correlationId } });
    if (!(result instanceof ToolDelivery) || result.state !== "done" || result.approvals.length) throw new ToolInputError("A ferramenta não produziu uma entrega operacional concluída");
    const output = validateSkillOutput(task.skillId, task.skillVersion, result.input.output);
    await store.authorize(task);
    await store.finish(task, claim, { status: "succeeded", output, tools, durationMs: Date.now() - started });
    return result;
  } catch (error) {
    // If success persistence was uncertain, finishing again cannot overwrite a terminal result.
    await store.finish(task, claim, { status: "failed", errorCode: error instanceof ToolInputError ? "TOOL_UNAVAILABLE" : "EXECUTION_FAILED", tools, durationMs: Date.now() - started });
    throw error;
  }
}
