import { isSupabaseConfigured } from "@/lib/supabase/config";

/**
 * Acesso de desenvolvimento, sem Supabase.
 *
 * Enquanto o Supabase não estiver configurado, a tela /acesso confere a senha contra
 * `AFTERME_ACCESS_PASSWORD` (definida no .env.local, fora do git) e grava um cookie httpOnly com um
 * HMAC da senha. O proxy exige esse cookie nas rotas do produto. Trocar a senha invalida as sessões.
 * Sem a variável, nada é exigido (modo demo aberto, como antes). Com o Supabase configurado, este
 * módulo não tem efeito: o acesso volta a ser o do Supabase Auth.
 *
 * Usa só Web Crypto, para rodar tanto no proxy quanto nas server actions.
 */
export const DEV_ACCESS_COOKIE = "afterme_dev_access";

export function devAccessPassword() {
  if (isSupabaseConfigured()) return undefined;
  const password = process.env.AFTERME_ACCESS_PASSWORD?.trim();
  return password ? password : undefined;
}

export function isDevAccessEnabled() {
  return Boolean(devAccessPassword());
}

async function hmac(key: string, message: string) {
  const encoder = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey("raw", encoder.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(message));
  return Array.from(new Uint8Array(signature)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Token do cookie para a senha configurada. */
export async function devAccessToken(password: string) {
  return hmac(password, "afterme-dev-access-v1");
}

/** Comparação em tempo constante (mesmo tamanho: os dois lados são HMACs em hex). */
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let index = 0; index < a.length; index += 1) diff |= a.charCodeAt(index) ^ b.charCodeAt(index);
  return diff === 0;
}

/** Confere a senha digitada contra a configurada, comparando os HMACs. */
export async function checkDevAccessPassword(candidate: string) {
  const password = devAccessPassword();
  if (!password) return false;
  return safeEqual(await devAccessToken(candidate), await devAccessToken(password));
}

/** Confere o valor do cookie de sessão. */
export async function isValidDevAccessCookie(value: string | undefined) {
  const password = devAccessPassword();
  if (!password || !value) return false;
  return safeEqual(value, await devAccessToken(password));
}
