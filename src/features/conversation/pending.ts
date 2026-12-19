/**
 * Pendências: o que depende do gestor. Aparece na conversa (components/conversation/chat-work.tsx).
 * Só estados reais: aprovações pendentes (e e-mails externos já aprovados que falharam ou estão
 * sendo enviados), tarefas com falha e integrações que pedem ação.
 * Função pura, testada em tests/chat-first.test.tsx.
 */
import type { Approval, Integration, Task } from "@/types/domain";

const EMAIL_ATTENTION = ["failed", "sending"];
const ATTENTION: NonNullable<Integration["status"]>[] = ["expired", "error", "requires_reauth"];

export const INTEGRATION_STATUS_LABEL: Record<string, string> = {
  expired: "Conexão expirada",
  error: "Erro na conexão",
  requires_reauth: "Precisa reconectar",
};

export function buildPending(input: { approvals: Approval[]; tasks: Task[]; integrations: Integration[] }) {
  const approvals = input.approvals.filter((approval) => approval.status === "pendente" || EMAIL_ATTENTION.includes(approval.externalActionStatus ?? ""));
  const failed = input.tasks.filter((task) => task.status === "falhou");
  const integrations = input.integrations.filter((integration) => integration.status && ATTENTION.includes(integration.status));
  return { approvals, failed, integrations, total: approvals.length + failed.length + integrations.length };
}
