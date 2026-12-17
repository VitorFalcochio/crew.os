/**
 * Afterme Interactive UI (AIUI) — protótipo: garantias verificáveis do contrato v2.
 * - Compatível com o contrato v1 (oito blocos) e com o que já está gravado em `messages.metadata`.
 * - Segurança: só dados estruturados, origem por tipo, fonte real com referência, links internos.
 * - Eventos: atualizam só o que existe, são idempotentes e nunca concluem tarefa sem evidência.
 * - Ações: só rotas existentes, com chave de idempotência; nada novo no backend.
 * - Isolamento: protótipo só em desenvolvimento, sem backend, fora do menu.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import type { MessageBlock } from "../src/features/conversation/blocks";
import {
  BLOCK_KINDS, BLOCK_ORIGIN, acceptModelBlocks, blockSchemaV1, blockSchemaV2, partSchema, partToText, readMessageMetadata,
  type BlockKind, type BlockV1, type MessagePart,
} from "../src/features/interactive-ui/contracts";
import { applyRuntimeEvent } from "../src/features/interactive-ui/events";
import { resolveAction } from "../src/features/interactive-ui/actions";
import { MessageParts, PART_RENDERERS } from "../src/components/interactive-ui/message-parts";
import { shellRoutes } from "../src/features/shell/navigation";

// Compatibilidade de tipos nos dois sentidos: o v1 validado é exatamente o MessageBlock em produção.
const toProduction = (block: BlockV1): MessageBlock => block;
const fromProduction = (block: MessageBlock): BlockV1 => block;
void toProduction; void fromProduction;

const V1: MessageBlock[] = [
  { kind: "text", text: "Encontrei 3 contas vencidas." },
  { kind: "attachment", files: [{ name: "nota.xml", size: "18 KB" }] },
  { kind: "table", title: "Contas vencidas", columns: [{ key: "c", label: "Cliente" }, { key: "v", label: "Valor", numeric: true }], rows: [{ c: "Cliente A", v: "R$ 10,00" }], footer: "Total: R$ 10,00" },
  { kind: "task", taskId: "t1", title: "Cobrança", status: "aguardando aprovação", steps: [{ label: "Consultar", state: "done" }] },
  { kind: "approval", approvalId: "a1", title: "Enviar cobrança", description: "E-mail cordial", impact: "E-mail externo", risk: "médio", status: "pendente", amount: 9870, reviewHref: "/aprovacoes" },
  { kind: "evidence", items: [{ label: "Conta Azul", detail: "sincronizado às 08:40" }] },
  { kind: "report", title: "Resumo", summary: "3 fornecedores" },
  { kind: "capability", capability: "Lançamento de notas fiscais", stage: "planned", note: "Previsto na Fase 3." },
];

const SOURCE = { kind: "runtime", label: "Conta Azul · contas a pagar", ref: "act-1" } as const;
const V2_ONLY: Record<Exclude<BlockKind, MessageBlock["kind"]>, Record<string, unknown>> = {
  metric: { kind: "metric", items: [{ label: "A pagar", value: 1200.5, format: "currency" }], source: SOURCE },
  chart: { kind: "chart", title: "Saldo", type: "bar", unit: "currency", series: [{ key: "s", label: "Saldo" }], points: [{ label: "S1", values: { s: 10 } }, { label: "S2", values: { s: -5 } }], reference: { label: "Mínimo", value: 3 }, source: SOURCE },
  timeline: { kind: "timeline", title: "Atividade", events: [{ id: "e1", at: "2026-12-17T09:00:00-03:00", title: "Recebida" }], source: SOURCE },
  checklist: { kind: "checklist", title: "Fechamento", items: [{ id: "c1", label: "Importar extrato", done: true }] },
  comparison: { kind: "comparison", title: "Formas de pagamento", rows: [{ key: "t", label: "Total", type: "currency" }], options: [{ id: "a", label: "À vista", facts: { t: 10 } }, { id: "b", label: "Parcelado", facts: { t: 12 } }], source: SOURCE },
  document: { kind: "document", fileId: "f1", name: "nf.xml", mime: "application/xml", fields: [{ label: "Valor", value: "R$ 10,00", confidence: 0.5 }] },
  artifact: { kind: "artifact", taskId: "t1", files: [{ fileId: "f2", name: "relatorio.pdf", kind: "pdf", href: "/arquivos/f2" }] },
  integration: { kind: "integration", provider: "conta-azul", label: "Conta Azul", status: "requires_reauth", reconnectHref: "/configuracoes?tab=integracoes" },
  form: { kind: "form", title: "Delegar", fields: [{ name: "title", label: "Tarefa", type: "text", required: true }], submit: { type: "task.delegate", employeeId: "e1" }, submitLabel: "Delegar" },
};

test("aiui: contrato v1 continua válido, sem mudança de formato", () => {
  for (const block of V1) assert.deepEqual(blockSchemaV1.parse(block), block, block.kind);
  assert.equal(new Set(V1.map((block) => block.kind)).size, 8);
});

test("aiui: todo tipo tem renderizador, origem declarada e texto legível", () => {
  assert.deepEqual(Object.keys(PART_RENDERERS).sort(), [...BLOCK_KINDS].sort());
  assert.deepEqual(Object.keys(BLOCK_ORIGIN).sort(), [...BLOCK_KINDS].sort());
  const parts: MessagePart[] = [...V1 as Record<string, unknown>[], ...Object.values(V2_ONLY)].map((block, index) => ({ id: `p${index}`, state: "ready", block: blockSchemaV2.parse(block.kind === "table" ? { ...block, rows: [{ id: "r1", cells: { c: "Cliente A", v: 10 } }], source: SOURCE } : block) }));
  assert.equal(parts.length, BLOCK_KINDS.length);
  const html = renderToStaticMarkup(<MessageParts parts={parts} />);
  for (const kind of BLOCK_KINDS) assert.match(html, new RegExp(`data-kind="${kind}"`), kind);
  for (const part of parts) assert.ok(partToText(part).length > 0);
});

test("aiui: dados reais exigem referência; demonstração e ilustrativo aparecem rotulados", () => {
  assert.equal(blockSchemaV2.safeParse({ ...V2_ONLY.metric, source: { kind: "runtime", label: "x" } }).success, false);
  const demo = blockSchemaV2.parse({ ...V2_ONLY.metric, source: { kind: "demo", label: "Tenant de demonstração" } });
  const html = renderToStaticMarkup(<MessageParts parts={[{ id: "d", state: "ready", block: demo }]} />);
  assert.match(html, /Demonstração/);
  assert.match(html, /Fonte: Tenant de demonstração/);
});

test("aiui: saída do modelo — só blocos de apresentação, sem HTML, sem links externos", () => {
  const result = acceptModelBlocks([
    { kind: "text", text: "ok" },
    { kind: "html", html: "<script>alert(1)</script>" },
    { kind: "approval", approvalId: "x", title: "Pagar", description: "…", impact: "…", risk: "baixo", status: "aprovada" },
    { kind: "task", taskId: "x", title: "Feita", status: "concluída", steps: [] },
    { kind: "report", title: "R", summary: "s", href: "javascript:alert(1)" },
    { kind: "report", title: "R", summary: "s", href: "https://exemplo.com" },
    { kind: "report", title: "R", summary: "s", href: "//exemplo.com" },
    { kind: "metric", items: [{ label: "Faturamento", value: 1, format: "currency" }], source: { kind: "illustrative", label: "x" } },
    V2_ONLY.metric,
  ]);
  assert.deepEqual(result.parts.map((part) => part.state === "ready" && part.block.kind), ["text", "metric"]);
  assert.equal(result.rejected.length, 7);
  assert.match(result.rejected[0].reason, /tipo de bloco desconhecido/);
  assert.match(result.rejected[1].reason, /só pode ser montado pelo servidor/);
  assert.match(result.rejected[2].reason, /só pode ser montado pelo servidor/);
  assert.match(result.rejected[6].reason, /fonte "illustrative" não permitida/);
  for (const file of readdirSync("src/components/interactive-ui")) assert.doesNotMatch(readFileSync(`src/components/interactive-ui/${file}`, "utf8"), /dangerouslySetInnerHTML|innerHTML|eval\(/, file);
});

test("aiui: leitura de messages.metadata — v1, v2 e lixo, sem lançar", () => {
  const v1 = readMessageMetadata({ blocks: [V1[0], V1[2], { kind: "nada" }] });
  assert.equal(v1.parts.length, 2);
  assert.equal(v1.rejected.length, 1);
  const table = v1.parts[1];
  assert.ok(table.state === "ready" && table.block.kind === "table" && table.block.rows[0].id === "0" && table.block.source.kind === "local");

  const v2 = readMessageMetadata({ aiui: 2, parts: [{ id: "a", state: "loading", kind: "table", label: "Carregando" }, { id: "b", state: "ready", block: { kind: "html" } }] });
  assert.deepEqual(v2.parts.map((part) => part.state), ["loading"]);
  assert.equal(v2.rejected.length, 1);

  for (const garbage of [null, undefined, "x", 42, [], { blocks: "x" }, { aiui: 99, parts: [] }]) assert.deepEqual(readMessageMetadata(garbage).parts, []);
});

test("aiui: estados de uma parte (carregando, erro, indisponível) são acessíveis", () => {
  const parts = [
    { id: "l", state: "loading", kind: "table", label: "Carregando contas" },
    { id: "e", state: "error", kind: "chart", message: "Falhou", retryable: true },
    { id: "u", state: "unavailable", kind: "metric", reason: "Conecte o Conta Azul", href: "/configuracoes?tab=integracoes" },
  ].map((part) => partSchema.parse(part));
  const html = renderToStaticMarkup(<MessageParts parts={parts} />);
  assert.match(html, /role="status" aria-busy="true"/);
  assert.match(html, /Carregando contas/);
  assert.match(html, /role="alert"/);
  assert.match(html, /disabled=""[^>]*>.*Tentar de novo/, "sem onRetry o botão fica desabilitado");
  assert.match(html, /href="\/configuracoes\?tab=integracoes"/);
});

test("aiui: eventos atualizam só o que existe, são idempotentes e não concluem sem evidência", () => {
  const parts: MessagePart[] = [
    { id: "t", state: "ready", block: blockSchemaV2.parse(V1[3]) },
    { id: "a", state: "ready", block: blockSchemaV2.parse(V1[4]) },
  ];
  const noEvidence = applyRuntimeEvent(parts, { type: "task.status", seq: 1, taskId: "t1", status: "concluída" });
  assert.equal(noEvidence.outcome, "refused");
  assert.equal(noEvidence.parts, parts);

  const approved = applyRuntimeEvent(parts, { type: "approval.resolved", seq: 2, approvalId: "a1", status: "aprovada" });
  assert.equal(approved.outcome, "applied");
  assert.equal(applyRuntimeEvent(approved.parts, { type: "approval.resolved", seq: 2, approvalId: "a1", status: "aprovada" }, approved.seq).outcome, "ignored", "mesmo seq não reaplica");

  assert.equal(applyRuntimeEvent(parts, { type: "task.status", seq: 3, taskId: "outra", status: "executando" }).outcome, "ignored");
  assert.equal(applyRuntimeEvent(parts, { type: "task.status", seq: 4, taskId: "t1", status: "inventado" }).outcome, "refused");

  const simulated = applyRuntimeEvent(parts, { type: "action.succeeded", seq: 5, taskId: "t1", actionId: "x1", capability: "email.send", provider: "Google", externalId: "m1", simulated: true });
  const evidence = simulated.parts.at(-1);
  assert.ok(evidence?.state === "ready" && evidence.block.kind === "evidence");
  assert.match(JSON.stringify(evidence), /simulad/);

  const done = applyRuntimeEvent(parts, { type: "task.status", seq: 6, taskId: "t1", status: "concluída", evidence: [{ actionId: "x1", externalId: "m1" }] });
  assert.equal(done.outcome, "applied");
  assert.ok(done.parts[0].state === "ready" && done.parts[0].block.kind === "task" && done.parts[0].block.status === "concluída");
});

test("aiui: ações só por rotas existentes, com idempotência", () => {
  const resolve = resolveAction({ type: "approval.resolve", approvalId: "a1" }, { type: "approval.resolve", decision: "aprovada" });
  assert.ok(!("error" in resolve));
  assert.equal(resolve.method, "PATCH");
  assert.equal(resolve.path, "/api/approvals/a1");
  assert.equal(resolve.idempotencyKey, "approval:a1:aprovada");

  const delegate = (title: string) => resolveAction({ type: "task.delegate", employeeId: "e1" }, { type: "task.delegate", title, description: "Detalhes da tarefa", priority: "media" });
  const first = delegate("Conciliar"); const again = delegate("Conciliar"); const other = delegate("Outra");
  assert.ok(!("error" in first) && !("error" in again) && !("error" in other));
  assert.equal(first.idempotencyKey, again.idempotencyKey);
  assert.notEqual(first.idempotencyKey, other.idempotencyKey);

  const execute = resolveAction({ type: "integration.execute", approvalId: "a1" }, { type: "integration.execute" });
  assert.ok(!("error" in execute) && execute.confirm, "ação externa pede confirmação");
  assert.ok("error" in resolveAction({ type: "approval.request", taskId: "t", actionType: "x" }, { type: "approval.request", reason: "r" }), "sem rota ainda: bloqueado até a Fase 1");
  assert.ok("error" in resolveAction({ type: "approval.resolve", approvalId: "a1" }, { type: "integration.execute" }));

  for (const route of ["src/app/api/approvals/[id]/route.ts", "src/app/api/integrations/approvals/[id]/execute/route.ts", "src/app/api/tasks/route.ts"]) assert.ok(existsSync(route), route);
});

test("aiui: protótipo isolado (só em dev, fora do menu, sem backend, dados marcados e validados)", async () => {
  const dir = "src/app/design-system/interactive-ui";
  const page = readFileSync(`${dir}/page.tsx`, "utf8");
  assert.match(page, /if \(process\.env\.NODE_ENV === "production"\) notFound\(\);/);
  assert.match(page, /index: false/);
  const sources = ["page.tsx", "prototype.tsx", "fixtures.ts"].map((file) => readFileSync(`${dir}/${file}`, "utf8")).join("\n")
    + ["contracts.ts", "events.ts", "actions.ts"].map((file) => readFileSync(`src/features/interactive-ui/${file}`, "utf8")).join("\n");
  assert.doesNotMatch(sources, /fetch\(|useDemo|@\/lib\/supabase|createClient/, "nem o protótipo nem o contrato chamam o backend");
  assert.match(readFileSync(`${dir}/prototype.tsx`, "utf8"), /Protótipo isolado · dados ilustrativos · nenhuma ação é executada/);
  const fixtures = await import("../src/app/design-system/interactive-ui/fixtures");
  for (const message of [...fixtures.CASH_MESSAGE, ...fixtures.COLLECTION_MESSAGE, ...fixtures.TOOLS_MESSAGE, fixtures.STATES_MESSAGE]) {
    for (const part of message.parts) if (part.state === "ready" && "source" in part.block) assert.equal(part.block.source.kind, "illustrative");
  }
  assert.ok(!shellRoutes.some((item) => item.href.startsWith("/design-system")), "o protótipo não entra no menu do produto");
});

// I1: o chat em produção passa a usar o contrato, com o mesmo visual.
test("aiui I1: trabalho do funcionário vira partes validadas, com id estável", async () => {
  const { employeeWorkBlocks, employeeWorkParts } = await import("../src/features/conversation/work");
  const task = (id: string, status: string) => ({ id, employeeId: "ana", title: `Tarefa ${id}`, description: "", priority: "média", status, dueAt: "", requiresApproval: true, createdAt: "" }) as never;
  const approval = (id: string, taskId: string, description = "Enviar cobrança") => ({ id, taskId, employeeId: "ana", title: `Aprovação ${id}`, description, impact: "R$ 10", risk: "médio", status: "pendente", amount: 10, requestedAt: "" }) as never;
  const tasks = [task("t1", "executando"), task("t2", "aguardando aprovação")];
  const approvals = [approval("a1", "t2")];

  const parts = employeeWorkParts("ana", tasks, approvals);
  assert.deepEqual(parts.map((part) => `${part.id}:${part.state}`), ["approval:a1:ready", "task:t1:ready"]);
  // Mesmos blocos de antes: a I1 não muda o que aparece.
  assert.deepEqual(parts.map((part) => part.state === "ready" && part.block), employeeWorkBlocks("ana", tasks, approvals));
  for (const part of parts) assert.ok(partSchema.safeParse(part).success);

  // Dado fora do contrato: não some nem quebra a conversa; aponta para a tela própria.
  const [broken] = employeeWorkParts("ana", [], [approval("a2", "t9", "   ")]);
  assert.equal(broken.state, "unavailable");
  assert.ok(broken.state === "unavailable" && broken.href === "/pendencias" && /Central de pendências/.test(broken.reason));
  const [badTask] = employeeWorkParts("ana", [{ ...(task("t3", "executando") as object), title: "" } as never], []);
  assert.ok(badTask.state === "unavailable" && badTask.href === "/pendencias");

  // Visual igual: cada parte pronta renderiza exatamente o bloco de produção.
  const { MessageBlocks } = await import("../src/components/conversation/message-blocks");
  const actions = { onApprovalDecision: () => {} };
  const html = renderToStaticMarkup(<MessageParts parts={parts} actions={actions} />);
  for (const part of parts) if (part.state === "ready") assert.ok(html.includes(renderToStaticMarkup(<MessageBlocks blocks={[part.block as MessageBlock]} actions={actions} />)));
  assert.match(html, /data-kind="approval" data-state="ready"/);

  const page = readFileSync("src/app/(app)/chat/[employee]/page.tsx", "utf8");
  assert.match(page, /<MessageParts parts=\{work\}/);
  assert.doesNotMatch(page, /<MessageBlocks /, "o chat não tem mais um segundo caminho de renderização");
});
