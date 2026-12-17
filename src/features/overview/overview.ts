import type { Activity, Approval, Employee, Task, TaskStatus } from "@/types/domain";

/** Status de tarefa que contam como "em andamento" (antes de concluir, falhar ou esperar decisão). */
export const IN_PROGRESS_STATUSES: readonly TaskStatus[] = ["recebida", "planejando", "executando", "aguardando ferramenta"];

export interface OverviewInput { employees: Employee[]; tasks: Task[]; approvals: Approval[]; activities: Activity[] }

/**
 * Indicadores da visão geral. Só contagens diretas dos registros carregados: nenhuma estimativa,
 * tendência ou meta. Quando um número não existe nos dados, ele não aparece.
 */
export function buildOverview({ employees, tasks, approvals, activities }: OverviewInput) {
  const hired = employees.filter((employee) => employee.hired);
  const inProgress = tasks.filter((task) => IN_PROGRESS_STATUSES.includes(task.status));
  const pendingApprovals = approvals.filter((approval) => approval.status === "pendente");
  return {
    hired,
    workingNow: hired.filter((employee) => employee.status === "trabalhando").length,
    inProgress,
    waitingDecision: tasks.filter((task) => task.status === "aguardando aprovação").length,
    pendingApprovals,
    completed: tasks.filter((task) => task.status === "concluída").length,
    failed: tasks.filter((task) => task.status === "falhou").length,
    recentActivities: activities.slice(0, 6),
  };
}

/** Saudação pela hora local. */
export function greetingFor(hour: number) {
  if (hour >= 5 && hour < 12) return "Bom dia";
  if (hour >= 12 && hour < 18) return "Boa tarde";
  return "Boa noite";
}

export function plural(count: number, singular: string, pluralForm: string) {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}
