import assert from "node:assert/strict";
import test from "node:test";
import { answerEmployeeQuestion } from "../src/features/crew/employee-chat";
import { deriveEmployeeInitials } from "../src/features/demo/services/backend-adapter";
import type { Employee } from "../src/types/domain";

const carlos = { id: "carlos", name: "Carlos", role: "Compras", department: "Compras", skills: ["Cotações"], responsibilities: ["Comparar fornecedores"] } as Employee;
const baseState = { tasks: [], approvals: [], financialEntries: [], financialDocuments: [], procurementRequests: [], supplierQuotes: [] };

test("funcionários do backend preservam as iniciais usadas pelos retratos", () => {
  assert.equal(deriveEmployeeInitials("Ana"), "AN");
  assert.equal(deriveEmployeeInitials("Carlos"), "CA");
  assert.equal(deriveEmployeeInitials("Júlia"), "JU");
  assert.equal(deriveEmployeeInitials("Maria Silva"), "MS");
});

test("os funcionários respondem saudações antes de consultar dados técnicos", () => {
  const answer = answerEmployeeQuestion(carlos, "Oiii Carlos, tudo bem?", baseState);
  assert.match(answer, /^Oi! Tudo bem por aqui/);
  assert.doesNotMatch(answer, /R\$/);
});

test("sem dados, o Carlos diz que não há recomendações", () => {
  assert.match(answerEmployeeQuestion(carlos, "O que aguarda aprovação?", baseState), /Não há recomendações/);
});
