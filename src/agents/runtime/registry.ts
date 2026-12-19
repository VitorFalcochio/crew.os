import { z } from "zod";
import { documentReviewSchema } from "@/features/documents/contracts";

const money = z.number().finite().nonnegative();
const expenses = z.object({
  fonte: z.string().min(1),
  categorias: z.array(z.object({ category: z.string(), count: z.number().int().positive(), total: money, paid: money, pending: money })).min(1),
});
const cash = z.object({
  fonte: z.string().min(1),
  projecoes: z.array(z.object({ dias: z.number().int().positive(), entradas: money, saidas: money, resultado: z.number().finite() })).length(5),
  vencidos_a_receber: money, vencidos_a_pagar: money, premissa: z.string().min(1),
});

/** Public metadata and schemas only. Executors stay in the server tool directory. */
export const runtimeSkills = [
  { id: "consultar_despesas", version: "1.0.0", brainKey: "ana-financeiro", effect: "read", input: z.object({}).strict(), output: expenses, capabilities: ["finance.accountsPayable.list"] },
  { id: "analisar_fluxo_de_caixa", version: "1.0.0", brainKey: "ana-financeiro", effect: "read", input: z.object({}).strict(), output: cash, capabilities: ["finance.accountsPayable.list", "finance.accountsReceivable.list", "finance.cashFlow.read"] },
  { id: "processar_documento", version: "1.0.0", brainKey: "ana-financeiro", effect: "read", input: z.object({ documentId: z.uuid() }).strict(), output: z.object({ fonte: z.string().min(1), document: documentReviewSchema }), capabilities: ["finance.documents.read", "finance.accountsPayable.list"] },
] as const;

export function resolveRuntimeSkill(id: string, version: string) {
  const skill = runtimeSkills.find((item) => item.id === id && item.version === version);
  if (!skill) throw new Error("Skill ou versão sem implementação registrada");
  return skill;
}

export function validateSkillOutput(id: string, version: string, value: unknown) {
  const output = resolveRuntimeSkill(id, version).output.parse(value);
  const close = (a: number, b: number) => Math.abs(a - b) < 0.011;
  if ("categorias" in output && output.categorias.some((row) => !close(row.total, row.paid + row.pending))) throw new Error("Totais de despesas inconsistentes");
  if ("projecoes" in output && (output.projecoes.some((row) => !close(row.resultado, row.entradas - row.saidas)) || output.projecoes.map((row) => row.dias).join() !== "7,15,30,60,90")) throw new Error("Projeção inconsistente");
  return output;
}
