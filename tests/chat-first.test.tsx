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
import { shellRoutes } from "../src/features/shell/navigation";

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
  assert.ok(!shellRoutes.some((item) => item.href.startsWith("/design-system")), "o protótipo não entra no menu do produto");
});

// ------------------------------------------------------------------ histórico (etapa A)

test("histórico: só conversas da empresa atual, com pergunta do usuário, mais recentes primeiro", async () => {
  const { buildChatHistory, parseChats } = await import("../src/features/conversation/chat-store");
  const chats = {
    "org-a-ana": [{ id: "1", from: "employee" as const, text: "Olá" }, { id: "2", from: "user" as const, text: "Quem está me devendo?", at: "2026-12-17T09:00:00Z" }],
    "org-a-carlos": [{ id: "3", from: "user" as const, text: "  Cotar   papel  ", at: "2026-12-17T10:00:00Z" }],
    "org-a-sofia": [{ id: "4", from: "employee" as const, text: "Olá, sou a Sofia" }],
    "org-b-ana": [{ id: "5", from: "user" as const, text: "Segredo da outra empresa", at: "2026-12-17T11:00:00Z" }],
  };
  const history = buildChatHistory(chats, [{ id: "org-a-ana" }, { id: "org-a-carlos" }, { id: "org-a-sofia" }]);
  assert.deepEqual(history.map((entry) => entry.employeeId), ["org-a-carlos", "org-a-ana"], "mais recente primeiro; saudação sozinha não conta");
  assert.equal(history[0].title, "Cotar papel");
  assert.ok(!JSON.stringify(history).includes("Segredo"), "conversa de outra empresa nunca aparece");
  assert.deepEqual(parseChats("não é json"), {});
  assert.deepEqual(parseChats("[1,2]"), {});
  assert.equal(buildChatHistory({ x: [{ id: "1", from: "user", text: "a".repeat(200) }] }, [{ id: "x" }])[0].title.length, 60);
});

test("nova conversa: mensagem entregue uma única vez e só ao funcionário certo", async () => {
  const { queueOutgoingMessage, takeOutgoingMessage } = await import("../src/features/conversation/chat-store");
  const { beginChatSession } = await import("../src/features/conversation/chat-cache");
  const session = beginChatSession({ mode: "local", userId: "test", organizationId: "test" });
  queueOutgoingMessage(session, { employeeId: "ana", text: "Oi" });
  assert.equal(takeOutgoingMessage(session, "carlos"), undefined);
  assert.equal(takeOutgoingMessage(session, "ana")?.text, "Oi");
  assert.equal(takeOutgoingMessage(session, "ana"), undefined, "recarregar ou voltar não reenvia");
});

// ------------------------------------------------------------------ trabalho na conversa (etapa B)

test("conversa: só tarefas e aprovações reais do próprio funcionário, sem duplicar", async () => {
  const { employeeWorkBlocks, attachmentSupport } = await import("../src/features/conversation/work");
  const task = (id: string, employeeId: string, status: string, result?: string) => ({ id, employeeId, title: id, description: "", priority: "média", status, dueAt: "", requiresApproval: true, createdAt: "", result }) as never;
  const approval = (id: string, employeeId: string, taskId: string, status: string, externalActionId?: string) => ({ id, taskId, employeeId, title: id, description: "d", impact: "i", risk: "médio", status, amount: 10, externalActionId, requestedAt: "" }) as never;
  const blocks = employeeWorkBlocks(
    "ana",
    [task("t1", "ana", "executando"), task("t2", "ana", "aguardando aprovação"), task("t3", "ana", "concluída"), task("t4", "ana", "falhou", "Gmail desconectado"), task("t5", "carlos", "executando")],
    [approval("a1", "ana", "t2", "pendente", "act-1"), approval("a2", "ana", "t9", "aprovada"), approval("a3", "carlos", "t5", "pendente")],
  );
  assert.deepEqual(blocks.map((block) => `${block.kind}:${block.kind === "approval" ? block.approvalId : block.kind === "task" ? block.taskId : ""}`), ["task:t4", "task:t1"], "falha primeiro; e-mail externo tem revisão própria e não duplica a tarefa");
  const t4 = blocks[0];
  assert.ok(t4.kind === "task" && t4.detail === "Gmail desconectado", "motivo real da falha");
  assert.equal(attachmentSupport({ department: "Financeiro", role: "Financeiro Digital" }, false), true);
  assert.match(String(attachmentSupport({ department: "Financeiro", role: "Especialista Fiscal" }, false)), /Financeiro/, "documentos são da Ana, não da Marta");
  assert.equal(attachmentSupport({ department: "Financeiro", role: "Financeiro Digital" }, true), true);
  assert.match(String(attachmentSupport({ department: "Compras", role: "Comprador Digital" }, false)), /Financeiro/);
});

