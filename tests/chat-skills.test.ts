/** Habilidades, atividades, arquivos e pedidos de autorização da conversa (docs/architecture/AFTERME_ENGINE.md). */
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test, { after, before } from "node:test";
import { inflateRawSync } from "node:zlib";
import { z } from "zod";
import { PDFDocument } from "pdf-lib";
import type { AIProvider, ModelStreamEvent, StreamTurnInput } from "../src/agents/core/contracts";
import { artifactName, readArtifact, saveArtifact } from "../src/agents/artifacts/store";
import { employeeBrains, getBrain } from "../src/agents/brains/registry";
import type { EngineAccess } from "../src/agents/engine/access";
import { ToolDelivery, ToolInputError, type ChatTool } from "../src/agents/engine/contracts";
import { toolsFor } from "../src/agents/engine/employee-directory";
import type { EngineEvent, TurnInput } from "../src/agents/engine/employee-engine";
import { engineStream, type FinishedReply } from "../src/agents/engine/responses";
import { executeTool } from "../src/agents/engine/run-tool";
import { runSkillTool } from "../src/agents/engine/skill-run";
import { AIProviderError } from "../src/agents/providers/errors";
import { OpenAIResponsesProvider } from "../src/agents/providers/openai-responses-provider";
import { buildPdf } from "../src/features/artifacts/pdf";
import { buildXlsx } from "../src/features/artifacts/xlsx";
import { readChatEvents } from "../src/features/conversation/ask-employee";
import { todayInBrazil, type FinanceSnapshot } from "../src/features/finance/finance-snapshot";
import { NO_CAPABILITIES, SKILL_OWNERS, isReady, matchSkill, skillMessage, skillsFor, skillsOf, suggestedSkills } from "../src/features/skills/registry";

const TODAY = todayInBrazil();
const day = (offset: number) => new Date(Date.parse(`${TODAY}T12:00:00Z`) + offset * 86_400_000).toISOString().slice(0, 10);
const br = (iso: string) => iso.split("-").reverse().join("/");
const LOCAL: EngineAccess = { mode: "local", actor: "dono" };

/* Tudo que grava em disco roda numa pasta temporária: nunca em .crewos-data do projeto. */
const project = process.cwd();
let directory = "";
before(async () => { directory = await mkdtemp(path.join(tmpdir(), "afterme-skills-")); process.chdir(directory); });
after(async () => { process.chdir(project); await rm(directory, { recursive: true }); });

const entry = (patch: Partial<FinanceSnapshot["entries"][number]>): FinanceSnapshot["entries"][number] => ({ direction: "payable", counterparty: "Fornecedor A", description: "Boleto", amount: 100, paidAmount: 0, dueDate: day(5), status: "open", category: "Materiais", ...patch });
const snapshot = (patch: Partial<FinanceSnapshot> = {}): FinanceSnapshot => ({ entries: [], balances: [], documents: [], tasks: [], approvals: [], company: "Empresa X", ...patch });
const employee = (key: string) => { const brain = getBrain(key)!; return { id: key.split("-")[0], name: brain.displayName, role: brain.role, department: brain.department, skills: [], brain }; };
const toolOf = async (key: string, name: string, data = snapshot()) => { const tool = (await toolsFor(LOCAL, employee(key), data)).find((item) => item.name === name); assert.ok(tool, name); return tool; };
const deliver = async (key: string, name: string, input: unknown = {}, data = snapshot()) => { const result = await (await toolOf(key, name, data)).execute(input); assert.ok(result instanceof ToolDelivery); return result; };
const collect = async (events: AsyncIterable<EngineEvent>) => { const all: EngineEvent[] = []; for await (const event of events) all.push(event); return all; };
const fileIds = (delivery: ToolDelivery) => delivery.parts.flatMap((part) => part.state === "ready" && part.block.kind === "artifact" ? part.block.files : []);

