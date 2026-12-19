import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import type { AIProvider, ModelStreamEvent, StreamTurnInput } from "../src/agents/core/contracts";
import { anaFinanceiroBrain } from "../src/agents/brains/ana-financeiro";
import { carlosComprasBrain } from "../src/agents/brains/carlos-compras";
import { resolveEmployeeBrain } from "../src/agents/brains/registry";
import { buildConversationWindow } from "../src/agents/engine/context";
import { loadEmployee, toolsFor } from "../src/agents/engine/employee-directory";
import { MAX_TOOL_ROUNDS, runEmployeeTurn, type EngineEvent } from "../src/agents/engine/employee-engine";
import { buildEmployeeSystemPrompt, requiresModel } from "../src/agents/engine/identity";
import { localRecorder, type RunResult, type UsageRecorder } from "../src/agents/engine/usage-recorder";
import type { EngineAccess } from "../src/agents/engine/access";
import { AIProviderError } from "../src/agents/providers/errors";
import { modelForRoute } from "../src/agents/providers/model-router";
import { OpenAIResponsesProvider } from "../src/agents/providers/openai-responses-provider";
import { createProvider, isAIConfigured } from "../src/agents/providers/provider-registry";
import { financeTools, type FinanceArea } from "../src/agents/tools/finance-tools";
import { snapshotSchema, todayInBrazil, type FinanceSnapshot } from "../src/features/finance/finance-snapshot";
import { askEmployee, readChatEvents } from "../src/features/conversation/ask-employee";
import { mergeServerHistory } from "../src/features/conversation/chat-store";

/* ------------------------------------------------------------------ apoio */

const TODAY = "2026-12-18";
const entry = (patch: Partial<FinanceSnapshot["entries"][number]>): FinanceSnapshot["entries"][number] => ({ direction: "payable", counterparty: "Fornecedor A", description: "Boleto", amount: 100, paidAmount: 0, dueDate: "2026-12-20", status: "open", category: "Geral", ...patch });
const snapshot = (entries: FinanceSnapshot["entries"], patch: Partial<FinanceSnapshot> = {}): FinanceSnapshot => ({ entries, balances: [], documents: [], tasks: [], approvals: [], ...patch });
const tools = (data: FinanceSnapshot, denied: FinanceArea[] = []) => financeTools({ load: async () => data, denied: new Set(denied), today: TODAY, label: "teste" }, anaFinanceiroBrain);
const call = async (data: FinanceSnapshot, name: string, input: unknown = {}, denied: FinanceArea[] = []) => {
  const tool = tools(data, denied).find((item) => item.name === name);
  assert.ok(tool, `ferramenta ${name}`);
  return JSON.stringify(await tool.execute(tool.schema.parse(input))).replace(/\u00a0/g, " ");
};

function memoryRecorder() {
  const runs: (RunResult & { model: string })[] = [];
  const recorder: UsageRecorder = { start: async ({ model }) => ({ finish: async (result) => { runs.push({ model, ...result }); } }) };
  return { runs, recorder };
}
function scripted(rounds: (ModelStreamEvent[] | Error)[]) {
  const requests: StreamTurnInput[] = [];
  const provider = {
    key: "fake", model: "fake-1",
    async *streamTurn(input: StreamTurnInput) {
      requests.push({ ...input, messages: [...input.messages] });
      const round = rounds[Math.min(requests.length, rounds.length) - 1];
      if (round instanceof Error) throw round;
      yield* round;
    },
  } as unknown as AIProvider;
  return { provider, requests };
}
const completed = (input = 10, output = 5): ModelStreamEvent => ({ type: "completed", usage: { input, output }, truncated: false, providerState: [{ type: "opaque" }] });
const collect = async (events: AsyncIterable<EngineEvent>) => { const all: EngineEvent[] = []; for await (const event of events) all.push(event); return all; };
const sse = (events: unknown[]) => events.map((event) => `event: x\ndata: ${JSON.stringify(event)}\n\n`).join("");
const streamResponse = (text: string, size = 7) => {
  const bytes = new TextEncoder().encode(text);
  // Pedaços pequenos cortam eventos e acentos no meio, como a rede faz.
  return new Response(new ReadableStream({ start(controller) { for (let i = 0; i < bytes.length; i += size) controller.enqueue(bytes.slice(i, i + size)); controller.close(); } }), { headers: { "Content-Type": "text/event-stream" } });
};
const drain = async (stream: AsyncIterable<ModelStreamEvent>) => { const all: ModelStreamEvent[] = []; for await (const event of stream) all.push(event); return all; };

