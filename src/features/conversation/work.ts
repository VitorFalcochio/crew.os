/**
 * Trabalho real de um funcionário exibido dentro da conversa (etapa B).
 * Lê o estado ATUAL de tarefas e aprovações (DemoProvider → backend ou workspace local);
 * nada é gravado no histórico e nada é inventado. Função pura, testada em tests/chat-first.test.tsx.
 */
import type { Approval, Task } from "@/types/domain";
import { partSchema, type MessagePart } from "@/features/interactive-ui/contracts";
import { employeeWorkspace } from "@/features/shell/navigation";
import type { MessageBlock } from "./blocks";

const FINISHED: Task["status"][] = ["concluída", "cancelada"];

export function employeeWorkBlocks(employeeId: string, tasks: Task[], approvals: Approval[]): MessageBlock[] {
  // E-mail externo tem rascunho, destinatário e envio próprios: a conversa mostra a revisão completa (chat-work.tsx).
  const own = approvals.filter((approval) => approval.employeeId === employeeId && (approval.status === "pendente" || approval.externalActionStatus === "failed" || approval.externalActionStatus === "sending"));
  const pending = own.filter((approval) => !approval.externalActionId);
  const coveredTasks = new Set(own.map((approval) => approval.taskId));
  const active = tasks.filter((task) => task.employeeId === employeeId && !FINISHED.includes(task.status) && !coveredTasks.has(task.id));

  const approvalBlocks: MessageBlock[] = pending.map((approval) => ({
    kind: "approval",
    approvalId: approval.id,
    title: approval.title,
    description: approval.description,
    impact: approval.impact,
    risk: approval.risk,
    status: approval.status,
    amount: approval.amount,
  }));

  const taskBlocks: MessageBlock[] = [...active.filter((task) => task.status === "falhou"), ...active.filter((task) => task.status !== "falhou").slice(0, 5)].map((task) => ({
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
 * vira `unavailable`, com o motivo.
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
    ? { id, state: "unavailable", kind: "approval", reason: "Não foi possível mostrar esta aprovação na conversa. Recarregue a página para tentar de novo." }
    : { id, state: "unavailable", kind: block.kind, reason: "Não foi possível mostrar esta tarefa na conversa. Recarregue a página para tentar de novo." };
}

/** Anexos na conversa: só onde há processamento real de documentos hoje. */
export function attachmentSupport(employee: { department: string; role: string }, _backendEnabled: boolean): true | string {
  void _backendEnabled;
  if (!employeeWorkspace(employee)) return "Anexos por enquanto só na conversa com o Financeiro";
  return true;
}
