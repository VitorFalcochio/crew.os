import test from "node:test";
import assert from "node:assert/strict";
import { beginChatSession, clearChatCache, invalidateChatAccount, isChatSessionCurrent, readChatCache, writeChatCache, CHAT_SESSION_KEY } from "../src/features/conversation/chat-cache";
import { mergeServerHistory, queueOutgoingMessage, takeOutgoingMessage } from "../src/features/conversation/chat-store";

class MemoryStorage {
  data = new Map<string, string>();
  get length() { return this.data.size; }
  key(i: number) { return [...this.data.keys()][i] ?? null; }
  getItem(key: string) { return this.data.get(key) ?? null; }
  setItem(key: string, value: string) { this.data.set(key, value); }
  removeItem(key: string) { this.data.delete(key); }
}
const principal = (userId = "user-a", organizationId = "tenant-a") => ({ mode: "connected" as const, userId, organizationId });

for (const [label, next] of [
  ["troca de conta na mesma organização", principal("user-b")],
  ["troca de organização com a mesma conta", principal("user-a", "tenant-b")],
  ["troca de conta e organização", principal("user-b", "tenant-b")],
] as const) test(`cache: ${label} apaga histórico e rejeita resposta atrasada`, () => {
  const storage = new MemoryStorage();
  const old = beginChatSession(principal(), storage);
  assert.equal(writeChatCache(old, "conversa privada A", storage), true);
  assert.equal(readChatCache(old, storage), "conversa privada A");
  const current = beginChatSession(next, storage);
  assert.equal(readChatCache(current, storage), null);
  assert.equal(readChatCache(old, storage), null);
  assert.equal(writeChatCache(old, "resposta que chegou depois", storage), false);
  assert.ok(!JSON.stringify([...storage.data]).includes("privada A"));
  assert.equal(writeChatCache(current, "conversa B", storage), true);
  assert.equal(readChatCache(current, storage), "conversa B");
});

test("cache: logout e novo login da mesma pessoa revogam a sessão anterior", () => {
  const storage = new MemoryStorage();
  const old = beginChatSession(principal(), storage);
  writeChatCache(old, "segredo", storage);
  clearChatCache(storage);
  assert.equal(storage.length, 0);
  const current = beginChatSession(principal(), storage);
  assert.notEqual(old.epoch, current.epoch);
  assert.equal(isChatSessionCurrent(old, storage), false);
  assert.equal(writeChatCache(old, "resposta atrasada", storage), false);
  assert.equal(readChatCache(current, storage), null);
});

test("cache: dados legados sem identidade são descartados; identidade estável preserva a sessão", () => {
  const storage = new MemoryStorage();
  storage.setItem("crewos-employee-chats-v1", "segredo sem autor");
  const session = beginChatSession(principal(), storage);
  writeChatCache(session, "histórico atual", storage);
  const same = beginChatSession(principal(), storage);
  assert.equal(session.epoch, same.epoch);
  assert.equal(readChatCache(same, storage), "histórico atual");
  assert.equal(storage.getItem("crewos-employee-chats-v1"), null);
  invalidateChatAccount("user-b", storage);
  assert.equal(readChatCache(same, storage), null);
  assert.equal(storage.length, 0);
});

test("cache: logout em outra aba, marcador inválido e sessão ausente falham fechados", () => {
  const storage = new MemoryStorage();
  const session = beginChatSession(principal(), storage);
  writeChatCache(session, "privado", storage);
  storage.removeItem(CHAT_SESSION_KEY);
  assert.equal(readChatCache(session, storage), null);
  assert.equal(writeChatCache(session, "atrasado", storage), false);
  storage.setItem(CHAT_SESSION_KEY, "inválido");
  assert.equal(isChatSessionCurrent(session, storage), false);
  invalidateChatAccount(null, storage);
  assert.equal(storage.length, 0);
});

test("cache: histórico vazio do servidor nunca ressuscita conversa local", () => {
  assert.deepEqual(mergeServerHistory([], [
    { id: "old", from: "employee", text: "privado" },
    { id: "task", from: "user", text: "pedido", at: new Date().toISOString(), localOnly: true },
  ]), []);
});

test("cache: mensagem pendente não atravessa logout nem troca de organização", () => {
  const old = beginChatSession(principal());
  queueOutgoingMessage(old, { employeeId: "ana", text: "segredo" });
  clearChatCache();
  const current = beginChatSession(principal("user-b", "tenant-b"));
  assert.equal(takeOutgoingMessage(current, "ana"), undefined);
  queueOutgoingMessage(old, { employeeId: "ana", text: "pedido atrasado" });
  assert.equal(takeOutgoingMessage(current, "ana"), undefined);
  clearChatCache();
});