/** Leitor de ZIP pelo diretório central, independente do gerador. */
function unzip(data: Buffer) {
  const end = data.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  const files: Record<string, string> = {};
  for (let i = 0, at = data.readUInt32LE(end + 16); i < data.readUInt16LE(end + 10); i += 1) {
    assert.equal(data.readUInt32LE(at), 0x02014b50);
    const size = data.readUInt32LE(at + 20); const nameLength = data.readUInt16LE(at + 28); const local = data.readUInt32LE(at + 42);
    const name = data.subarray(at + 46, at + 46 + nameLength).toString();
    assert.equal(data.readUInt32LE(local), 0x04034b50);
    const start = local + 30 + data.readUInt16LE(local + 26) + data.readUInt16LE(local + 28);
    files[name] = inflateRawSync(data.subarray(start, start + size)).toString("utf8");
    assert.equal(Buffer.byteLength(files[name]), data.readUInt32LE(at + 24));
    at += 46 + nameLength + data.readUInt16LE(at + 30) + data.readUInt16LE(at + 32);
  }
  return files;
}

/* ------------------------------------------------------------------ registro */

test("registro: toda habilidade ativa tem ferramenta de verdade ou é conduzida pela IA; planejada diz o que falta", async () => {
  const ids = new Set<string>();
  process.env.OPENAI_API_KEY = "k"; process.env.OPENAI_MODEL_IMAGE = "m";
  try {
    for (const key of SKILL_OWNERS) {
      const tools = await toolsFor(LOCAL, employee(key), snapshot());
      for (const skill of skillsOf(key)) {
        assert.ok(!ids.has(skill.id), skill.id); ids.add(skill.id);
        if (skill.stage === "planned") { assert.ok(skill.missing && !skill.tool, skill.id); continue; }
        if (!skill.tool) { assert.ok(skill.requires.includes("ai") && skill.guidance, `${skill.id}: sem ferramenta precisa da IA`); continue; }
        const tool = tools.find((item) => item.name === skill.tool);
        assert.ok(tool, `${skill.id} → ${skill.tool}`);
        // O formulário cobre exatamente os campos da ferramenta.
        const fields = Object.keys((z.toJSONSchema(tool.schema) as { properties: object }).properties).sort();
        assert.deepEqual(skill.attachment ? ["documentId"] : (skill.form ?? []).map((field) => field.name).sort(), fields, skill.id);
      }
      // Ferramenta citada na orientação ao modelo existe para aquela pessoa.
      for (const skill of skillsOf(key)) for (const name of skill.guidance?.match(/\b(gerar|preparar)_\w+/g) ?? []) assert.ok(tools.some((tool) => tool.name === name), `${skill.id}: ${name}`);
    }
  } finally { delete process.env.OPENAI_API_KEY; delete process.env.OPENAI_MODEL_IMAGE; }
  for (const brain of employeeBrains) if (brain.key !== "diretor-crew") assert.ok(skillsFor({ role: brain.role, department: brain.department, name: brain.displayName }).length, brain.key);
});

test("registro: sugestões mostram primeiro o que funciona, nunca o planejado, e o pedido escrito encontra a habilidade", () => {
  for (const key of SKILL_OWNERS) assert.ok(suggestedSkills(skillsOf(key), NO_CAPABILITIES).every((skill) => skill.stage === "active"));
  const ready = suggestedSkills(skillsOf("ana-financeiro"), NO_CAPABILITIES).map((skill) => isReady(skill, NO_CAPABILITIES));
  assert.deepEqual(ready, [true, true, true, false]);
  assert.equal(skillsOf("sofia-atendimento").filter((skill) => isReady(skill, NO_CAPABILITIES)).length, 0, "Sofia depende da IA");
  const find = (key: string, text: string) => matchSkill(text, skillsOf(key))?.id;
  assert.equal(find("ana-financeiro", "Gere um relatório financeiro"), "ana-relatorio");
  assert.equal(find("ana-financeiro", "quanto gastei? mostre as despesas"), "ana-despesas");
  assert.equal(find("ana-financeiro", "prepare as cobranças vencidas"), "ana-cobrancas");
  assert.equal(find("carlos-compras", "compare estes fornecedores"), "carlos-cotacoes");
  assert.equal(find("carlos-compras", "peça uma cotação de cimento"), "carlos-pedir-cotacao");
  assert.equal(find("ana-financeiro", "bom dia"), undefined);
  assert.equal(skillMessage(skillsOf("carlos-compras")[0], { item: "Cimento", propostas: "A; 1\nB; 2" }), "Comparar cotações\nO que está sendo cotado: Cimento\nPropostas recebidas:\nA; 1\nB; 2");
});

