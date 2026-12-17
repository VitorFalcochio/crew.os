/**
 * Afterme · etapa 2 (estrutura do painel): garantias verificáveis.
 * - Tema inicial: claro para novos usuários, preferência e uso anterior preservados.
 * - Navegação: nenhuma rota do painel perde o acesso.
 * - Visão geral: só contagens reais, sem estimativas.
 * - Retratos: espaço reservado identificado enquanto o personagem oficial não chega.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, sep } from "node:path";
import vm from "node:vm";
import { renderToStaticMarkup } from "react-dom/server";
import { resolveInitialTheme, themeScript } from "../src/lib/theme";
import { activeNavItem, shellBreadcrumbs, shellDocumentTitle, shellNavItems } from "../src/features/shell/navigation";
import { buildOverview, greetingFor } from "../src/features/overview/overview";
import { AFTERME_CHARACTERS, CharacterPortrait, avatarStatusFor, characterIdFor } from "../src/design-system/components/character";
import type { Activity, Approval, Employee, Task } from "../src/types/domain";

// ------------------------------------------------------------------ tema inicial

test("tema: preferência salva é sempre respeitada", () => {
  assert.deepEqual(resolveInitialTheme("dark", [], ""), { theme: "dark", persist: false });
  assert.deepEqual(resolveInitialTheme("light", ["crewos-local-account-v1"], "sb-x-auth-token=1"), { theme: "light", persist: false });
});

test("tema: usuário novo começa no claro e a escolha é gravada", () => {
  assert.deepEqual(resolveInitialTheme(null, [], ""), { theme: "light", persist: true });
  assert.deepEqual(resolveInitialTheme("valor-invalido", ["outra-chave"], "a=1"), { theme: "light", persist: true });
});

test("tema: quem já usava o produto (padrão antigo escuro) continua no escuro", () => {
  assert.deepEqual(resolveInitialTheme(null, ["crewos-sidebar-collapsed"], ""), { theme: "dark", persist: true });
  assert.deepEqual(resolveInitialTheme(null, ["crewos-local-workspace-v1"], ""), { theme: "dark", persist: true });
  assert.deepEqual(resolveInitialTheme(null, [], "foo=1; sb-abcdef-auth-token.0=base64"), { theme: "dark", persist: true });
});

function runThemeScript(storage: Record<string, string>, cookie = "") {
  const store = new Map(Object.entries(storage));
  const element = { dataset: {} as Record<string, string>, style: {} as Record<string, string> };
  const localStorage = {
    get length() { return store.size; },
    key: (index: number) => [...store.keys()][index] ?? null,
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => { store.set(key, value); },
  };
  vm.runInNewContext(themeScript, { document: { documentElement: element, cookie }, localStorage });
  return { theme: element.dataset.theme, colorScheme: element.style.colorScheme, stored: store.get("crewos-theme") };
}

test("tema: o script inline (função serializada) aplica e grava a decisão antes da pintura", () => {
  assert.deepEqual(runThemeScript({}), { theme: "light", colorScheme: "light", stored: "light" });
  assert.deepEqual(runThemeScript({ "crewos-local-account-v1": "{}" }), { theme: "dark", colorScheme: "dark", stored: "dark" });
  assert.deepEqual(runThemeScript({ "crewos-theme": "dark" }), { theme: "dark", colorScheme: "dark", stored: "dark" });
  // Cadastro grava chaves crewos-* depois da primeira visita: o usuário novo continua no claro.
  const afterSignup = runThemeScript({ "crewos-theme": "light", "crewos-local-account-v1": "{}" });
  assert.equal(afterSignup.theme, "light");
});

// ------------------------------------------------------------------ navegação

const APP_DIR = join("src", "app", "(app)");
function appRoutes(dir = APP_DIR): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return appRoutes(full);
    return name === "page.tsx" ? [`/${dir.slice(APP_DIR.length + 1).split(sep).join("/")}`] : [];
  });
}

test("navegação: toda página do painel tem acesso pelo menu (direto ou por um item pai)", () => {
  const routes = appRoutes();
  assert.ok(routes.length >= 18, `rotas encontradas: ${routes.join(", ")}`);
  for (const route of routes) {
    const source = readFileSync(join(APP_DIR, ...route.slice(1).split("/"), "page.tsx"), "utf8");
    const redirectTarget = source.match(/redirect\("([^"?]+)/)?.[1];
    const effective = redirectTarget && !source.includes("PageHeader") && source.length < 400 ? redirectTarget : route.replace(/\[[^\]]+\]/g, "x");
    assert.ok(activeNavItem(effective), `rota sem acesso no menu: ${route}${redirectTarget ? ` (redireciona para ${redirectTarget})` : ""}`);
  }
});

test("navegação: nenhum destino do menu anterior foi removido", () => {
  const previous = ["/central", "/workspace", "/diretor", "/equipe", "/financeiro", "/compras", "/atendimento", "/comercial", "/delegacoes", "/rotinas", "/aprovacoes", "/atividades", "/briefing", "/painel/lista-de-espera", "/store", "/configuracoes"];
  const current = new Set(shellNavItems.map((item) => item.href));
  for (const href of previous) assert.ok(current.has(href), `faltou ${href}`);
  assert.equal(new Set(shellNavItems.map((item) => item.href)).size, shellNavItems.length, "sem itens duplicados");
});

test("navegação: item ativo, trilha e título da aba", () => {
  assert.equal(activeNavItem("/equipe/abc")?.href, "/equipe");
  assert.equal(activeNavItem("/painel/lista-de-espera")?.href, "/painel/lista-de-espera");
  assert.equal(activeNavItem("/centralizar"), undefined, "prefixo só vale por segmento");
  assert.deepEqual(shellBreadcrumbs("/aprovacoes", { organization: "Empresa X" }), [{ label: "Empresa X", href: "/central" }, { label: "Aprovações" }]);
  assert.deepEqual(shellBreadcrumbs("/equipe/ana-1", { organization: "Empresa X", employeeName: (id) => id === "ana-1" ? "Ana" : undefined }), [{ label: "Empresa X", href: "/central" }, { label: "Minha equipe", href: "/equipe" }, { label: "Ana" }]);
  assert.equal(shellBreadcrumbs("/equipe/desconhecido", { organization: "Empresa X" })[2].label, "Funcionário");
  assert.equal(shellDocumentTitle("/financeiro"), "Financeiro · Afterme");
});

// ------------------------------------------------------------------ visão geral

const employee = (patch: Partial<Employee>): Employee => ({ id: "e", name: "Ana", initials: "AN", role: "Financeiro Digital", department: "Financeiro", level: "Pleno", description: "", status: "disponível", currentTask: "", tasksCompleted: 0, performance: 97, successRate: 99, averageTime: "", savings: 50000, monthlyPrice: 0, hired: true, color: "#000", skills: [], responsibilities: [], tools: [], ...patch });
const task = (status: Task["status"], id: string = status): Task => ({ id, employeeId: "e", title: id, description: "", priority: "média", status, dueAt: "", requiresApproval: true, createdAt: "" });
const approval = (status: Approval["status"], id: string = status): Approval => ({ id, taskId: "t", employeeId: "e", title: id, description: "", impact: "", risk: "baixo", status, amount: 1000, requestedAt: "Agora" });

test("visão geral: contagens diretas dos registros, sem estimativas", () => {
  const overview = buildOverview({
    employees: [employee({ id: "a", status: "trabalhando" }), employee({ id: "b" }), employee({ id: "c", hired: false })],
    tasks: [task("recebida"), task("executando"), task("aguardando aprovação"), task("concluída", "c1"), task("concluída", "c2"), task("falhou"), task("cancelada")],
    approvals: [approval("pendente", "p1"), approval("pendente", "p2"), approval("aprovada")],
    activities: Array.from({ length: 9 }, (_, index): Activity => ({ id: String(index), title: "x", description: "", type: "tarefa", createdAt: "Agora" })),
  });
  assert.equal(overview.hired.length, 2);
  assert.equal(overview.workingNow, 1);
  assert.deepEqual(overview.inProgress.map((item) => item.status), ["recebida", "executando"]);
  assert.equal(overview.waitingDecision, 1);
  assert.equal(overview.pendingApprovals.length, 2);
  assert.equal(overview.completed, 2);
  assert.equal(overview.failed, 1);
  assert.equal(overview.recentActivities.length, 6);
  // Campos de demonstração (economia, performance) não entram em nenhum indicador.
  assert.deepEqual(Object.keys(overview).sort(), ["completed", "failed", "hired", "inProgress", "pendingApprovals", "recentActivities", "waitingDecision", "workingNow"]);
});

test("visão geral: a página não usa estimativas nem dados de demonstração", () => {
  const page = readFileSync(join(APP_DIR, "central", "page.tsx"), "utf8");
  for (const forbidden of ["buildCrewImpactSummary", "timeSaved", "moneyRecovered", ".performance", ".savings", "Math.round(", "schedules"]) {
    assert.ok(!page.includes(forbidden), `a visão geral não deve usar ${forbidden}`);
  }
  assert.match(page, /if \(!ready\) return <OverviewSkeleton \/>/, "não renderiza o seed de exemplo antes dos dados reais");
});

test("saudação pela hora", () => {
  assert.equal(greetingFor(5), "Bom dia");
  assert.equal(greetingFor(11), "Bom dia");
  assert.equal(greetingFor(12), "Boa tarde");
  assert.equal(greetingFor(18), "Boa noite");
  assert.equal(greetingFor(2), "Boa noite");
});

// ------------------------------------------------------------------ personagens

test("personagens: elenco oficial mapeado pelo primeiro nome", () => {
  assert.equal(characterIdFor("Ana Financeiro Digital"), "ana");
  assert.equal(characterIdFor("Júlia"), "julia");
  assert.equal(characterIdFor("Marta"), "marta");
  assert.equal(characterIdFor("Diretor"), undefined);
  assert.deepEqual(Object.keys(AFTERME_CHARACTERS).sort(), ["ana", "carlos", "julia", "lucas", "marta", "sofia"]);
  assert.equal(avatarStatusFor("trabalhando"), "working");
  assert.equal(avatarStatusFor("aguardando aprovação"), "waiting");
  assert.equal(avatarStatusFor("com erro"), "blocked");
  assert.equal(avatarStatusFor("pausado"), "idle");
});

test("personagens: sem retrato oficial, mostra espaço reservado identificado (nenhuma imagem gerada)", () => {
  assert.ok(Object.values(AFTERME_CHARACTERS).every((character) => Object.keys(character.assets).length === 0), "nenhum retrato oficial foi entregue ainda");
  const html = renderToStaticMarkup(<CharacterPortrait name="Carlos Comprador" employeeStatus="trabalhando" />);
  assert.match(html, /data-portrait="placeholder"/);
  assert.match(html, /am-avatar--placeholder/);
  assert.match(html, /title="Retrato oficial de Carlos em produção"/);
  assert.match(html, /aria-label="Carlos Comprador, trabalhando"/);
  assert.doesNotMatch(html, /<img/);
});

test("personagens: poses previstas, sem imagem inventada e figura ausente sem arquivo", async () => {
  const { CHARACTER_FILES, CharacterFigure, characterAsset, characterAssetPath } = await import("../src/design-system/components/character");
  assert.deepEqual(Object.keys(CHARACTER_FILES).sort(), ["avatar", "fullBody", "portrait", "waving"]);
  assert.equal(characterAssetPath("ana", "waving"), "/characters/ana/waving.webp");
  for (const id of Object.keys(AFTERME_CHARACTERS)) for (const pose of ["avatar", "portrait", "fullBody", "waving"] as const) assert.equal(characterAsset(id, pose), undefined, `${id}/${pose}`);
  assert.equal(renderToStaticMarkup(<CharacterFigure name="Ana" pose="waving" />), "");
});