/* ------------------------------------------------------------------ provedor */

test("provider: streaming entrega texto, ferramentas, consumo e estado do raciocínio", async () => {
  let body: Record<string, unknown> = {};
  const output = [{ type: "reasoning", encrypted_content: "x" }, { type: "function_call", call_id: "c1", name: "resumo_financeiro", arguments: "{}" }];
  const fetcher: typeof fetch = async (_url, init) => {
    body = JSON.parse(String(init?.body));
    return streamResponse(sse([
      { type: "response.created" }, { type: "response.output_text.delta", delta: "Olá, " }, { type: "response.output_text.delta", delta: "gestão" },
      { type: "response.output_item.done", item: output[1] },
      { type: "response.completed", response: { id: "resp_1", output, usage: { input_tokens: 20, output_tokens: 8, input_tokens_details: { cached_tokens: 4 }, output_tokens_details: { reasoning_tokens: 3 } } } },
    ]));
  };
  const events = await drain(new OpenAIResponsesProvider("gpt-5.6-terra", "k", fetcher).streamTurn({ system: "S", messages: [{ role: "user", content: "oi" }, { role: "tool_request", content: "", calls: [], providerState: output }, { role: "tool_result", callId: "c1", content: "{}" }], tools: [{ name: "resumo_financeiro", description: "d", parameters: {} }] }));
  assert.equal(events.filter((event) => event.type === "text").map((event) => event.type === "text" && event.delta).join(""), "Olá, gestão");
  assert.deepEqual(events.find((event) => event.type === "tool_call"), { type: "tool_call", call: { id: "c1", name: "resumo_financeiro", arguments: "{}" } });
  assert.deepEqual(events.at(-1), { type: "completed", usage: { input: 20, output: 8, cachedInput: 4, reasoning: 3 }, providerRequestId: "resp_1", truncated: false, providerState: output });
  assert.equal(body.store, false);
  assert.deepEqual(body.include, ["reasoning.encrypted_content"]);
  assert.deepEqual(body.input, [{ role: "user", content: "oi" }, ...output, { type: "function_call_output", call_id: "c1", output: "{}" }], "o raciocínio volta junto da chamada");
});

test("provider: modelo sem raciocínio não recebe parâmetros que ele recusa", async () => {
  let body: Record<string, unknown> = {};
  const fetcher: typeof fetch = async (_url, init) => { body = JSON.parse(String(init?.body)); return Response.json({ output_text: "ok" }); };
  await new OpenAIResponsesProvider("gpt-4.1-mini", "k", fetcher).generateText({ system: "", prompt: "" });
  assert.equal(body.reasoning, undefined);
  assert.equal(body.text, undefined);
});

test("provider: erros viram códigos; mensagem pública não vaza o texto do provedor", async () => {
  const failing = (status: number, code: string) => { let calls = 0; const provider = new OpenAIResponsesProvider("gpt-test", "k", async () => { calls += 1; return Response.json({ error: { code, message: "Incorrect API key provided: sk-segredo" } }, { status }); }); return { provider, calls: () => calls }; };
  for (const [status, code, expected, attempts] of [[401, "invalid_api_key", "authentication", 1], [429, "insufficient_quota", "quota", 1], [400, "context_length_exceeded", "context_length", 1], [503, "", "unavailable", 3]] as const) {
    const { provider, calls } = failing(status, code);
    await assert.rejects(() => drain(provider.streamTurn({ system: "", messages: [] })), (error: AIProviderError) => {
      assert.equal(error.code, expected);
      assert.doesNotMatch(error.message, /sk-segredo/);
      return true;
    });
    assert.equal(calls(), attempts, `${status}: só falha passageira é repetida`);
  }
});

