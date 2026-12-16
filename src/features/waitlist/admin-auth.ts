import "server-only";

import { requireUser } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { isPlatformAdmin } from "./platform-admin";

export class WaitlistAdminAccessError extends Error {}

/**
 * A lista de espera é um dado global da plataforma (não pertence a nenhuma
 * organização). Por isso o acesso NÃO depende do papel do usuário em uma
 * organização — qualquer pessoa pode criar uma empresa e virar owner dela.
 * Somente e-mails confirmados listados em CREWOS_PLATFORM_ADMIN_EMAILS acessam.
 */
export async function requireWaitlistAdmin() {
  if (!isSupabaseConfigured()) {
    throw new WaitlistAdminAccessError(
      "O painel administrativo exige Supabase configurado",
    );
  }

  const { user } = await requireUser();

  if (!isPlatformAdmin(user, process.env.CREWOS_PLATFORM_ADMIN_EMAILS)) {
    throw new WaitlistAdminAccessError(
      "Somente administradores da plataforma podem consultar a lista de espera",
    );
  }

  return {
    actor: user.email ?? user.id,
    mode: "supabase" as const,
  };
}
