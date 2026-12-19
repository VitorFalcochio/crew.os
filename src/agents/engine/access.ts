import "server-only";
import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { AuthenticationError, OrganizationAccessError, requireOrganization } from "@/lib/auth/session";
import { canOperateOrganization } from "@/lib/auth/roles";
import { DEV_ACCESS_COOKIE, isDevAccessEnabled, isValidDevAccessCookie } from "@/lib/auth/dev-access";
import { AIProviderError } from "../providers/errors";
import { localRecorder, supabaseRecorder, type RunContext, type UsageRecorder } from "./usage-recorder";

export type EngineAccess =
  | { mode: "connected"; db: Awaited<ReturnType<typeof createClient>>; admin: ReturnType<typeof createAdminClient>; userId: string; organizationId: string; /** Chave para limite de uso e para o provedor; não identifica ninguém. */ actor: string }
  | { mode: "local"; actor: string };

const hash = (value: string) => createHash("sha256").update(`afterme:${value}`).digest("hex").slice(0, 32);

/**
 * Quem pode gastar IA. Conferido na própria rota, além do proxy: sessão e empresa do Supabase
 * (papel "viewer" só lê), ou o cookie do acesso local em desenvolvimento.
 */
export async function requireEngineAccess(options: { write: boolean }): Promise<EngineAccess> {
  if (isSupabaseConfigured()) {
    const { supabase, user, organizationId, membership } = await requireOrganization();
    if (options.write && !canOperateOrganization(membership.role)) throw new OrganizationAccessError("Seu papel permite só leitura");
    let admin: ReturnType<typeof createAdminClient>;
    try {
      admin = createAdminClient();
    } catch (error) {
      throw new AIProviderError("not_configured", error instanceof Error ? error.message : undefined);
    }
    return { mode: "connected", db: supabase, admin, userId: user.id, organizationId, actor: hash(`${organizationId}:${user.id}`) };
  }
  if (isDevAccessEnabled()) {
    if (!await isValidDevAccessCookie((await cookies()).get(DEV_ACCESS_COOKIE)?.value)) throw new AuthenticationError("Autenticação necessária");
  } else if (process.env.NODE_ENV === "production") {
    // Demo pública aberta não pode gastar a chave de IA do servidor.
    throw new AuthenticationError("A IA exige autenticação em produção");
  }
  return { mode: "local", actor: hash("local") };
}

export function recorderFor(access: EngineAccess, context: RunContext): UsageRecorder {
  return access.mode === "connected" ? supabaseRecorder(access.admin, { ...context, organizationId: access.organizationId, userId: access.userId }) : localRecorder(context);
}