test("provider: conexão que cai no meio é erro, não resposta completa", async () => {
  const provider = new OpenAIResponsesProvider("gpt-test", "k", async () => streamResponse(sse([{ type: "response.output_text.delta", delta: "Você deve R$" }])));
  await assert.rejects(() => drain(provider.streamTurn({ system: "", messages: [] })), (error: AIProviderError) => error.code === "unavailable");
});

test("configuração: modelo do chat por variável, com reserva; provedor desconhecido ou sem chave é recusado", () => {
  const saved = { ...process.env };
  try {
    delete process.env.OPENAI_MODEL_CHAT; process.env.OPENAI_MODEL_STANDARD = "modelo-padrao";
    assert.equal(modelForRoute("chat"), "modelo-padrao");
    process.env.OPENAI_MODEL_CHAT = "modelo-do-chat";
    assert.equal(modelForRoute("chat"), "modelo-do-chat");
    delete process.env.AI_PROVIDER; delete process.env.OPENAI_API_KEY;
    assert.equal(isAIConfigured(), false);
    assert.throws(() => createProvider("x"), (error: AIProviderError) => error.code === "not_configured");
    process.env.AI_PROVIDER = "inexistente"; process.env.OPENAI_API_KEY = "k";
    assert.throws(() => createProvider("x"), (error: AIProviderError) => error.code === "not_configured");
  } finally { for (const key of ["OPENAI_MODEL_CHAT", "OPENAI_MODEL_STANDARD", "AI_PROVIDER", "OPENAI_API_KEY"]) { if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key]; } }
});

/* ------------------------------------------------------------------ motor */

test("motor: consulta a ferramenta, devolve o resultado ao modelo e registra cada chamada", async () => {
  const { provider, requests } = scripted([
    [{ type: "text", delta: "Vou conferir." }, { type: "tool_call", call: { id: "c1", name: "resumo_financeiro", arguments: "{}" } }, completed(100, 10)],
    [{ type: "text", delta: "Você tem " }, { type: "text", delta: "R$ 100,00 a pagar." }, completed(150, 20)],
  ]);
  const { recorder, runs } = memoryRecorder();
  const events = await collect(runEmployeeTurn({ provider, recorder, system: "S", messages: [{ role: "user", content: "quanto devo?" }], tools: tools(snapshot([entry({})])) }));
  const text = events.filter((event) => event.type === "delta").map((event) => event.type === "delta" && event.text).join("");
  assert.equal(text, "Vou conferir.\n\nVocê tem R$ 100,00 a pagar.");
  assert.deepEqual(events.at(-1), { type: "done", text, truncated: false, tools: ["resumo_financeiro"] });
  const result = requests[1].messages.at(-1)!;
  assert.ok(result.role === "tool_result" && result.callId === "c1" && /100,00/.test(result.content), "o número veio da ferramenta");
  assert.deepEqual(requests[1].messages.at(-2), { role: "tool_request", content: "Vou conferir.", calls: [{ id: "c1", name: "resumo_financeiro", arguments: "{}" }], providerState: [{ type: "opaque" }] });
  assert.deepEqual(runs.map((run) => [run.status, run.usage?.input, run.usage?.output]), [["succeeded", 100, 10], ["succeeded", 150, 20]]);
});

test("motor: ferramenta inexistente, parâmetro inválido e falha de leitura não derrubam nem inventam", async () => {
  const broken = financeTools({ load: async () => { throw new Error("banco fora"); }, denied: new Set(), today: TODAY, label: "teste" }, anaFinanceiroBrain);
  const { provider, requests } = scripted([
    [{ type: "tool_call", call: { id: "a", name: "pagar_conta", arguments: "{}" } }, { type: "tool_call", call: { id: "b", name: "consultar_contas", arguments: "{quebrado" } }, { type: "tool_call", call: { id: "c", name: "resumo_financeiro", arguments: "{}" } }, completed()],
    [{ type: "text", delta: "Não consegui ler." }, completed()],
  ]);
  const error = console.error; console.error = () => undefined;
  try { await collect(runEmployeeTurn({ provider, recorder: memoryRecorder().recorder, system: "", messages: [], tools: broken })); } finally { console.error = error; }
  const outputs = requests[1].messages.filter((message) => message.role === "tool_result").map((message) => message.content);
  assert.match(outputs[0], /inexistente ou sem permissão/);
  assert.match(outputs[1], /Parâmetros inválidos/);
  assert.match(outputs[2], /não responda com valores/);
  assert.doesNotMatch(outputs[2], /banco fora/);
});

