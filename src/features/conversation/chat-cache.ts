/** Browser cache is partitioned by stable principal IDs and a revocable session epoch. */
export const CHAT_STORAGE_KEY = "crewos-employee-chats-v2";
export const CHAT_SESSION_KEY = "crewos-chat-session-v2";
export const CHAT_CHANGE_EVENT = "crewos:chats-change";
const LEGACY_KEY = "crewos-employee-chats-v1";

export interface ChatPrincipal { mode: "connected" | "local"; userId: string; organizationId: string }
export interface ChatSession { scope: string; epoch: string }
type CacheStorage = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;
let volatileSession: ChatSession | null = null;

function browserStorage(): CacheStorage | undefined {
  try { return typeof window === "undefined" ? undefined : window.localStorage; } catch { return undefined; }
}
function notify() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(CHAT_CHANGE_EVENT));
}
function savedSession(storage?: CacheStorage): ChatSession | null {
  if (!storage) return volatileSession;
  try {
    const value = JSON.parse(storage.getItem(CHAT_SESSION_KEY) ?? "null");
    return value && typeof value.scope === "string" && typeof value.epoch === "string" ? value : null;
  } catch { return null; }
}
const cacheKey = (session: ChatSession) => `${CHAT_STORAGE_KEY}:${session.scope}:${session.epoch}`;

export function isChatSessionCurrent(session: ChatSession | null, storage = browserStorage()): boolean {
  const saved = savedSession(storage);
  return Boolean(session && saved && saved.scope === session.scope && saved.epoch === session.epoch);
}

/** No migration of unidentified legacy messages: their author/tenant cannot be proven. */
export function clearChatCache(storage = browserStorage()) {
  volatileSession = null;
  if (storage) {
    const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i));
    for (const key of keys) if (key && (key === LEGACY_KEY || key === CHAT_STORAGE_KEY || key === CHAT_SESSION_KEY || key.startsWith(`${CHAT_STORAGE_KEY}:`))) storage.removeItem(key);
  }
  notify();
}

export function beginChatSession(principal: ChatPrincipal, storage = browserStorage()): ChatSession {
  if (!principal.userId.trim() || !principal.organizationId.trim()) throw new Error("Identidade da conversa indisponível");
  const scope = JSON.stringify([principal.mode, principal.organizationId, principal.userId]);
  const previous = savedSession(storage);
  if (previous?.scope === scope) {
    storage?.removeItem(LEGACY_KEY);
    return previous;
  }
  clearChatCache(storage);
  const session = { scope, epoch: crypto.randomUUID() };
  if (storage) storage.setItem(CHAT_SESSION_KEY, JSON.stringify(session));
  else volatileSession = session;
  notify();
  return session;
}

export function readChatCache(session: ChatSession | null, storage = browserStorage()): string | null {
  if (!isChatSessionCurrent(session, storage) || !storage) return null;
  return storage.getItem(cacheKey(session!));
}

/** Late responses from a logged-out/replaced session cannot repopulate its cache. */
export function writeChatCache(session: ChatSession, value: string, storage = browserStorage()): boolean {
  if (!storage || !isChatSessionCurrent(session, storage)) return false;
  const key = cacheKey(session);
  storage.setItem(key, value);
  if (!isChatSessionCurrent(session, storage)) { storage.removeItem(key); return false; }
  notify();
  return true;
}

export function invalidateChatAccount(userId: string | null, storage = browserStorage()) {
  const session = savedSession(storage);
  if (!userId) { clearChatCache(storage); return; }
  if (session) {
    try {
      const [mode, , cachedUser] = JSON.parse(session.scope);
      if (mode !== "connected" || cachedUser !== userId) clearChatCache(storage);
    } catch { clearChatCache(storage); }
  }
}
