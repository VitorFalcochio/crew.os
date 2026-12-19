import test from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { CoordinatorPlan } from "../src/components/conversation/coordinator-plan";
import { finalizeCoordination } from "../src/features/conversation/coordinator";

const team = [{ id: "ana", name: "Ana" }, { id: "carlos", name: "Carlos" }];
test("plano compacto: objetivo, responsabilidades, pendências e estado proposto, sem execução simulada", () => {
  const value = finalizeCoordination({ kind: "plan", text: "Plano", objective: "Planejar caixa e compras", participants: [{ employeeId: "ana", responsibility: "Consultar previsão de caixa" }, { employeeId: "carlos", responsibility: "Organizar compras" }], questions: ["Qual o prazo?"], approvals: ["Revisar orçamento"] }, team, "pedido");
  const html = renderToStaticMarkup(<CoordinatorPlan value={value} team={team} />);
  for (const text of ["Planejar caixa e compras", "Ana", "Carlos", "Consultar previsão de caixa", "Para avançar", "Aprovações a confirmar", "Nenhuma atividade foi iniciada"]) assert.ok(html.includes(text), text);
  assert.equal((html.match(/__state/g) ?? []).length, 2);
  assert.ok(!html.includes("Concluída")); assert.ok(!html.includes("Executar plano"));
});
test("encaminhamento individual oferece escolha explícita; plano não oferece disparo coletivo", () => {
  const value = finalizeCoordination({ kind: "route", text: "x", objective: "Consultar despesas", participants: [{ employeeId: "ana", responsibility: "Análise financeira" }], questions: [], approvals: [] }, team, "pedido");
  const html = renderToStaticMarkup(<CoordinatorPlan value={value} team={team} onRoute={() => undefined} />);
  assert.match(html, /Continuar com Ana/); assert.match(html, /Encaminhamento/);
});