test("motor: limite de rodadas força a resposta final sem novas consultas", async () => {
  const loop: ModelStreamEvent[] = [{ type: "tool_call", call: { id: "c", name: "resumo_financeiro", arguments: "{}" } }, completed()];
  const { provider, requests } = scripted([...Array.from({ length: MAX_TOOL_ROUNDS }, () => loop), [{ type: "text", delta: "Pronto." }, completed()]]);
  const events = await collect(runEmployeeTurn({ provider, recorder: memoryRecorder().recorder, system: "", messages: [], tools: tools(snapshot([])) }));
  assert.equal(requests.length, MAX_TOOL_ROUNDS + 1);
  assert.equal(requests.at(-1)!.toolChoice, "none");
  assert.equal(events.at(-1)!.type, "done");
});

test("motor: falha do modelo e resposta vazia são erros registrados, nunca texto pronto", async () => {
  for (const [round, code] of [[new AIProviderError("quota"), "quota"], [[completed()], "invalid_response"]] as const) {
    const { recorder, runs } = memoryRecorder();
    await assert.rejects(() => collect(runEmployeeTurn({ provider: scripted([round as ModelStreamEvent[] | Error]).provider, recorder, system: "", messages: [], tools: [] })), (error: AIProviderError) => error.code === code);
    assert.deepEqual(runs.map((run) => [run.status, run.errorCode]), [["failed", code]]);
  }
});

test("motor: quem sai no meio da resposta ainda tem a chamada registrada", async () => {
  const { recorder, runs } = memoryRecorder();
  for await (const event of runEmployeeTurn({ provider: scripted([[{ type: "text", delta: "a" }, { type: "text", delta: "b" }, completed()]]).provider, recorder, system: "", messages: [], tools: [] })) if (event.type === "delta") break;
  assert.deepEqual(runs.map((run) => run.errorCode), ["aborted"]);
});

/* ------------------------------------------------------------------ contexto e identidade */

test("contexto: mantém as mensagens recentes no orçamento e começa pelo gestor", () => {
  const history = [{ from: "user" as const, text: "antiga ".repeat(50) }, { from: "employee" as const, text: "resposta antiga" }, { from: "user" as const, text: "recente" }, { from: "employee" as const, text: "resposta recente" }];
  assert.deepEqual(buildConversationWindow(history, "agora", 60), [{ role: "user", content: "recente" }, { role: "assistant", content: "resposta recente" }, { role: "user", content: "agora" }]);
  assert.equal(buildConversationWindow([], "x".repeat(100), 10).at(-1)!.content.length, 100, "a mensagem atual nunca é cortada");
});

test("identidade: prompt leva cargo, instruções do cadastro, empresa, data e regras de honestidade", () => {
  const prompt = buildEmployeeSystemPrompt({ identity: { id: "1", name: "Ana Paula", role: "Analista Financeira", department: "Financeiro", brain: anaFinanceiroBrain, instructions: "Trate boletos da obra com prioridade.", skills: ["Cobranças"] }, organization: { name: "Empresa X" }, today: TODAY, tools: tools(snapshot([])), channel: "direct", capabilities: { ai: true, image: false, email: false }, guidance: "Compare só o informado." });
  for (const expected of [/Você é Ana Paula/, /Trate boletos da obra/, /Empresa: Empresa X/, /2026-12-18/, /precisa vir de uma ferramenta/, /Nunca diga que fez/, /Falta de dado não é zero/, /Você faz agora: [^\n]*Analisar fluxo de caixa/, /Preparar cobranças \(precisa do Gmail\)/, /Ainda não existe: Pagar contas/, /nunca que foi enviado/, /Compare só o informado/]) assert.match(prompt, expected);
});

