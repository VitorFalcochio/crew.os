/**
 * Parser monetário único da plataforma.
 *
 * Regra central: nunca adivinhar. Um valor ausente, inválido ou ambíguo é
 * devolvido como falha com motivo — quem chama decide (bloquear, pedir
 * revisão humana ou exigir aprovação). Nunca converte falha em 0.
 *
 * Formatos aceitos (com ou sem "R$", espaços e sinal negativo):
 *   1250 · 1250.5 · 1250.50 · 1250,50 · 1.250,50 · 1.250.000 · 1,250.50 · 1,250,000
 * Ambíguos (rejeitados): "1.250" e "1,250" — mil ou um vírgula vinte e cinco?
 */
export type MoneyParseFailure = "missing" | "invalid" | "ambiguous" | "non_finite";
export type MoneyParseResult = { ok: true; value: number } | { ok: false; reason: MoneyParseFailure };

const failure = (reason: MoneyParseFailure): MoneyParseResult => ({ ok: false, reason });

export function parseMoney(raw: unknown): MoneyParseResult {
  if (raw === null || raw === undefined) return failure("missing");
  if (typeof raw === "number") return Number.isFinite(raw) ? { ok: true, value: raw } : failure("non_finite");
  if (typeof raw !== "string") return failure("invalid");

  const compact = raw.replace(/R\$/gi, "").replace(/[\s ]/g, "");
  if (!compact) return failure("missing");
  const negative = compact.startsWith("-");
  const body = negative ? compact.slice(1) : compact;
  const sign = negative ? -1 : 1;
  const done = (normalized: string): MoneyParseResult => {
    const value = Number(normalized) * sign;
    return Number.isFinite(value) ? { ok: true, value } : failure("non_finite");
  };

  if (/^\d+$/.test(body)) return done(body);
  // Um único separador seguido de exatamente 3 dígitos: milhar ou decimal? Ambíguo.
  if (/^\d{1,3}[.,]\d{3}$/.test(body)) return failure("ambiguous");
  // Separador decimal único (qualquer quantidade de casas diferente do caso ambíguo acima).
  if (/^\d+\.\d+$/.test(body)) return done(body);
  if (/^\d+,\d+$/.test(body)) return done(body.replace(",", "."));
  // Milhar com ponto (pt-BR), decimal opcional com vírgula.
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(body)) return done(body.replace(/\./g, "").replace(",", "."));
  // Milhar com vírgula (en-US), decimal opcional com ponto.
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(body)) return done(body.replace(/,/g, ""));
  return failure("invalid");
}

/** Primeiro valor da lista que exista; se o primeiro existente for inválido, falha (não pula para o próximo). */
export function parseFirstMoney(...candidates: unknown[]): MoneyParseResult {
  for (const candidate of candidates) {
    if (candidate === null || candidate === undefined || (typeof candidate === "string" && !candidate.trim())) continue;
    return parseMoney(candidate);
  }
  return failure("missing");
}

export const moneyFailureMessage: Record<MoneyParseFailure, string> = {
  missing: "valor ausente",
  invalid: "valor em formato inválido",
  ambiguous: "valor ambíguo (separador de milhar ou decimal?)",
  non_finite: "valor não finito",
};

/** Lê um caminho simples com pontos ("amount", "valor.total") de um objeto JSON. */
export function readPath(source: unknown, path: string): unknown {
  let current: unknown = source;
  for (const key of path.split(".")) {
    if (!current || typeof current !== "object" || Array.isArray(current)) return undefined;
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}