/* ------------------------------------------------------------------ atividades */

const tool = (execute: ChatTool["execute"]): ChatTool => ({ name: "t", label: "Consultando", description: "", schema: z.object({}), execute });

test("atividade: aparece antes de a ferramenta terminar e muda com o resultado real", async () => {
  let release = () => {};
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const run = executeTool(tool(async (_input, progress) => { await progress!.step("Gerando o PDF", () => gate); return new ToolDelivery({ output: 1, headline: "ok", detail: "2 arquivos" }); }), {});
  const first = (await run.next()).value as Extract<EngineEvent, { type: "activity" }>;
  const second = (await run.next()).value as Extract<EngineEvent, { type: "activity" }>;
  assert.deepEqual([first.activity.label, first.activity.state, second.activity.label, second.activity.state], ["Consultando", "running", "Gerando o PDF", "running"]);
  const pending = run.next();
  assert.equal(await Promise.race([pending.then(() => "evento"), new Promise((resolve) => setTimeout(() => resolve("nada"), 30))]), "nada", "sem fim não há conclusão");
  release();
  const states = [(await pending).value as Extract<EngineEvent, { type: "activity" }>, (await run.next()).value as Extract<EngineEvent, { type: "activity" }>];
  assert.deepEqual(states.map((event) => [event.activity.id, event.activity.state]), [[second.activity.id, "done"], [first.activity.id, "done"]]);
  assert.equal(states[1].activity.detail, "2 arquivos");
});

test("atividade: falha interna não vaza; dado inválido explica; bloco fora do contrato vira aviso", async () => {
  const log = console.error; console.error = () => undefined;
  try {
    const last = async (execute: ChatTool["execute"]) => { const run = executeTool(tool(execute), {}); const events: EngineEvent[] = []; for (;;) { const next = await run.next(); if (next.done) return { events, result: next.value }; events.push(next.value); } };
    const internal = await last(async () => { throw new Error("senha do banco"); });
    assert.ok(!internal.result.ok);
    assert.doesNotMatch(JSON.stringify(internal), /senha do banco/);
    const input = await last(async () => { throw new ToolInputError("Linha 2: falta o preço."); });
    assert.equal(input.result.headline, "Linha 2: falta o preço.");
    const at = input.events.at(-1)!;
    assert.ok(at.type === "activity" && at.activity.state === "error" && at.activity.detail === "Linha 2: falta o preço.");
    const broken = await last(async () => new ToolDelivery({ output: 1, headline: "ok", parts: [{ id: "x", state: "ready", block: { kind: "artifact", files: [{ fileId: "1", name: "a", kind: "pdf", href: "https://fora.com/a" }] } }] }));
    const part = broken.events.at(-1)!;
    assert.ok(part.type === "part" && part.part.state === "error");
  } finally { console.error = log; }
});

const recorder = { start: async () => ({ finish: async () => undefined }) };
const turnWith = (stream: (input: StreamTurnInput) => AsyncIterable<ModelStreamEvent>): TurnInput => ({ provider: { key: "f", model: "f", streamTurn: stream } as unknown as AIProvider, system: "", messages: [{ role: "user", content: "pedido" }], tools: [], recorder });
const simple = tool(async () => new ToolDelivery({ output: { total: 7 }, headline: "Total 7.", parts: [{ id: "p", state: "ready", block: { kind: "text", text: "t" } }] }));