test("identidade: sem modelo, só a Ana não tem resposta por regras; Marta é fiscal, não a Ana, mesmo no departamento Financeiro", () => {
  assert.ok(requiresModel(anaFinanceiroBrain) && !requiresModel(carlosComprasBrain) && !requiresModel(undefined));
  assert.equal(resolveEmployeeBrain({ role: "Especialista Fiscal", department: "Financeiro", name: "Marta" })?.key, "marta-fiscal");
  assert.equal(resolveEmployeeBrain({ role: "Assistente Administrativa e Financeira", department: "Financeiro", name: "Ana" })?.key, "ana-financeiro");
});

/* ------------------------------------------------------------------ ferramentas determinísticas */

test("ferramentas: totais exatos, inclusive além do que é listado, sem ruído de ponto flutuante", async () => {
  const many = Array.from({ length: 45 }, () => entry({ amount: 0.1 }));
  const result = await call(snapshot([...many, entry({ amount: 50, paidAmount: 20, counterparty: "Outro" })]), "consultar_contas", { tipo: "a_pagar", situacao: "em_aberto", contraparte: "fornecedor", vencimento_de: null, vencimento_ate: null });
  assert.match(result, /"encontradas":45/);
  assert.match(result, /"valor_pendente":"R\$ 4,50"/);
  assert.match(result, /"mostrando":30/);
});

test("ferramentas: vencidas, pagas e pagamento parcial", async () => {
  const data = snapshot([entry({ dueDate: "2026-12-08" }), entry({ status: "paid", paidAmount: 100 }), entry({ amount: 80, paidAmount: 30, status: "partial" })]);
  const base = { tipo: "a_pagar", contraparte: null, vencimento_de: null, vencimento_ate: null };
  assert.match(await call(data, "consultar_contas", { ...base, situacao: "vencidas" }), /"encontradas":1.*vencida há 10 dia\(s\)/);
  assert.match(await call(data, "consultar_contas", { ...base, situacao: "em_aberto" }), /"valor_pendente":"R\$ 150,00"/);
  assert.match(await call(data, "projetar_caixa", { dias: "7" }), /"saidas_previstas":"R\$ 50,00"/, "vencido fica fora da projeção");
});

test("ferramentas: sem dados diz que faltam dados, e não que o valor é zero", async () => {
  assert.match(await call(snapshot([]), "resumo_financeiro"), /falta de dados, e não saldo ou dívida zero/);
  assert.match(await call(snapshot([]), "consultar_saldos"), /desconhecido, não zero/);
});

test("permissões: área bloqueada some das ferramentas e dos números; cérebro sem leitura não consulta", async () => {
  const data = snapshot([entry({ amount: 777 }), entry({ direction: "receivable", amount: 500 })]);
  const summary = await call(data, "resumo_financeiro", {}, ["payable"]);
  assert.doesNotMatch(summary, /777/);
  assert.match(summary, /500,00/);
  const names = tools(data, ["payable", "balance"]).map((tool) => tool.name);
  assert.ok(!names.includes("projetar_caixa") && !names.includes("consultar_saldos"));
  assert.match(await call(data, "consultar_contas", { tipo: "a_pagar", situacao: "todas", contraparte: null, vencimento_de: null, vencimento_ate: null }, ["payable"]), /Sem permissão/);
  assert.deepEqual(financeTools({ load: async () => data, denied: new Set(), today: TODAY, label: "" }, { ...anaFinanceiroBrain, tools: { consult_accounts: "forbidden" } }), []);
});

test("data de hoje segue o Brasil, não o UTC", () => {
  assert.equal(todayInBrazil(new Date("2026-12-19T01:30:00Z")), "2026-12-18");
});

/* ------------------------------------------------------------------ isolamento no modo conectado */