test("conversa: aprovação de e-mail externo mostra 'Revisar e decidir', não botões de decisão", () => {
  const html = renderToStaticMarkup(<MessageBlocks blocks={[{ ...SAMPLE.approval, reviewHref: "/aprovacoes" } as MessageBlock]} actions={{ onApprovalDecision: () => {} }} />);
  assert.match(html, /href="\/aprovacoes"/);
  assert.doesNotMatch(html, />Aprovar</);
});

test("perfil antigo: aba Desempenho oculta (métricas do seed)", () => {
  const page = readFileSync("src/app/(app)/equipe/[id]/page.tsx", "utf8");
  const tabs = page.match(/const tabs = \[([^\]]+)\]/)?.[1] ?? "";
  assert.ok(tabs.includes("Conversa") && !tabs.includes("Desempenho"));
});

// ------------------------------------------------------------------ pendências na conversa

test("pendências: aprovações pendentes, tarefas com falha e conexões que pedem ação, nada mais", async () => {
  const { buildPending } = await import("../src/features/conversation/pending");
  const result = buildPending({
    approvals: [{ status: "pendente" }, { status: "aprovada" }, { status: "ajuste solicitado" }] as never,
    tasks: [{ status: "falhou" }, { status: "executando" }, { status: "concluída" }] as never,
    integrations: [{ status: "requires_reauth" }, { status: "connected" }, { status: "disconnected" }, { status: "expired" }, {}] as never,
  });
  assert.equal(result.approvals.length, 1);
  assert.equal(result.failed.length, 1);
  assert.equal(result.integrations.length, 2, "desconectada por escolha não é pendência");
  assert.equal(result.total, 4);
  const work = readFileSync("src/components/conversation/chat-work.tsx", "utf8");
  assert.match(work, /<ExternalEmailReview approval=\{approval\} \/>/, "a revisão do e-mail abre dentro da conversa");
  assert.match(work, /get\("revisar"\)/, "link das notificações já abre a revisão certa");
  for (const chat of ["geral", "[employee]"]) assert.match(readFileSync(`src/app/(app)/chat/${chat}/page.tsx`, "utf8"), /<ChatWork work=\{work\}/, chat);
  assert.match(readFileSync("src/app/(app)/chat/geral/page.tsx", "utf8"), /useChatWork\(team, true\)/, "a geral mostra também as conexões");

  // E-mail externo já aprovado que falhou ou está saindo continua pedindo atenção (antes só aparecia em Aprovações).
  const email = buildPending({
    approvals: [{ status: "aprovada", externalActionStatus: "failed" }, { status: "aprovada", externalActionStatus: "sending" }, { status: "aprovada", externalActionStatus: "sent" }] as never,
    tasks: [], integrations: [],
  });
  assert.equal(email.approvals.length, 2);
});

test("revisão de e-mail externo: mesmas rotas e funções da antiga página, nada enviado sem aprovação", () => {
  const review = readFileSync("src/components/approvals/external-email-review.tsx", "utf8");
  for (const route of ["/api/ana/collections", "/api/carlos/quote-requests", "/api/sofia/replies", "/api/lucas/follow-ups"]) assert.ok(review.includes(route), route);
  assert.match(review, /Aprovar e enviar/);
  assert.match(review, /action\.status === "awaiting_approval"/, "edição e envio só enquanto aguarda aprovação");
  assert.match(review, /Não foi possível carregar o rascunho/, "falha ao ler o rascunho é dita, não escondida");
});
