/**
 * Adapters simulados só podem rodar quando habilitados EXPLICITAMENTE
 * (INTEGRATION_MODE=mock) e nunca em produção. Variável ausente ⇒ desabilitado.
 */
type Env = Record<string, string | undefined>;

export function isMockIntegrationEnabled(env: Env = process.env): boolean {
  if (env.NODE_ENV === "production") return false;
  return env.INTEGRATION_MODE?.trim().toLowerCase() === "mock";
}

export function getIntegrationMode(env: Env = process.env): "mock" | "official" {
  return isMockIntegrationEnabled(env) ? "mock" : "official";
}

export type ExistingConnectionRow = {
  metadata?: unknown;
  credentials_reference?: unknown;
};

/** Uma conexão só pode ser substituída por um mock se ela mesma for um mock sem credenciais. */
export function canOverwriteWithMock(existing: ExistingConnectionRow | null | undefined): boolean {
  if (!existing) return true;
  const metadata = existing.metadata && typeof existing.metadata === "object" ? existing.metadata as Record<string, unknown> : {};
  const hasCredentials = typeof existing.credentials_reference === "string" && existing.credentials_reference.length > 0;
  return metadata.simulated === true && !hasCredentials;
}