test("habilidade: sem IA responde a frase exata; com IA o modelo comenta o resultado; se a IA falha, a frase fica", async () => {
  const text = (events: EngineEvent[]) => events.map((event) => event.type === "delta" ? event.text : "").join("");
  assert.equal(text(await collect(runSkillTool({ tool: simple, values: {} }))), "Total 7.");
  let seen = "";
  const commented = await collect(runSkillTool({ tool: simple, values: {}, turn: turnWith(async function* (input) { seen = String(input.messages.at(-1)!.content); yield { type: "text", delta: "São 7 no total." }; yield { type: "completed", truncated: false }; }) }));
  assert.equal(text(commented), "São 7 no total.");
  assert.match(seen, /^pedido[\s\S]*já executada[\s\S]*"total":7/);
  const log = console.error; console.error = () => undefined;
  try { assert.equal(text(await collect(runSkillTool({ tool: simple, values: {}, turn: turnWith(async function* () { throw new AIProviderError("quota"); }) }))), "Total 7."); } finally { console.error = log; }
});

test("streaming: entrega feita antes de a IA falhar é mantida e gravada; sem entrega é erro", async () => {
  const log = console.error; console.error = () => undefined;
  try {
    const read = async (events: AsyncGenerator<EngineEvent>) => {
      const saved: FinishedReply[] = [];
      const response = engineStream(events, new AbortController(), async (reply) => { saved.push(reply); return "m1"; });
      return { saved, events: readChatEvents(await response.text()).events };
    };
    const kept = await read((async function* (): AsyncGenerator<EngineEvent> {
      yield { type: "activity", activity: { id: "a", label: "x", state: "running" } };
      yield { type: "part", part: { id: "p", state: "ready", block: { kind: "text", text: "arquivo" } } };
      throw new AIProviderError("timeout");
    })());
    assert.equal(kept.events.at(-1)!.type, "done");
    assert.match(kept.saved[0].text, /foi concluído, mas não consegui terminar/);
    assert.deepEqual([kept.saved[0].parts.length, kept.saved[0].activities[0].state], [1, "error"], "atividade interrompida não aparece como concluída");
    const lost = await read((async function* (): AsyncGenerator<EngineEvent> { throw new AIProviderError("timeout"); })());
    assert.deepEqual([lost.events.at(-1)!.type, lost.saved.length], ["error", 0]);
  } finally { console.error = log; }
});

/* ------------------------------------------------------------------ arquivos */

