/** Equipe padrão: todos os funcionários disponíveis, sem contratação, preservando o que já existe. */
import test from "node:test";
import assert from "node:assert/strict";
import { employees as catalog } from "../src/features/demo/services/seed";
import { adaptBootstrap, type BootstrapPayload } from "../src/features/demo/services/backend-adapter";
import { withDefaultTeam } from "../src/features/local/local-workspace";
import { chatHref, findEmployeeBySlug } from "../src/features/shell/navigation";
import { resolveEmployeeBrain } from "../src/agents/brains/registry";
import { employeeGreeting } from "../src/features/crew/employee-chat";
import type { Employee } from "../src/types/domain";

const IDS = ["ana", "carlos", "sofia", "julia", "lucas", "fiscal", "imob"];

test("local: empresa antiga recebe quem falta, sem duplicar nem alterar quem já trabalhava", () => {
  const ana = { ...catalog[0], status: "trabalhando", currentTask: "Cobrar Cliente X", tasksCompleted: 12, hired: true, monthlyPrice: 149 } as Employee;
  const sofia = { ...catalog[2], currentTask: "Ainda não contratada", hired: false, monthlyPrice: 99 } as Employee;
  const custom = { ...catalog[1], id: "extra", name: "Extra" };
  const team = withDefaultTeam([sofia, custom, ana]);
  assert.deepEqual(team.map((item) => item.id), [...IDS, "extra"]);
  assert.deepEqual([team[0].status, team[0].currentTask, team[0].tasksCompleted], ["trabalhando", "Cobrar Cliente X", 12]);
  assert.equal(team[2].currentTask, "Sem tarefa no momento");
  assert.equal(team[1].tasksCompleted, 0, "quem entra agora não traz números de exemplo");
  for (const item of team) assert.ok(!("hired" in item) && !("monthlyPrice" in item), item.name);
  assert.deepEqual(withDefaultTeam(team), team, "repetir não muda nada");
});

test("cada funcionário abre a própria conversa e tem a própria especialidade", () => {
  const hrefs = catalog.map((employee) => chatHref(employee));
  assert.equal(new Set(hrefs).size, IDS.length);
  for (const [index, employee] of catalog.entries()) assert.equal(findEmployeeBySlug(catalog, hrefs[index].replace("/chat/", ""))?.id, employee.id);
  const brains = catalog.map((employee) => resolveEmployeeBrain({ role: employee.role, department: employee.department, name: employee.name })?.key);
  assert.deepEqual(brains, ["ana-financeiro", "carlos-compras", "sofia-atendimento", "julia-marketing", "lucas-comercial", "marta-fiscal", "rafael-imobiliario"]);
});

test("conectado: a equipe segue a ordem do catálogo, venha como vier do banco", () => {
  const rows = ["Rafael", "Extra", "Ana", "Marta", "Carlos"].map((name) => ({ id: name, name, role_name: "x", department: "y", status: "disponivel", monthly_price: 99 }));
  const payload = { account: {}, employees: rows, tasks: [], approvals: [], activities: [], integrations: [] } as unknown as BootstrapPayload;
  assert.deepEqual(adaptBootstrap(payload).employees.map((item) => item.name), ["Ana", "Carlos", "Marta", "Rafael", "Extra"]);
});

test("Marta se apresenta pelo fiscal, não pela área da Ana", () => {
  const marta = catalog.find((employee) => employee.id === "fiscal")!;
  assert.match(employeeGreeting(marta), /sobre fiscal/);
});
