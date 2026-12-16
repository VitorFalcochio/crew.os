import { moneyFailureMessage, parseFirstMoney, readPath } from "@/lib/money";
import type { AutonomyLevel, AutonomyPolicy, Capability, JsonObject } from "./types";

export type AutonomyDecision = {
  level: AutonomyLevel;
  /** A ação não pode ser executada nem com aprovação (ex.: observe_only em ação crítica). */
  blocked: boolean;
  requiresApproval: boolean;
  reason: string;
};

type AmountRead = { ok: true; value: number } | { ok: false; reason: string };

function amountFrom(payload: JsonObject, amountPath?: string): AmountRead {
  const parsed = amountPath ? parseFirstMoney(readPath(payload, amountPath)) : parseFirstMoney(payload.amount, payload.total);
  if (!parsed.ok) return { ok: false, reason: moneyFailureMessage[parsed.reason] };
  if (parsed.value <= 0) return { ok: false, reason: "valor deve ser positivo" };
  return parsed;
}

export function decideAutonomy(input: { capability: Capability; payload: JsonObject; policies: AutonomyPolicy[]; critical: boolean; amountPath?: string }): AutonomyDecision {
  const sorted = input.policies
    .filter((policy) => policy.active !== false && (policy.capability === "*" || policy.capability === input.capability))
    .sort((a, b) => Number(Boolean(b.employeeId)) - Number(Boolean(a.employeeId)) || Number(b.capability !== "*") - Number(a.capability !== "*"));
  const policy = sorted[0];
  if (!policy) return { level: input.critical ? "approval_required" : "automatic", blocked: false, requiresApproval: input.critical, reason: input.critical ? "Ação crítica sem política explícita" : "Ação de leitura com política segura padrão" };

  if (policy.level === "observe_only" || policy.level === "suggest") {
    // Observar/sugerir permite leitura; qualquer ação crítica (escrita, envio, pagamento) é bloqueada.
    if (!input.critical) return { level: policy.level, blocked: false, requiresApproval: false, reason: `Leitura permitida pela política ${policy.level}` };
    return { level: policy.level, blocked: true, requiresApproval: false, reason: `Política ${policy.level} não permite executar ações críticas` };
  }
  if (policy.level === "approval_required") return { level: policy.level, blocked: false, requiresApproval: true, reason: "Política approval_required" };

  if (policy.level === "automatic_with_limits") {
    const limit = policy.limits?.amount;
    if (typeof limit !== "number" || !Number.isFinite(limit) || limit < 0) return { level: policy.level, blocked: false, requiresApproval: true, reason: "Política com limite sem valor máximo válido" };
    const amount = amountFrom(input.payload, input.amountPath);
    if (!amount.ok) return { level: policy.level, blocked: false, requiresApproval: true, reason: `Revisão humana necessária: ${amount.reason}` };
    if (amount.value > limit) return { level: policy.level, blocked: false, requiresApproval: true, reason: `Valor acima do limite automático de ${limit}` };
    return { level: policy.level, blocked: false, requiresApproval: false, reason: "Dentro do limite automático" };
  }

  return { level: policy.level, blocked: false, requiresApproval: false, reason: "Permitido pela política de autonomia" };
}