test("planilha: arquivo válido, números de verdade e texto de terceiros nunca vira fórmula", () => {
  const files = unzip(buildXlsx([
    { name: "Contas: 2026/12", columns: [{ label: "Nome" }, { label: "Valor", type: "currency" }, { label: "Data", type: "date" }], rows: [["=HYPERLINK(\"http://x\")", 10.5, "2026-12-18"], ["A & <B>\u0001", null, "sem data"]] },
    { name: "Contas: 2026/12", columns: [{ label: "x" }], rows: [] },
  ]));
  assert.deepEqual(Object.keys(files), ["[Content_Types].xml", "_rels/.rels", "xl/workbook.xml", "xl/_rels/workbook.xml.rels", "xl/styles.xml", "xl/worksheets/sheet1.xml", "xl/worksheets/sheet2.xml"]);
  const sheet = files["xl/worksheets/sheet1.xml"];
  assert.doesNotMatch(sheet, /<f>/);
  assert.match(sheet, /<t xml:space="preserve">=HYPERLINK\(&quot;http/);
  assert.match(sheet, /<c r="B2" s="2"><v>10.5<\/v>/);
  assert.match(sheet, /<c r="C2" s="3"><v>46374<\/v>/, "18/12/2026 no número serial do Excel");
  assert.match(sheet, /A &amp; &lt;B&gt;<\/t>/);
  const names = [...files["xl/workbook.xml"].matchAll(/<sheet name="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(new Set(names).size, 2);
  assert.ok(names.every((name) => name.length <= 31 && !/[\\/?*[\]:]/.test(name)));
});

test("PDF: abre, pagina tabela longa e não quebra com emoji nem palavra enorme", async () => {
  const bytes = await buildPdf({ title: "Relatório — ação 🚀", blocks: [{ type: "heading", text: "Seção" }, { type: "text", text: "x".repeat(400) }, { type: "list", items: ["um", "dois"] }, { type: "table", columns: [{ label: "Nome" }, { label: "Valor", numeric: true }], rows: Array.from({ length: 120 }, (_, index) => [`Conta ${index}`, "R$\u00a010,00"]) }], footer: "Empresa X" });
  assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
  const doc = await PDFDocument.load(bytes);
  assert.ok(doc.getPageCount() >= 3);
  assert.equal(doc.getTitle(), "Relatório — ação 🚀");
});

test("armazenamento local: só o dono lê, id malformado nunca chega ao disco e o nome é limpo", async () => {
  const file = await saveArtifact(LOCAL, { name: "../../Relatório: \"final\"\r\n", kind: "pdf", bytes: Buffer.from("%PDF-1"), employeeId: "ana" });
  assert.equal(file.name, "Relatório final.pdf");
  assert.equal((await (await readArtifact(LOCAL, file.fileId))!.bytes()).toString(), "%PDF-1");
  assert.equal(await readArtifact({ mode: "local", actor: "outro" }, file.fileId), undefined);
  for (const id of ["../segredo", "..%2Fsegredo", `${file.fileId}/..`, ""]) assert.equal(await readArtifact(LOCAL, id), undefined);
  assert.equal(artifactName("....", "image"), "arquivo.png");
  assert.ok(existsSync(path.join(directory, ".crewos-data", "artifacts", `${file.fileId}.json`)));
});

test("armazenamento conectado: pasta da empresa, leitura filtrada por empresa e pessoa, e nada órfão se o registro falha", async () => {
  const uploads: string[] = []; const removed: string[] = []; const filters: Record<string, unknown> = {};
  let failInsert = false;
  let row: Record<string, unknown> | undefined;
  const admin = {
    storage: { from: () => ({ upload: async (key: string) => { uploads.push(key); return { error: null }; }, remove: async (keys: string[]) => { removed.push(...keys); return { error: null }; }, download: async () => ({ data: new Blob(["conteudo"]), error: null }) }) },
    from: () => ({ insert: async (value: Record<string, unknown>) => { row = value; return { error: failInsert ? new Error("sem tabela") : null }; } }),
  };
  const chain = { select: () => chain, eq: (key: string, value: unknown) => { filters[key] = value; return chain; }, maybeSingle: async () => ({ data: row && filters.organization_id === row.organization_id && filters.created_by === row.created_by ? row : null, error: null }) };
  const access = (organizationId: string, userId = "u1") => ({ mode: "connected", admin, db: { from: () => chain }, organizationId, userId, actor: "x" }) as unknown as EngineAccess;
  const file = await saveArtifact(access("org-a"), { name: "r", kind: "pdf", bytes: Buffer.from("x"), employeeId: "e" });
  assert.deepEqual(uploads, [`org-a/${file.fileId}.pdf`]);
  assert.equal((await (await readArtifact(access("org-a"), file.fileId))!.bytes()).toString(), "conteudo");
  assert.equal(await readArtifact(access("org-b"), file.fileId), undefined, "outra empresa");
  assert.equal(await readArtifact(access("org-a", "u2"), file.fileId), undefined, "colega");
  failInsert = true;
  await assert.rejects(() => saveArtifact(access("org-a"), { name: "r", kind: "pdf", bytes: Buffer.from("x"), employeeId: "e" }));
  assert.deepEqual(removed, [uploads[1]]);
});

/* ------------------------------------------------------------------ ferramentas */

test("Ana: fluxo de caixa, despesas e relatório com os totais exatos; sem dados não gera arquivo", async () => {
  const data = snapshot({ entries: [entry({ amount: 0.1 }), entry({ amount: 0.2 }), entry({ amount: 50, category: "Aluguel", paidAmount: 50, status: "paid" }), entry({ direction: "receivable", amount: 1000, counterparty: "Cliente" }), entry({ amount: 30, dueDate: day(-3), status: "overdue" })] });
  const cash = await deliver("ana-financeiro", "analisar_fluxo_de_caixa", {}, data);
  assert.match(cash.input.headline, /R\$ 1\.000,00 de entradas e R\$ 0,30 de saídas: resultado de R\$ 999,70.*vencidos.*R\$ 30,00 a pagar/);
  assert.deepEqual(cash.parts.map((part) => part.state === "ready" && part.block.kind), ["metric", "chart"]);
  const expenses = await deliver("ana-financeiro", "consultar_despesas", {}, data);
  assert.match(expenses.input.headline, /4 despesas cadastradas, somando R\$ 80,30; R\$ 30,30 ainda em aberto.*Aluguel/);
  const files = fileIds(await deliver("ana-financeiro", "gerar_relatorio_financeiro", {}, data));
  assert.deepEqual(files.map((file) => file.kind), ["pdf", "spreadsheet"]);
  const pdf = await readArtifact(LOCAL, files[0].fileId);
  assert.ok((await PDFDocument.load(await pdf!.bytes())).getPageCount() >= 1);
  const xlsx = await readArtifact(LOCAL, files[1].fileId);
  assert.match(unzip(await xlsx!.bytes())["xl/worksheets/sheet1.xml"], /Vencida/);
  assert.equal(xlsx!.preview[0].rows.length, 5);
  for (const name of ["analisar_fluxo_de_caixa", "consultar_despesas", "gerar_relatorio_financeiro"]) await assert.rejects(() => deliver("ana-financeiro", name), ToolInputError);
});

test("Carlos: compara pelo custo total, diz o que falta e recusa valor ambíguo com o número da linha", async () => {
  const run = (propostas: string) => deliver("carlos-compras", "comparar_cotacoes", { item: "Cimento", propostas });
  const result = await run("Alfa; 1500,00; 80,00; 7; 28 dias\nBeta; R$ 1.420,00; 150,00; 12 dias; à vista\nGama; 1600;;;");
  assert.match(result.input.headline, /menor custo total é de Beta: R\$ 1\.570,00.*mais rápida é de Alfa, em 7 dias.*Falta informar frete de Gama e prazo de Gama.*nenhum pedido foi feito/);
  assert.equal(fileIds(result).length, 1);
  assert.match((await run("A; 100; 10\nB; 110; 0")).input.headline, /Empate.*A e B/);
  await assert.rejects(() => run("Alfa; 1.500\nBeta; 2"), /Linha 1: preço "1\.500" tem valor ambíguo/);
  await assert.rejects(() => run("Alfa; 100"), /pelo menos duas/);
  await assert.rejects(() => run("Alfa; 100\nBeta"), /Linha 2: falta o preço de Beta/);
});

test("Lucas: valor em aberto e negócios parados; etapa ou data inválida não passa", async () => {
  const run = (oportunidades: string) => deliver("lucas-comercial", "organizar_oportunidades", { oportunidades });
  const result = await run(`Paula; Obra; 12000; Proposta; ${br(day(-10))}\nJoão; Casa; ; NOVO;\nRita; Vila; 500; negociacao; ${br(day(-1))}\nLeo; Z; 900; ganho; ${br(day(-30))}`);
  assert.match(result.input.headline, /3 oportunidades abertas, somando R\$ 12\.500,00\. 1 está sem valor.*2 precisam de contato: João e Paula/);
  await assert.rejects(() => run("Paula; Obra; 1; quase lá"), /etapa "quase lá" não existe/);
  await assert.rejects(() => run("Paula; Obra; 1; novo; 31/02/2026"), /não é uma data válida/);
  await assert.rejects(() => run(`Paula; Obra; 1; novo; ${br(day(2))}`), /no futuro/);
});

test("Marta: documentos com o que falta e obrigações por vencimento, sem inventar calendário", async () => {
  const documents: FinanceSnapshot["documents"] = [
    { fileName: "nf.pdf", status: "processed", type: "invoice", taxId: "12.345.678/0001-90", documentNumber: "10", issueDate: day(-2), amount: 100, counterparty: "Alfa" },
    { fileName: "x.pdf", status: "processed", type: "invoice", amount: 5 }, { fileName: "nf2.pdf", status: "duplicate", type: "invoice" },
  ];
  const organized = await deliver("marta-fiscal", "organizar_documentos_fiscais", {}, snapshot({ documents }));
  assert.match(organized.input.headline, /3 documentos: 1 para conferir e 1 possível duplicidade/);
  await assert.rejects(() => deliver("marta-fiscal", "organizar_documentos_fiscais"), /Ainda não há documentos/);
  const duties = await deliver("marta-fiscal", "controlar_obrigacoes", { obrigacoes: `Folha; ${br(day(3))}; RH\nGuia; ${br(day(-2))}` });
  assert.match(duties.input.headline, /2 obrigações organizadas: 1 vencida e 1 nos próximos 7 dias\. A primeira é Guia.*confirme com a sua contabilidade/);
  await assert.rejects(() => deliver("marta-fiscal", "controlar_obrigacoes", { obrigacoes: "Guia" }), /falta o vencimento de Guia/);
});

test("documentos do modelo: PDF e planilha; linha com coluna faltando é recusada", async () => {
  assert.equal(fileIds(await deliver("julia-marketing", "gerar_documento", { titulo: "Campanha", secoes: [{ titulo: "Conceito", paragrafos: ["Texto"], itens: ["a"] }] }))[0].kind, "pdf");
  assert.equal(fileIds(await deliver("julia-marketing", "gerar_planilha", { titulo: "Calendário", colunas: ["Data", "Tema"], linhas: [["1", "a"]] }))[0].kind, "spreadsheet");
  await assert.rejects(() => deliver("julia-marketing", "gerar_planilha", { titulo: "C", colunas: ["Data", "Tema"], linhas: [["1"]] }), ToolInputError);
});

test("imagem: só PNG de verdade é aceito e a chamada usa o endpoint de imagens", async () => {
  const png = Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), Buffer.from("resto")]);
  let url = ""; let body: Record<string, unknown> = {};
  const provider = (b64: string) => new OpenAIResponsesProvider("modelo-imagem", "k", (async (target, init) => { url = String(target); body = JSON.parse(String(init?.body)); return Response.json({ data: [{ b64_json: b64 }] }); }) as typeof fetch, "https://api.teste/v1");
  assert.deepEqual((await provider(png.toString("base64")).generateImage({ prompt: "casa", size: "1024x1024" })).bytes, png);
  assert.equal(url, "https://api.teste/v1/images/generations");
  assert.deepEqual(body, { model: "modelo-imagem", prompt: "casa", size: "1024x1024", n: 1 });
  await assert.rejects(() => provider(Buffer.from("<svg onload=x>").toString("base64")).generateImage({ prompt: "casa", size: "1024x1024" }), (error: AIProviderError) => error.code === "invalid_response");
});