const ORG = "aaaaaaaa-0000-4000-8000-000000000001";
const EMPLOYEE = "aaaaaaaa-0000-4000-8000-0000000000e1";
/** Cliente falso que anota os filtros de cada consulta. */
function fakeDb(tables: Record<string, Record<string, unknown>[]>) {
  const queries: { table: string; filters: Record<string, unknown> }[] = [];
  const from = (table: string) => {
    const query = { table, filters: {} as Record<string, unknown> };
    queries.push(query);
    let range: [number, number] | undefined;
    const result = () => ({ data: range ? (tables[table] ?? []).slice(range[0], range[1] + 1) : tables[table] ?? [], error: null });
    const chain: Record<string, unknown> = {
      eq: (column: string, value: unknown) => { query.filters[column] = value; return chain; },
      range: (a: number, b: number) => { range = [a, b]; return chain; },
      maybeSingle: async () => ({ data: (tables[table] ?? []).find((row) => Object.entries(query.filters).every(([key, value]) => row[key] === undefined || row[key] === value)) ?? null, error: null }),
      then: (resolve: (value: unknown) => unknown) => Promise.resolve(result()).then(resolve),
    };
    for (const method of ["select", "in", "order", "limit"]) chain[method] = () => chain;
    return chain;
  };
  return { db: { from }, queries };
}
const connected = (db: unknown) => ({ mode: "connected", db, admin: {}, userId: "u", organizationId: ORG, actor: "x" }) as unknown as EngineAccess;

test("isolamento: funcionário de outra empresa não é encontrado e id malformado nem consulta o banco", async () => {
  const { db, queries } = fakeDb({ digital_employees: [{ id: EMPLOYEE, organization_id: "outra", name: "Ana", role_name: "Financeiro Digital", department: "Financeiro" }] });
  assert.equal(await loadEmployee(connected(db), EMPLOYEE), undefined);
  const before = queries.length;
  assert.equal(await loadEmployee(connected(db), "ana' or 1=1"), undefined);
  assert.equal(queries.length, before);
});

test("isolamento: toda consulta da Ana leva a empresa da sessão, e mais de 1.000 contas somam certo", async () => {
  const accounts = Array.from({ length: 2_300 }, (_, index) => ({ id: String(index), customer_name: "C", document: null, amount: "10.00", due_date: "2099-01-01", direction: "payable", status: "open" }));
  const { db, queries } = fakeDb({ digital_employees: [{ id: EMPLOYEE, organization_id: ORG, name: "Ana", role_name: "Financeiro Digital", department: "Financeiro", configuration: { instructions: "Seja breve", skills: ["Caixa"] } }], financial_accounts: accounts, employee_permissions: [{ capability: "finance.balance.read", allowed: false }] });
  const access = connected(db);
  const employee = await loadEmployee(access, EMPLOYEE);
  assert.ok(employee?.brain);
  assert.equal(employee.instructions, "Seja breve");
  // O retrato mandado pelo navegador é ignorado quando há banco.
  const available = await toolsFor(access, { ...employee, brain: employee.brain }, snapshot([entry({ amount: 999_999 })]));
  assert.ok(!available.some((tool) => tool.name === "consultar_saldos"), "permissão negada no banco");
  const summary = JSON.stringify(await available.find((tool) => tool.name === "resumo_financeiro")!.execute({}));
  assert.match(summary, /23\.000,00/);
  assert.doesNotMatch(summary, /999/);
  for (const query of queries.filter((item) => item.table !== "organizations")) assert.equal(query.filters.organization_id, ORG, query.table);
});

/* ------------------------------------------------------------------ consumo local e navegador */

test("consumo local: uma linha por chamada, com tokens e erro, sem conteúdo da conversa", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "afterme-usage-"));
  try {
    const run = await localRecorder({ operation: "chat", route: "chat", employeeId: "ana" }, directory).start({ provider: "openai", model: "m" });
    await run.finish({ status: "failed", usage: { input: 3, output: 0 }, errorCode: "timeout" });
    const line = JSON.parse((await readFile(path.join(directory, "ai-usage.jsonl"), "utf8")).trim());
    assert.deepEqual([line.operation, line.employeeId, line.model, line.usage, line.errorCode], ["chat", "ana", "m", { input: 3, output: 0 }, "timeout"]);
    assert.ok(!("text" in line) && !("messages" in line));
  } finally { await rm(directory, { recursive: true }); }
});

