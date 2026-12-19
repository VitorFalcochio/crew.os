/**
 * Atividade: uma etapa que o servidor realmente executou durante um pedido. Nasce no motor, quando a
 * ferramenta começa, e muda de estado quando ela termina. A tela só mostra o que chegou; não existe
 * atividade criada no navegador.
 */
import { z } from "zod";

export const activitySchema = z.object({
  id: z.string().min(1).max(80),
  label: z.string().min(1).max(120),
  /** `waiting`: terminou a parte dela e agora depende de uma decisão do gestor. */
  state: z.enum(["running", "done", "error", "waiting"]),
  /** Detalhe técnico, mostrado ao expandir. */
  detail: z.string().max(400).optional(),
  ms: z.number().nonnegative().optional(),
});
export type ChatActivity = z.infer<typeof activitySchema>;

/** Mesma atividade (mesmo id) é atualizada no lugar. */
export function upsertActivity(list: ChatActivity[], next: ChatActivity): ChatActivity[] {
  return list.some((item) => item.id === next.id) ? list.map((item) => item.id === next.id ? next : item) : [...list, next];
}

/** Atividade que ficou em "running" porque a resposta foi interrompida não terminou: é um erro. */
export const settleActivities = (list: ChatActivity[]) => list.map((item) => item.state === "running" ? { ...item, state: "error" as const, detail: "Interrompida antes de terminar." } : item);

/** Lê `messages.metadata.activities`; o que não valida é descartado. */
export function readActivities(value: unknown): ChatActivity[] {
  return Array.isArray(value) ? value.flatMap((item) => { const parsed = activitySchema.safeParse(item); return parsed.success ? [parsed.data] : []; }) : [];
}

export function summarizeActivities(list: ChatActivity[]): { state: ChatActivity["state"]; label: string } {
  const running = [...list].reverse().find((item) => item.state === "running");
  if (running) return { state: "running", label: running.label };
  const failed = list.filter((item) => item.state === "error").length;
  if (failed) return { state: "error", label: failed === 1 ? "1 atividade não foi concluída" : `${failed} atividades não foram concluídas` };
  if (list.some((item) => item.state === "waiting")) return { state: "waiting", label: "Aguardando a sua autorização" };
  return { state: "done", label: list.length === 1 ? "Atividade concluída" : `${list.length} atividades concluídas` };
}