/* ------------------------------------------------------------------ autorização */

const receivable = (id: string, customerEmail?: string) => ({ id, customerName: `Cliente ${id}`, customerEmail, document: `NF ${id}`, amount: 100, dueDate: day(-5) });
const googleFile = () => path.join(directory, ".crewos-data", "google-workspace.json");

test("e-mail: sem Gmail nada é preparado e a conversa mostra como conectar", async () => {
  await rm(googleFile(), { force: true });
  for (const [key, name, input] of [
    ["ana-financeiro", "preparar_cobrancas", {}],
    ["carlos-compras", "pedir_cotacao", { fornecedor: "A", email: "a@x.com", item: "x", quantidade: "1", prazo: day(3), especificacoes: null }],
    ["sofia-atendimento", "preparar_resposta_cliente", { cliente: "A", email: "a@x.com", assunto: "Re", texto: "Olá" }],
    ["lucas-comercial", "preparar_followup", { contato: "A", empresa: "B", email: "a@x.com", assunto: "Re", texto: "Olá" }],
  ] as const) {
    const result = await deliver(key, name, input, snapshot({ receivables: [receivable("1", "a@x.com")] }));
    assert.equal(result.state, "error", name);
    assert.equal(result.approvals.length, 0);
    const part = result.parts[0];
    assert.ok(part.state === "ready" && part.block.kind === "integration" && part.block.status === "disconnected" && part.block.reconnectHref === "/configuracoes?tab=integracoes");
  }
  assert.ok(!(await readdir(path.join(directory, ".crewos-data"))).some((name) => name.includes("actions")), "nenhum rascunho gravado");
});

