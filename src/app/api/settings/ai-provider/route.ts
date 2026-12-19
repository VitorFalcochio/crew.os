import { cookies } from "next/headers";
import { DEV_ACCESS_COOKIE, isDevAccessEnabled, isValidDevAccessCookie } from "@/lib/auth/dev-access";
import { LocalAPISettingsStore, localProviderSettingsEnabled, providerSettingsSchema, testAPISettings } from "@/agents/providers/local-api-settings";
import { rateLimit } from "@/lib/rate-limit";
import { z } from "zod";

export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store" };
const respond = (body: unknown, status = 200) => Response.json(body, { status, headers });

async function authorized(request?: Request) {
  if (!localProviderSettingsEnabled()) return respond({ error: "Configure o provedor no servidor neste ambiente. A edição pela tela está disponível somente no desenvolvimento local sem Supabase." }, 409);
  if (!isDevAccessEnabled() || !await isValidDevAccessCookie((await cookies()).get(DEV_ACCESS_COOKIE)?.value)) return respond({ error: "Entre pelo acesso local para configurar o provedor." }, 401);
  if (request && request.headers.get("origin") !== new URL(request.url).origin) return respond({ error: "Origem da solicitação inválida." }, 403);
  return undefined;
}

export async function GET() {
  const denied = await authorized(); if (denied) return denied;
  try {
    const local = new LocalAPISettingsStore().read();
    const provider = local?.provider ?? (process.env.AI_PROVIDER === "nvidia" ? "nvidia" : "openai");
    return respond({ provider, configured: Boolean(local?.apiKey || process.env[provider === "nvidia" ? "NVIDIA_API_KEY" : "OPENAI_API_KEY"]), model: local?.model ?? (provider === "nvidia" ? process.env.NVIDIA_MODEL_CHAT ?? process.env.NVIDIA_MODEL ?? "" : process.env.OPENAI_MODEL_CHAT ?? process.env.OPENAI_MODEL_STANDARD ?? ""), source: local ? "local" : "environment" });
  } catch { return respond({ error: "Não foi possível ler a configuração. Remova a configuração local para recomeçar." }, 500); }
}

export async function POST(request: Request) {
  const denied = await authorized(request); if (denied) return denied;
  if (!rateLimit("local-ai-settings", 20).allowed) return respond({ error: "Muitas tentativas. Aguarde um minuto." }, 429);
  try {
    const raw = await request.text();
    if (raw.length > 4096) return respond({ error: "Configuração excede o tamanho permitido." }, 413);
    const { action, ...input } = z.object({ action: z.enum(["save", "test"]), provider: z.enum(["openai", "nvidia"]), model: z.string(), apiKey: z.string().optional() }).strict().parse(JSON.parse(raw));
    const parsed = providerSettingsSchema.parse(input);
    const store = new LocalAPISettingsStore();
    const previous = store.read();
    const settings = { ...parsed, apiKey: parsed.apiKey || (previous?.provider === parsed.provider ? previous.apiKey : "") || process.env[parsed.provider === "nvidia" ? "NVIDIA_API_KEY" : "OPENAI_API_KEY"] || "" };
    if (!settings.apiKey) return respond({ error: "Informe uma chave de API." }, 400);
    if (action === "test") {
      try { await testAPISettings(settings); }
      catch (error) {
        const message = error instanceof Error && /^(Chave recusada|Modelo não encontrado|O provedor limitou|Não foi possível verificar|O provedor não confirmou)/.test(error.message) ? error.message : "Não foi possível conectar ao provedor. Verifique a conexão e tente novamente.";
        return respond({ error: message }, 422);
      }
      return respond({ message: settings.provider === "nvidia" ? "Modelo encontrado no catálogo NVIDIA. Salve e envie uma mensagem para validar a chave e a geração." : "Modelo acessível. Salve a configuração e envie uma mensagem para testar a conversa." });
    }
    store.save(settings);
    return respond({ message: "Provedor salvo. O modelo será usado nas próximas mensagens." });
  } catch (error) {
    return respond({ error: error instanceof z.ZodError || error instanceof SyntaxError ? "Confira a chave e o identificador do modelo." : "Não foi possível salvar a configuração local." }, error instanceof z.ZodError || error instanceof SyntaxError ? 400 : 500);
  }
}

export async function DELETE(request: Request) {
  const denied = await authorized(request); if (denied) return denied;
  try { new LocalAPISettingsStore().remove(); return respond({ message: "Configuração local removida. Configurações do servidor, se existentes, continuam válidas." }); }
  catch { return respond({ error: "Não foi possível remover a configuração." }, 500); }
}
