import test from "node:test";
import assert from "node:assert/strict";
import { coordinatorFallback, dispatchGeneralMessage, finalizeCoordination, consolidateSpecialistMessages, type CoordinatorProposal } from "../src/features/conversation/coordinator";
import { coordinateRequest, type CoordinatorDirectoryMember } from "../src/agents/coordination/coordinator";
import type { AIProvider } from "../src/agents/core/contracts";

const team: CoordinatorDirectoryMember[] = [
  { id: "ana", name: "Ana", specialty: "Financeiro", skills: [{ id: "ana-despesas", title: "Consultar despesas", stage: "active", runtime: { id: "consultar_despesas", version: "1.0.0" } }] },
  { id: "carlos", name: "Carlos", specialty: "Compras", skills: [] },
  { id: "julia", name: "Júlia", specialty: "Marketing", skills: [] },
];
const plan: CoordinatorProposal = { kind: "plan", text: "Já executamos tudo!", objective: "Planejar caixa e compras", participants: [{ employeeId: "ana", responsibility: "Levantar a previsão de caixa" }, { employeeId: "carlos", responsibility: "Organizar os prazos de compra" }], questions: ["Qual o orçamento?", "qual o orcamento?"], approvals: ["Revisar futuras compras"] };

for (const text of ["Olá", "Preciso de ajuda", "Quero organizar minha empresa", "@todos resolvam isso", "@Ana @Carlos planejem os próximos passos"]) test(`Geral: '${text}' chama somente o Coordinator`, async () => {
  let coordinations = 0, specialistCalls = 0;
  const result = await dispatchGeneralMessage({ text, team }, {
    coordinate: async (request) => { coordinations++; return coordinatorFallback(request); },
    specialist: async () => { specialistCalls++; throw new Error("Não deve disparar funcionários"); },
  });
  assert.equal(result.kind, "coordinator"); assert.equal(coordinations, 1); assert.equal(specialistCalls, 0);
});

test("Geral: @Ana direciona uma única chamada à Ana, sem consultar os demais", async () => {
  const calls: string[] = [];
  const result = await dispatchGeneralMessage({ text: "@Ana consulte minhas despesas", team }, {
    coordinate: async () => { throw new Error("Menção explícita não precisa de roteamento do modelo"); },
    specialist: async (id, text) => { calls.push(id); assert.equal(text, "consulte minhas despesas"); return "resposta"; },
  });
  assert.equal(result.kind, "specialist"); assert.deepEqual(calls, ["ana"]);
});

test("Geral: só uma menção sem pedido gera uma pergunta única, não execução", async () => {
  const unexpected = async () => { throw new Error("Não deve chamar nada"); };
  const result = await dispatchGeneralMessage({ text: "@Ana", team }, { coordinate: unexpected, specialist: unexpected });
  assert.equal(result.kind, "coordinator");
});

test("Coordinator: plano integrado tem somente especialidades propostas e perguntas consolidadas", () => {
  const result = finalizeCoordination(plan, team, "Quero planejar caixa e compras");
  assert.equal(result.participants.length, 2); assert.ok(!result.participants.some((item) => item.employeeId === "julia"));
  assert.equal(result.questions.length, 1); assert.ok(!result.text.includes("executamos")); assert.match(result.text, /proposta integrada/);
  assert.throws(() => finalizeCoordination({ ...plan, participants: [{ employeeId: "tenant-b", responsibility: "Inválida" }] }, team, "x"));
  assert.throws(() => finalizeCoordination({ ...plan, participants: [{ ...plan.participants[0], status: "concluída" }] }, team, "x"));
  assert.equal(finalizeCoordination({ ...plan, participants: [plan.participants[0]] }, team, "x").kind, "route");
});

test("Coordinator: sem IA não escolhe todos nem fabrica plano", async () => {
  const result = await coordinateRequest({ message: "Organize tudo", team, history: [], actor: "test" });
  assert.equal(result.kind, "clarification"); assert.deepEqual(result.participants, []);
});

test("Coordinator: uma chamada estruturada e consumo registrado; nenhuma ferramenta de especialista", async () => {
  let structured = 0, recorded = 0;
  const provider = { key: "fake", model: "test", generateStructured: async (input: { prompt: string; schema: { parse(value: unknown): unknown } }) => {
    structured++; assert.match(input.prompt, /consultar_despesas/); return input.schema.parse(plan);
  }, generateText: async () => { throw new Error("Não chamar especialistas"); }, streamTurn: () => { throw new Error("Não executar tools"); } } as unknown as AIProvider;
  const result = await coordinateRequest({ message: "Planeje caixa e compras", team, history: [], actor: "test", provider, recorder: { start: async () => ({ finish: async (value) => { recorded++; assert.equal(value.status, "succeeded"); } }) } });
  assert.equal(structured, 1); assert.equal(recorded, 1); assert.equal(result.kind, "plan");
});

test("Coordinator: falha e IDs de outro tenant caem em esclarecimento, sem fan-out", async () => {
  const provider = { key: "fake", model: "test", generateStructured: async () => ({ ...plan, participants: [{ employeeId: "foreign", responsibility: "x" }] }) } as unknown as AIProvider;
  const result = await coordinateRequest({ message: "x", team, history: [], actor: "test", provider });
  assert.equal(result.kind, "clarification"); assert.deepEqual(result.participants, []);
});

test("Geral: resposta e aviso do mesmo especialista viram uma única mensagem", () => {
  const messages = consolidateSpecialistMessages([{ id: "1", from: "employee", employeeId: "ana", text: "Resposta" }, { id: "2", from: "system", text: "Aviso" }]);
  assert.equal(messages.length, 1); assert.equal(messages[0].employeeId, "ana"); assert.match(messages[0].text, /Resposta\n\nAviso/);
});