test("e-mail: com Gmail vira pedido de autorização, nunca envio; repetir não duplica e fora da lista é recusado", async () => {
  await mkdir(path.dirname(googleFile()), { recursive: true });
  await writeFile(googleFile(), JSON.stringify({ version: 1, provider: "google-workspace", status: "connected", scopes: [], capabilities: ["email.send"] }));
  process.env.CREWOS_GMAIL_SEND_ALLOWLIST = "ok@x.com";
  const original = globalThis.fetch;
  globalThis.fetch = (async () => { throw new Error("nenhuma ferramenta pode chamar a rede"); }) as typeof fetch;
  try {
    const data = snapshot({ receivables: [receivable("1", "ok@x.com"), receivable("2"), receivable("3", "fora@x.com")] });
    const first = await deliver("ana-financeiro", "preparar_cobrancas", {}, data);
    assert.equal(first.state, "waiting");
    assert.deepEqual(first.approvals.map(({ approval }) => [approval.employeeId, approval.status, approval.amount]), [["ana", "pendente", 100]]);
    assert.match(first.input.headline, /1 cobrança aguarda a sua autorização.*Nada foi enviado.*Cliente 2: cliente sem e-mail.*Cliente 3: e-mail fora da lista/);
    const again = await deliver("ana-financeiro", "preparar_cobrancas", {}, data);
    assert.deepEqual(again.approvals.map(({ approval }) => approval.id), first.approvals.map(({ approval }) => approval.id), "a mesma cobrança volta, não outra");

    const reply = await deliver("sofia-atendimento", "preparar_resposta_cliente", { cliente: "Rita", email: "ok@x.com", assunto: "Re: entrega", texto: "Olá, Rita. Segue a resposta." });
    assert.deepEqual([reply.approvals[0].approval.employeeId, reply.approvals[0].approval.externalActionKind], ["sofia", "support_reply"]);
    const stored = JSON.parse(await readFile(path.join(directory, ".crewos-data", "agent-outbound-email-actions.json"), "utf8"));
    assert.deepEqual([stored.actions[0].body, stored.actions[0].status, stored.actions[0].approvalStatus], ["Olá, Rita. Segue a resposta.", "awaiting_approval", "pending"]);
    await assert.rejects(() => deliver("sofia-atendimento", "preparar_resposta_cliente", { cliente: "Rita", email: "ok@x.com", assunto: "Re", texto: "Olá [preencha o prazo]" }), /campo a preencher/);
    await assert.rejects(() => deliver("lucas-comercial", "preparar_followup", { contato: "A", empresa: "B", email: "fora@x.com", assunto: "Oi", texto: "Olá" }), /lista de envios permitidos/);
    const quote = await deliver("carlos-compras", "pedir_cotacao", { fornecedor: "Alfa", email: "ok@x.com", item: "Cimento", quantidade: "10", prazo: day(3), especificacoes: null });
    assert.equal(quote.approvals[0].approval.externalActionKind, "supplier_quote_request");
  } finally { globalThis.fetch = original; delete process.env.CREWOS_GMAIL_SEND_ALLOWLIST; await rm(googleFile(), { force: true }); }
});
