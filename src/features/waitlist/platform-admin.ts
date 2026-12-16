export type PlatformAdminCandidate = {
  email?: string | null;
  email_confirmed_at?: string | null;
};

export function parsePlatformAdminEmails(raw: string | undefined | null): Set<string> {
  return new Set(
    String(raw ?? "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter((email) => email.includes("@")),
  );
}

/** Fail closed: allowlist vazia, e-mail ausente ou não confirmado ⇒ negado. */
export function isPlatformAdmin(
  user: PlatformAdminCandidate | null | undefined,
  allowlistRaw: string | undefined | null,
): boolean {
  const email = user?.email?.trim().toLowerCase();
  if (!email || !user?.email_confirmed_at) return false;
  return parsePlatformAdminEmails(allowlistRaw).has(email);
}