test("navegador: monta o texto do streaming e separa erro, queda e regra de reserva", async () => {
  const original = globalThis.fetch;
  const frames = (events: unknown[]) => events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join("");
  const ask = async (response: () => Response | Promise<Response>) => { const seen: string[] = []; globalThis.fetch = (async () => response()) as typeof fetch; return { reply: await askEmployee("ana", {}, { onProgress: (progress) => seen.push(progress.text), onApproval: () => seen.push("autorização") }), seen }; };
  try {
    const ok = await ask(() => streamResponse(frames([{ type: "delta", text: "Você " }, { type: "activity", activity: { id: "a", label: "x", state: "running" } }, { type: "activity", activity: { id: "a", label: "x", state: "done" } }, { type: "delta", text: "está em dia." }, { type: "done", truncated: false }]), 5));
    assert.deepEqual(ok.reply, { kind: "answer", text: "Você está em dia.", activities: [{ id: "a", label: "x", state: "done" }], parts: [], truncated: false });
    assert.deepEqual(ok.seen, ["Você ", "Você ", "Você ", "Você está em dia."]);
    const part = { id: "p", state: "ready", block: { kind: "text", text: "arquivo" } };
    const cut = await ask(() => streamResponse(frames([{ type: "activity", activity: { id: "a", label: "x", state: "running" } }, { type: "part", part }, { type: "approval", approval: {} }])));
    assert.ok(cut.reply.kind === "problem" && cut.reply.received?.parts.length === 1 && cut.reply.received.activities[0].state === "error", "entrega que chegou fica; etapa sem fim é erro");
    assert.equal(cut.seen.at(-1), "autorização");
    assert.deepEqual((await ask(() => streamResponse(frames([{ type: "delta", text: "Você deve" }, { type: "error", code: "timeout", message: "Demorou" }])))).reply, { kind: "problem", message: "Demorou" });
    assert.equal((await ask(() => streamResponse(frames([{ type: "delta", text: "Você deve" }])))).reply.kind, "problem", "queda não vira resposta");
    assert.equal((await ask(() => Response.json({ code: "not_configured", error: "Sem IA" }, { status: 503 }))).reply.kind, "problem", "Ana sem modelo não usa resposta pronta");
    assert.equal((await ask(() => Response.json({ fallback: true }, { status: 503 }))).reply.kind, "fallback");
    assert.equal((await ask(() => Promise.reject(new Error("rede")))).reply.kind, "problem");
  } finally { globalThis.fetch = original; }
  assert.deepEqual(readChatEvents('data: {"type":"delta","text":"a"}\n\ndata: {"ty'), { events: [{ type: "delta", text: "a" }], rest: 'data: {"ty' });
});

test("navegador: histórico do servidor manda; do local ficam só avisos e pedidos de tarefa", () => {
  const merged = mergeServerHistory(
    [{ id: "s1", from: "user", text: "pergunta", at: "2026-12-18T10:00:00+00:00" }, { id: "s2", from: "employee", text: "resposta", at: "2026-12-18T10:00:05+00:00" }],
    [{ id: "l0", from: "employee", text: "saudação" }, { id: "l1", from: "user", text: "pergunta", at: "2026-12-18T10:00:00Z" }, { id: "l2", from: "user", text: "Prepare", at: "2026-12-18T10:00:03Z", localOnly: true }, { id: "l3", from: "system", text: "tarefa", at: "2026-12-18T10:00:04Z" }],
  );
  assert.deepEqual(merged.map((message) => message.id), ["s1", "l2", "l3", "s2"]);
});

test("retrato local: descarta campos extras e recusa valor que não é número", () => {
  const parsed = snapshotSchema.parse({ entries: [{ ...entry({}), id: "x", senha: "y" }], balances: [], documents: [], tasks: [], approvals: [] });
  assert.ok(!("senha" in parsed.entries[0]));
  assert.ok(!snapshotSchema.safeParse({ entries: [{ ...entry({}), amount: "100" }], balances: [], documents: [], tasks: [], approvals: [] }).success);
});
