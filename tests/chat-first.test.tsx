/**
 * Afterme · Chat First (planejamento + protótipo isolado): garantias verificáveis.
 * - Contrato de blocos: todo tipo tem renderizador e texto legível; mapeia para a tabela `messages` existente.
 * - Honestidade: competência planejada nunca aparece como disponível; aprovação sem ação ligada fica só leitura.
 * - Isolamento: o protótipo não existe em produção, não é ligado ao menu do produto e não chama o backend.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { MESSAGE_BLOCK_KINDS, blockToText, toMessageRow, type MessageBlock } from "../src/features/conversation/blocks";
import { MessageBlocks } from "../src/components/conversation/message-blocks";
import { shellNavItems } from "../src/features/shell/navigation";

const SAMPLE: Record<MessageBlock["kind"], MessageBlock> = {
  text: { kind: "text", text: "Encontrei 3 contas vencidas." },
  attachment: { kind: "attachment", files: [{ name: "nota.xml", size: "18 KB" }] },
  table: { kind: "table", title: "Contas vencidas", columns: [{ key: "c", label: "Cliente" }, { key: "v", label: "Valor", numeric: true }], rows: [{ c: "Cliente A", v: "R$ 10,00" }], footer: "Total: R$ 10,00" },
  task: { kind: "task", taskId: "t1", title: "Cobrança", status: "aguardando aprovação", steps: [{ label: "Consultar", state: "done" }, { label: "Aprovar", state: "current" }] },
  approval: { kind: "approval", approvalId: "a1", title: "Enviar cobrança", description: "E-mail cordial", impact: "E-mail externo", risk: "médio", status: "pendente", amount: 9870 },
  evidence: { kind: "evidence", items: [{ label: "Conta Azul", detail: "sincronizado às 08:40" }] },
  report: { kind: "report", title: "Resumo", summary: "3 fornecedores" },
  capability: { kind: "capability", capability: "Lançamento de notas fiscais", stage: "planned", note: "Previsto na Fase 3." },
};

test("chat-first: todo tipo de bloco renderiza e tem texto legível", () => {
  assert.deepEqual([...MESSAGE_BLOCK_KINDS].sort(), Object.keys(SAMPLE).sort());
  for (const kind of MESSAGE_BLOCK_KINDS) {
    const html = renderToStaticMarkup(<MessageBlocks blocks={[SAMPLE[kind]]} />);
    assert.match(html, new RegExp(`data-kind="${kind}"`), kind);
    assert.ok(blockToText(SAMPLE[kind]).trim().length > 0, `${kind} sem texto`);
  }
});

test("chat-first: mensagem vira uma linha da tabela messages existente, sem colunas novas", () => {
  const row = toMessageRow({ id: "m1", author: "employee", createdAt: "2026-12-17T09:12:00Z", blocks: [SAMPLE.text, SAMPLE.approval] }, "conv-1");
  assert.deepEqual(Object.keys(row).sort(), ["content", "conversation_id", "metadata", "sender_type"]);
  assert.equal(row.sender_type, "employee");
  assert.match(row.content, /^Encontrei 3 contas vencidas\.\nAprovação: Enviar cobrança · R\$\s9\.870,00$/); // Intl usa espaço não separável
  assert.deepEqual(row.metadata.blocks, [SAMPLE.text, SAMPLE.approval]);
  // sender_type aceito pela migration 202608060001
  const migration = readFileSync("supabase/migrations/202608060001_initial_schema.sql", "utf8");
  assert.match(migration, /sender_type text not null check \(sender_type in \('user','employee','system'\)\)/);
});

test("chat-first: competência planejada nunca aparece como disponível", () => {
  const html = renderToStaticMarkup(<MessageBlocks blocks={[SAMPLE.capability]} />);
  assert.match(html, />Planejada</);
  assert.doesNotMatch(html, /Disponível/);
});

test("chat-first: aprovação sem ação ligada fica só leitura; decidida não mostra botões", () => {
  const readOnly = renderToStaticMarkup(<MessageBlocks blocks={[SAMPLE.approval]} />);
  assert.equal((readOnly.match(/<button[^>]*disabled=""/g) ?? []).length, 3);
  const wired = renderToStaticMarkup(<MessageBlocks blocks={[SAMPLE.approval]} actions={{ onApprovalDecision: () => {} }} />);
  assert.equal((wired.match(/<button[^>]*disabled=""/g) ?? []).length, 0);
  const decided = renderToStaticMarkup(<MessageBlocks blocks={[{ ...SAMPLE.approval, status: "aprovada" } as MessageBlock]} />);
  assert.doesNotMatch(decided, /<button/);
  assert.match(decided, /Aprovada/);
});

test("chat-first: tabela rolável é alcançável pelo teclado", () => {
  const html = renderToStaticMarkup(<MessageBlocks blocks={[SAMPLE.table]} />);
  assert.match(html, /class="am-block__scroll" tabindex="0" role="region" aria-label="Contas vencidas"/);
});

test("chat-first: protótipo isolado (só em dev, fora do menu, sem backend, dados marcados)", () => {
  const dir = "src/app/design-system/chat-first";
  const page = readFileSync(`${dir}/page.tsx`, "utf8");
  assert.match(page, /if \(process\.env\.NODE_ENV === "production"\) notFound\(\);/);
  assert.match(page, /index: false/);
  const sources = ["page.tsx", "prototype.tsx", "fixtures.ts"].map((file) => readFileSync(`${dir}/${file}`, "utf8")).join("\n");
  assert.doesNotMatch(sources, /fetch\(|\/api\/|useDemo|@\/lib\/supabase/, "o protótipo não pode chamar o backend nem o estado do produto");
  assert.match(readFileSync(`${dir}/prototype.tsx`, "utf8"), /Protótipo isolado · dados ilustrativos · nenhuma ação é executada/);
  assert.match(readFileSync(`${dir}/fixtures.ts`, "utf8"), /DADOS ILUSTRATIVOS/);
  assert.ok(!shellNavItems.some((item) => item.href.startsWith("/design-system")), "o protótipo não entra no menu do produto");
});
