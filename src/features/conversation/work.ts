/**
 * Trabalho real de um funcionário exibido dentro da conversa (etapa B).
 * Lê o estado ATUAL de tarefas e aprovações (DemoProvider → backend ou workspace local);
 * nada é gravado no histórico e nada é inventado. Função pura, testada em tests/chat-first.test.tsx.
 */
import type { Approval, Task } from "@/types/domain";
import { partSchema, type MessagePart } from "@/features/interactive-ui/contracts";
import type { MessageBlock } from "./blocks";

const FINISHED: Task["status"][] = ["concluída", "cancelada"];

export function employeeWorkBlocks(employeeId: string, tasks: Task[], approvals: Approval[]): MessageBlock[] {
  const pending = approvals.filter((approval) => approval.employeeId === employeeId && approval.status === "pendente");
  const coveredTasks = new Set(pending.map((approval) => approval.taskId));
  const active = tasks.filter((task) => task.employeeId === employeeId && !FINISHED.includes(task.status) && !coveredTasks.has(task.id));

  const approvalBlocks: MessageBlock[] = pending.slice(0, 5).map((approval) => ({
    kind: "approval",
    approvalId: approval.id,
    title: approval.title,
    description: approval.description,
    impact: approval.impact,
    risk: approval.risk,
    status: approval.status,
    amount: approval.amount,
    // E-mails externos têm rascunho, destinatário e envio próprios: decide-se na Central de pendências.
    reviewHref: approval.externalActionId ? `/pendencias?revisar=${encodeURIComponent(approval.id)}` : undefined,
  }));

  const taskBlocks: MessageBlock[] = active.slice(0, 5).map((task) => ({
    kind: "task",
    taskId: task.id,
    title: task.title,
    status: task.status,
    steps: [],
    detail: task.status === "falhou" ? task.result || "A tarefa falhou sem motivo registrado." : undefined,
  }));

  return [...approvalBlocks, ...taskBlocks];
}

/**
 * AIUI I1 (docs/architecture/INTERACTIVE_UI.md): os mesmos blocos, como partes validadas.
 * Cada parte tem id estável (`approval:<id>`, `task:<id>`), então a lista atualiza no lugar.
 * Um bloco que não passa no contrato não some em silêncio nem quebra a conversa:
 * vira `unavailable`, com o caminho para a Central de pendências.
 */
export function employeeWorkParts(employeeId: string, tasks: Task[], approvals: Approval[]): MessagePart[] {
  return employeeWorkBlocks(employeeId, tasks, approvals).map(workPart);
}

function workPart(block: MessageBlock): MessagePart {
  const isApproval = block.kind === "approval";
  const id = isApproval ? `approval:${block.approvalId}` : block.kind === "task" ? `task:${block.taskId}` : block.kind;
  const parsed = partSchema.safeParse({ id, state: "ready", block });
  if (parsed.success) return parsed.data;
  return isApproval
    ? { id, state: "unavailable", kind: "approval", reason: "Não foi possível mostrar esta aprovação na conversa. Decida pela Central de pendências.", href: "/pendencias" }
    : { id, state: "unavailable", kind: block.kind, reason: "Não foi possível mostrar esta tarefa na conversa. Veja a Central de pendências.", href: "/pendencias" };
}

/** Anexos na conversa: só onde há processamento real de documentos hoje. */
export function attachmentSupport(employee: { department: string }, backendEnabled: boolean): true | string {
  if (employee.department !== "Financeiro") return "Anexos por enquanto só na conversa com o Financeiro";
  if (backendEnabled) return "Envio de documentos no modo conectado chega com a Fase 2";
  return true;
}
