import "server-only";
import { mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { randomBytes, randomUUID } from "node:crypto";
import path from "node:path";
import { z } from "zod";
import { CredentialVault, type EncryptedCredential } from "@/integrations/security/credential-vault";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const providerSettingsSchema = z.object({
  provider: z.enum(["openai", "nvidia"]),
  model: z.string().trim().min(1).max(160).regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]*(?:\/[a-zA-Z0-9][a-zA-Z0-9._-]*)?$/),
  apiKey: z.string().trim().max(1024).refine((value) => !value || /^[a-zA-Z0-9_-]{20,}$/.test(value), "Chave de API inválida").default(""),
}).strict();
export type LocalAPISettings = { provider: "openai" | "nvidia"; model: string; apiKey: string };
const storedSchema = providerSettingsSchema.extend({ apiKey: z.string().min(20).max(1024) });

export function localProviderSettingsEnabled() {
  return process.env.NODE_ENV !== "production" && !isSupabaseConfigured();
}

/** One development environment, never an organization-scoped or production credential store. */
export class LocalAPISettingsStore {
  constructor(private readonly directory = path.join(process.cwd(), ".crewos-data")) {}
  private get file() { return path.join(this.directory, "ai-provider.json"); }
  private vault(create = false) {
    const keyFile = path.join(this.directory, "ai-provider.key");
    if (create) {
      mkdirSync(this.directory, { recursive: true, mode: 0o700 });
      try { writeFileSync(keyFile, randomBytes(32), { flag: "wx", mode: 0o600 }); }
      catch (error) { if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error; }
    }
    const key = readFileSync(keyFile);
    if (key.length !== 32) throw new Error("Configuração local indisponível");
    return new CredentialVault(key);
  }
  read(): LocalAPISettings | undefined {
    let raw: string;
    try { raw = readFileSync(this.file, "utf8"); }
    catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return; throw new Error("Não foi possível ler o provedor local"); }
    try { return storedSchema.parse(this.vault().decrypt(JSON.parse(raw) as EncryptedCredential)); }
    catch { throw new Error("Não foi possível abrir o provedor local. Remova a configuração e configure novamente."); }
  }
  save(input: LocalAPISettings) {
    const settings = storedSchema.parse(input);
    const encrypted = this.vault(true).encrypt(settings);
    const temporary = `${this.file}.${randomUUID()}.tmp`;
    try {
      writeFileSync(temporary, JSON.stringify(encrypted), { mode: 0o600 });
      renameSync(temporary, this.file);
    } finally {
      try { unlinkSync(temporary); } catch { /* renamed, or not created */ }
    }
  }
  remove() {
    try { unlinkSync(this.file); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw new Error("Não foi possível remover a configuração local"); }
  }
}

export function localAPISettings() {
  // Automated suites must never consume a developer's persisted credential or bill their account.
  if (process.env.NODE_TEST_CONTEXT) return undefined;
  return localProviderSettingsEnabled() ? new LocalAPISettingsStore().read() : undefined;
}

/** Fixed official destination; never forward a secret to a user-supplied URL or redirect. */
export async function testAPISettings(settings: LocalAPISettings, fetcher: typeof fetch = fetch) {
  const url = settings.provider === "nvidia" ? "https://integrate.api.nvidia.com/v1/models" : `https://api.openai.com/v1/models/${encodeURIComponent(settings.model)}`;
  const response = await fetcher(url, {
    method: "GET", headers: { Authorization: `Bearer ${settings.apiKey}` },
    redirect: "error", cache: "no-store", signal: AbortSignal.timeout(10_000),
  });
  // Provider errors can contain request details. Never return their body or credential to the browser.
  if (response.status === 401 || response.status === 403) throw new Error("Chave recusada ou sem permissão para consultar este modelo.");
  if (response.status === 404) throw new Error("Modelo não encontrado ou indisponível para esta chave.");
  if (response.status === 429) throw new Error("O provedor limitou as consultas. Tente novamente em instantes.");
  if (!response.ok) throw new Error("Não foi possível verificar o modelo no provedor.");
  const payload: unknown = await response.json();
  const confirmed = settings.provider === "nvidia"
    ? z.object({ data: z.array(z.object({ id: z.string() })) }).safeParse(payload).data?.data.some((item) => item.id === settings.model)
    : payload && typeof payload === "object" && "id" in payload && payload.id === settings.model;
  if (!confirmed) throw new Error("O provedor não confirmou o modelo informado.");
}
