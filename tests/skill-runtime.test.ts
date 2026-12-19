import test from "node:test";
import assert from "node:assert/strict";
import { executeRuntimeTask, ExecutionBusyError, type RuntimeTask } from "../src/agents/runtime/execute";
import { LocalExecutionStore } from "../src/agents/runtime/store";
import { resolveRuntimeSkill } from "../src/agents/runtime/registry";
import { financeDeliveryTools } from "../src/agents/tools/finance-delivery-tools";
import { anaFinanceiroBrain } from "../src/agents/brains/ana-financeiro";
import { ToolDelivery, type ChatTool } from "../src/agents/engine/contracts";
import type { FinanceSnapshot } from "../src/features/finance/finance-snapshot";

const snapshot: FinanceSnapshot = { entries: [{ direction: "payable", counterparty: "Fornecedor", description: "Conta", amount: 100, paidAmount: 20, dueDate: "2026-12-22", status: "partial", category: "Operação" }], balances: [], documents: [], tasks: [], approvals: [] };
const tools = () => financeDeliveryTools({ load: async () => snapshot, denied: new Set(), today: "2026-12-18", label: "fixture autorizada" }, anaFinanceiroBrain, {} as never);
const task = (id = "consultar_despesas"): RuntimeTask => ({ id: crypto.randomUUID(), organizationId: "A", employeeId: "Ana", actorId: "owner", skillId: id, skillVersion: "1.0.0", input: {} });
const progress = { step: async <T,>(_label: string, run: () => Promise<T> | T) => run() };

for (const id of ["consultar_despesas", "analisar_fluxo_de_caixa"]) test(`runtime ${id}: chat e worker executam ferramenta real e validam a mesma saída`, async () => {
  const tool = tools().find((item) => item.name === id)!;
  const outputs = [];
  for (const origin of ["chat", "worker"] as const) {
    const store = new LocalExecutionStore();
    let calls = 0, completed = false;
    const original = store.finish.bind(store);
    store.finish = async (binding, claim, result) => { assert.equal(calls, 1); assert.equal(result.status, "succeeded"); assert.ok(result.durationMs >= 0); assert.deepEqual(result.tools, [id]); await original(binding, claim, result); completed = true; };
    const result = await executeRuntimeTask(store, task(id), origin, async () => ({ ...tool, execute: async (input, track) => { assert.equal(completed, false); calls++; return tool.execute(input, track); } }), progress);
    assert.equal(completed, true);
    outputs.push(result.input.output);
  }
  assert.deepEqual(outputs[0], outputs[1]);
});

test("runtime: chat e worker concorrentes chamam somente um executor", async () => {
  const store = new LocalExecutionStore(), binding = task();
  let calls = 0;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const tool = tools().find((item) => item.name === binding.skillId)!;
  const first = executeRuntimeTask(store, binding, "chat", async () => ({ ...tool, execute: async (input, track) => { calls++; await gate; return tool.execute(input, track); } }), progress);
  // Claim is atomic before the executor can await external work.
  await new Promise<void>((resolve) => setImmediate(resolve));
  await assert.rejects(executeRuntimeTask(store, binding, "worker", async () => tool, progress), ExecutionBusyError);
  assert.equal(calls, 1); release(); await first;
});

for (const kind of ["missing", "invalid-output", "rejected", "pending-approval"] as const) test(`runtime: ${kind} nunca conclui a tarefa`, async () => {
  const store = new LocalExecutionStore(), binding = task();
  const finished: string[] = [];
  const original = store.finish.bind(store);
  store.finish = async (t,c,r) => { finished.push(r.status); await original(t,c,r); };
  const fake: ChatTool = { name: binding.skillId, label: "Teste", description: "Teste", schema: resolveRuntimeSkill(binding.skillId,binding.skillVersion).input, execute: async () => {
    if (kind === "rejected") throw new Error("tool failed");
    if (kind === "pending-approval") return new ToolDelivery({ output: {}, headline: "aguardando", state: "waiting" });
    return new ToolDelivery({ output: { fonte: "x", categorias: [] }, headline: "concluído" });
  } };
  await assert.rejects(executeRuntimeTask(store,binding,"chat",async()=>kind==="missing"?undefined:fake,progress));
  assert.deepEqual(finished,["failed"]);
});

test("runtime: versão desconhecida e entrada inválida não adquirem propriedade", async () => {
  const store = new LocalExecutionStore();
  store.claim = async () => { throw new Error("não deveria adquirir"); };
  await assert.rejects(executeRuntimeTask(store,{...task(),skillVersion:"2.0.0"},"chat",async()=>undefined,progress), /versão/);
  await assert.rejects(executeRuntimeTask(store,{...task(),input:{tenant:"B"}},"chat",async()=>undefined,progress), /Unrecognized/);
});

test("runtime: revogação antes de finalizar e falha de persistência não concluem", async () => {
  for (const kind of ["revoked", "persistence"] as const) {
    const store = new LocalExecutionStore(), binding = task();
    const states: string[]=[];
    const original=store.finish.bind(store);
    let authorizations=0;
    store.authorize=async()=>{ authorizations++;if(kind==="revoked"&&authorizations===3)throw new Error("revoked"); };
    store.finish=async(t,c,r)=>{
      if(kind==="persistence"&&r.status==="succeeded")throw new Error("persistence unavailable");
      states.push(r.status);await original(t,c,r);
    };
    await assert.rejects(executeRuntimeTask(store,binding,"worker",async()=>tools().find(item=>item.name===binding.skillId),progress));
    assert.deepEqual(states,["failed"]);
  }
});
