import "server-only";
import { activeProviderKey, createProvider } from "./provider-registry";
import { localAPISettings } from "./local-api-settings";
import { DEFAULT_NVIDIA_MODEL } from "./provider-options";

/** `chat`: conversa com o gestor. As demais: interpretação de mensagens e planejamento do worker. */
export type ModelRoute = "fast" | "standard" | "complex" | "chat";
const standard = () => process.env.OPENAI_MODEL_STANDARD || "gpt-5.6-terra";
const models: Record<ModelRoute, () => string> = {
  fast: () => process.env.OPENAI_MODEL_FAST || "gpt-5.6-luna",
  standard,
  complex: () => process.env.OPENAI_MODEL_COMPLEX || "gpt-5.6-sol",
  chat: () => process.env.OPENAI_MODEL_CHAT || standard(),
};
export function selectModelRoute(input: { priority: string; descriptionLength: number; employeeRole: string; preferredReasoning?: "low" | "medium" | "high" }): ModelRoute {
  if (input.preferredReasoning === "high" || input.priority === "urgente" || input.descriptionLength > 3000 || /jurídico|fiscal|estratég/i.test(input.employeeRole)) return "complex";
  if (input.descriptionLength < 300 && input.priority === "baixa") return "fast";
  return "standard";
}
export function modelForRoute(route: ModelRoute) {
  const local = localAPISettings();
  if (local) return local.model;
  if (activeProviderKey() === "nvidia") return process.env[`NVIDIA_MODEL_${route.toUpperCase()}`]?.trim() || process.env.NVIDIA_MODEL?.trim() || DEFAULT_NVIDIA_MODEL;
  return models[route]();
}
export function createModelProvider(route: ModelRoute) { return createProvider(modelForRoute(route)); }
/** Sem modelo padrão: gerar imagem tem custo próprio, então só existe quando foi configurado de propósito. */
export const imageModel = () => activeProviderKey() === "openai" ? process.env.OPENAI_MODEL_IMAGE?.trim() || undefined : undefined;
