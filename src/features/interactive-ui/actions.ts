/**
 * AIUI — registro de ações operacionais. PROTÓTIPO (docs/architecture/INTERACTIVE_UI.md).
 *
 * Um bloco nunca carrega URL, método ou corpo de requisição: só um `ActionRef` (tipo + ids).
 * Este registro traduz cada tipo para uma rota que JÁ existe. Nada aqui faz `fetch`; quem chama
 * é a camada de conversa, e o servidor revalida organização, papel, estado e idempotência.
 */
import type { ActionRef } from "./contracts";

export interface ActionRequest {
  method: "POST" | "PATCH";
  path: string;
  /** Campos que o usuário fornece (decisão, formulário). O servidor descarta o que não reconhece. */
  body?: Record<string, unknown>;
  /** Chave estável: a mesma decisão sobre a mesma entidade nunca é executada duas vezes. */
  idempotencyKey: string;
  /** Papéis que a rota já exige; a UI só usa para esconder o botão, quem decide é o servidor. */
  roles: readonly ("owner" | "admin" | "manager" | "member")[];
  /** Mensagem de confirmação antes de enviar (ações com efeito externo). */
  confirm?: string;
}

const DECIDERS = ["owner", "admin", "manager"] as const;

export type ActionInput =
  | { type: "approval.resolve"; decision: "aprovada" | "recusada" | "ajuste_solicitado"; note?: string }
  | { type: "integration.execute" }
  | { type: "task.delegate"; title: string; description: string; priority: "baixa" | "media" | "alta" | "urgente" }
  | { type: "approval.request"; reason: string }
  | { type: "skill.run"; values: Record<string, string> };

/** Rotas existentes por tipo de ação. Um tipo novo não compila até ganhar a sua. */
export function resolveAction(ref: ActionRef, input: ActionInput): ActionRequest | { error: string } {
  if (ref.type !== input.type) return { error: "ação e dados não correspondem" };
  switch (ref.type) {
    case "approval.resolve": {
      const { decision, note } = input as Extract<ActionInput, { type: "approval.resolve" }>;
      return { method: "PATCH", path: `/api/approvals/${encodeURIComponent(ref.approvalId)}`, body: { status: decision, note }, idempotencyKey: `approval:${ref.approvalId}:${decision}`, roles: DECIDERS };
    }
    case "integration.execute":
      return { method: "POST", path: `/api/integrations/approvals/${encodeURIComponent(ref.approvalId)}/execute`, idempotencyKey: `execute:${ref.approvalId}`, roles: DECIDERS, confirm: "Esta ação altera um sistema externo. Confirmar?" };
    case "task.delegate": {
      const { title, description, priority } = input as Extract<ActionInput, { type: "task.delegate" }>;
      return { method: "POST", path: "/api/tasks", body: { employeeId: ref.employeeId, title, description, priority, requiresApproval: true }, idempotencyKey: `delegate:${ref.employeeId}:${hash(`${title}\n${description}`)}`, roles: ["owner", "admin", "manager", "member"] };
    }
    case "skill.run": {
      const { values } = input as Extract<ActionInput, { type: "skill.run" }>;
      return { method: "POST", path: `/api/employees/${encodeURIComponent(ref.employeeId)}/chat`, body: { skill: { id: ref.skillId, values } }, idempotencyKey: `skill:${ref.skillId}:${hash(JSON.stringify(values))}`, roles: ["owner", "admin", "manager", "member"] };
    }
    case "approval.request":
      // Ainda não existe rota para o usuário pedir aprovação a partir de uma escolha (comparação):
      // fica bloqueado até a Fase 1 criar o caminho pelo Action Gateway.
      return { error: "Pedido de aprovação a partir da conversa depende da Fase 1" };
  }
}

/** Hash curto e estável (FNV-1a) para chaves de idempotência; não é segurança, só deduplicação. */
function hash(value: string) {
  let h = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) { h ^= value.charCodeAt(index); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}
