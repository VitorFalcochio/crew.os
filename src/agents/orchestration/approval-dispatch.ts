/**
 * Despacho de aprovações de tarefa (approvals sem integration_action_id) por action_type.
 *
 * Fase 0: nenhum action_type possui executor real no runtime multi-tenant. Por isso
 * toda retomada termina SEM execução, com motivo explícito — nunca como "enviado" ou
 * "concluído". Quando um executor real existir (Fase 1, via Action Gateway), ele deve
 * ser registrado aqui e produzir evidência (ID externo) antes de concluir a tarefa.
 */
export const NO_EXECUTOR_TASK_STATUS = "aguardando_ferramenta" as const;

export type ApprovalExecutorResolution = {
  actionType: string;
  executable: false;
  code: "EXECUTOR_UNAVAILABLE" | "UNKNOWN_ACTION_TYPE";
  activityTitle: string;
  reason: string;
};

const knownWithoutExecutor: Record<string, { activityTitle: string; reason: string }> = {
  send_collection: {
    activityTitle: "Cobranças aprovadas, mas não enviadas",
    reason: "A aprovação foi registrada, mas nenhuma integração de e-mail executável está conectada ao runtime. Nenhuma cobrança foi enviada.",
  },
};

export function approvalExecutorFor(actionType: string): ApprovalExecutorResolution {
  const known = knownWithoutExecutor[actionType];
  if (known) return { actionType, executable: false, code: "EXECUTOR_UNAVAILABLE", ...known };
  return {
    actionType,
    executable: false,
    code: "UNKNOWN_ACTION_TYPE",
    activityTitle: "Ação aprovada sem executor",
    reason: `Não existe executor para a ação "${actionType || "desconhecida"}". Nada foi executado.`,
  };
}
