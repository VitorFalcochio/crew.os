import "server-only";
import type { AIProvider } from "../core/contracts";
import { AIProviderError } from "./errors";
import { OpenAIResponsesProvider } from "./openai-responses-provider";
import { localAPISettings } from "./local-api-settings";
import { NvidiaChatProvider } from "./nvidia-chat-provider";

/**
 * Provedores disponíveis. Um provedor novo implementa `AIProvider` e entra aqui com a variável da
 * sua chave; motor, rotas e worker não mudam.
 */
interface ProviderDefinition { apiKeyVariable: string; create: (model: string) => AIProvider }
const providers: Record<string, ProviderDefinition> = {
  openai: { apiKeyVariable: "OPENAI_API_KEY", create: (model) => new OpenAIResponsesProvider(model) },
  nvidia: { apiKeyVariable: "NVIDIA_API_KEY", create: (model) => new NvidiaChatProvider(model) },
};

export const activeProviderKey = () => localAPISettings()?.provider ?? (process.env.AI_PROVIDER?.trim().toLowerCase() || "openai");

export function isAIConfigured() {
  if (localAPISettings()) return true;
  const provider = providers[activeProviderKey()];
  return Boolean(provider && process.env[provider.apiKeyVariable]);
}

export function createProvider(model: string): AIProvider {
  const local = localAPISettings();
  if (local) return local.provider === "nvidia" ? new NvidiaChatProvider(model, local.apiKey) : new OpenAIResponsesProvider(model, local.apiKey, fetch, "https://api.openai.com/v1");
  const provider = providers[activeProviderKey()];
  if (!provider) throw new AIProviderError("not_configured", `AI_PROVIDER desconhecido: ${activeProviderKey()}`);
  if (!process.env[provider.apiKeyVariable]) throw new AIProviderError("not_configured", `${provider.apiKeyVariable} ausente`);
  return provider.create(model);
}
