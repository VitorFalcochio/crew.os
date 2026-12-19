/**
 * Erros de provedor de IA em códigos próprios: quem chama não conhece o provedor, e a mensagem
 * original (que pode citar trechos da chave ou do pedido) fica em `detail`, só para o log do servidor.
 */
export type AIErrorCode = "not_configured" | "authentication" | "quota" | "rate_limited" | "context_length" | "model_not_found" | "invalid_request" | "timeout" | "unavailable" | "invalid_response" | "refused" | "aborted";

const PUBLIC_MESSAGE: Record<AIErrorCode, string> = {
  not_configured: "A inteligência artificial ainda não está configurada no servidor.",
  authentication: "O provedor de IA recusou a chave configurada no servidor.",
  quota: "A conta do provedor de IA está sem saldo ou atingiu o limite de uso.",
  rate_limited: "O provedor de IA está com muitas solicitações. Tente de novo em instantes.",
  context_length: "A conversa ficou grande demais para o modelo.",
  model_not_found: "O modelo de IA configurado não está disponível para esta conta.",
  invalid_request: "O provedor de IA não aceitou a solicitação.",
  timeout: "O provedor de IA demorou demais para responder.",
  unavailable: "O provedor de IA está indisponível no momento.",
  invalid_response: "O provedor de IA devolveu uma resposta inválida.",
  refused: "O modelo não respondeu a esta mensagem por política de segurança.",
  aborted: "A resposta foi interrompida.",
};

export class AIProviderError extends Error {
  readonly retryable: boolean;
  constructor(readonly code: AIErrorCode, readonly detail?: string) {
    super(PUBLIC_MESSAGE[code]);
    this.name = "AIProviderError";
    this.retryable = ["rate_limited", "timeout", "unavailable"].includes(code);
  }
}

export function toAIProviderError(error: unknown, signal?: AbortSignal): AIProviderError {
  if (error instanceof AIProviderError) return error;
  const name = error instanceof Error ? error.name : "";
  if (name === "TimeoutError" || (signal?.aborted && (signal.reason as Error | undefined)?.name === "TimeoutError")) return new AIProviderError("timeout");
  if (name === "AbortError" || signal?.aborted) return new AIProviderError("aborted");
  if (name === "ZodError" || error instanceof SyntaxError) return new AIProviderError("invalid_response", (error as Error).message);
  return new AIProviderError("unavailable", error instanceof Error ? error.message : String(error));
}
