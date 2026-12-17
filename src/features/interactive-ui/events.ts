/**
 * AIUI — atualização progressiva por eventos REAIS do runtime. PROTÓTIPO (docs/architecture/INTERACTIVE_UI.md).
 *
 * Os eventos espelham o que o runtime já grava (tasks, task_steps, approvals, integration_actions,
 * integrations). Na Fase 1 eles chegarão por um canal por organização (SSE ou Supabase Realtime);
 * aqui só existe o redutor puro que aplica um evento às partes de uma mensagem.
 *
 * Regras:
 * - Um evento só ALTERA blocos que já referenciam a mesma entidade (taskId, approvalId, provider).
 * - Evidência só nasce de `action.succeeded` com `externalId`; ação simulada é rotulada como simulada.
 * - `task.status` = "concluída" sem evidência é recusado: nem o modelo nem a UI concluem tarefa sozinhos.
 */
import { z } from "zod";
import type { MessagePart } from "./contracts";

const id = z.string().trim().min(1).max(120);

export const runtimeEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("task.status"), seq: z.number().int().nonnegative(), taskId: id, status: z.enum(["recebida", "planejando", "executando", "aguardando ferramenta", "aguardando aprovação", "concluída", "falhou", "cancelada"]), detail: z.string().max(2_000).optional(), evidence: z.array(z.object({ actionId: id, externalId: id })).max(20).default([]) }),
  z.object({ type: z.literal("task.step"), seq: z.number().int().nonnegative(), taskId: id, order: z.number().int().nonnegative(), label: z.string().trim().min(1).max(160), state: z.enum(["done", "current", "pending", "failed"]) }),
  z.object({ type: z.literal("approval.resolved"), seq: z.number().int().nonnegative(), approvalId: id, status: z.enum(["aprovada", "recusada", "ajuste solicitado"]) }),
  z.object({ type: z.literal("action.succeeded"), seq: z.number().int().nonnegative(), taskId: id, actionId: id, capability: z.string().max(120), provider: z.string().max(60), externalId: id, simulated: z.boolean() }),
  z.object({ type: z.literal("integration.status"), seq: z.number().int().nonnegative(), provider: z.string().max(60), status: z.enum(["connected", "disconnected", "expired", "error", "requires_reauth"]) }),
]);
export type RuntimeEvent = z.infer<typeof runtimeEventSchema>;

export interface ApplyResult {
  parts: MessagePart[];
  /** "applied", "ignored" (nada a atualizar ou evento repetido) ou "refused" (violaria uma regra). */
  outcome: "applied" | "ignored" | "refused";
  reason?: string;
}

/**
 * Aplica um evento. Idempotente: guarde o último `seq` por mensagem e reaplicar o mesmo evento
 * não muda nada. Nunca cria tarefa, aprovação ou métrica a partir de um evento.
 */
export function applyRuntimeEvent(parts: MessagePart[], raw: unknown, lastSeq = -1): ApplyResult & { seq: number } {
  const parsed = runtimeEventSchema.safeParse(raw);
  if (!parsed.success) return { parts, outcome: "refused", reason: "evento inválido", seq: lastSeq };
  const event = parsed.data;
  if (event.seq <= lastSeq) return { parts, outcome: "ignored", reason: "evento já aplicado", seq: lastSeq };

  let touched = false;
  const update = (fn: (part: MessagePart) => MessagePart | null) => parts.map((part) => {
    const next = fn(part);
    if (next && next !== part) { touched = true; return next; }
    return part;
  });

  switch (event.type) {
    case "task.status": {
      if (event.status === "concluída" && event.evidence.length === 0) return { parts, outcome: "refused", reason: "tarefa concluída sem evidência do runtime", seq: event.seq };
      const next = update((part) => part.state === "ready" && part.block.kind === "task" && part.block.taskId === event.taskId
        ? { ...part, block: { ...part.block, status: event.status, detail: event.detail ?? part.block.detail } }
        : null);
      return { parts: next, outcome: touched ? "applied" : "ignored", seq: event.seq };
    }
    case "task.step": {
      const next = update((part) => {
        if (part.state !== "ready" || part.block.kind !== "task" || part.block.taskId !== event.taskId) return null;
        const steps = [...part.block.steps];
        steps[event.order] = { label: event.label, state: event.state };
        return { ...part, block: { ...part.block, steps: steps.filter(Boolean) } };
      });
      return { parts: next, outcome: touched ? "applied" : "ignored", seq: event.seq };
    }
    case "approval.resolved": {
      const next = update((part) => part.state === "ready" && part.block.kind === "approval" && part.block.approvalId === event.approvalId
        ? { ...part, block: { ...part.block, status: event.status } }
        : null);
      return { parts: next, outcome: touched ? "applied" : "ignored", seq: event.seq };
    }
    case "action.succeeded": {
      // Só acrescenta evidência à mensagem que já mostra a tarefa da ação.
      const hasTask = parts.some((part) => part.state === "ready" && part.block.kind === "task" && part.block.taskId === event.taskId);
      if (!hasTask) return { parts, outcome: "ignored", seq: event.seq };
      const item = {
        label: event.simulated ? `${event.provider} (simulado)` : event.provider,
        detail: event.simulated ? `${event.capability} simulada; nenhum sistema externo foi alterado` : `${event.capability} · registro ${event.externalId}`,
      };
      const existing = parts.findIndex((part) => part.state === "ready" && part.block.kind === "evidence");
      if (existing >= 0) {
        const part = parts[existing] as Extract<MessagePart, { state: "ready" }> & { block: { kind: "evidence" } };
        if (part.block.items.some((entry) => entry.detail === item.detail)) return { parts, outcome: "ignored", seq: event.seq };
        const next = [...parts];
        next[existing] = { ...part, block: { ...part.block, items: [...part.block.items, item] } };
        return { parts: next, outcome: "applied", seq: event.seq };
      }
      return { parts: [...parts, { id: `evidence-${event.actionId}`, state: "ready", block: { kind: "evidence", items: [item] } }], outcome: "applied", seq: event.seq };
    }
    case "integration.status": {
      const next = update((part) => part.state === "ready" && part.block.kind === "integration" && part.block.provider === event.provider
        ? { ...part, block: { ...part.block, status: event.status } }
        : null);
      return { parts: next, outcome: touched ? "applied" : "ignored", seq: event.seq };
    }
  }
}
