/**
 * Afterme · etapa 2 (estrutura do painel): garantias verificáveis.
 * - Tema inicial: claro para novos usuários, preferência e uso anterior preservados.
 * - Navegação: nenhuma rota do painel perde o acesso.
 * - Visão geral: só contagens reais, sem estimativas.
 * - Retratos: espaço reservado identificado enquanto o personagem oficial não chega.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, sep } from "node:path";
import vm from "node:vm";
import { renderToStaticMarkup } from "react-dom/server";
import { resolveInitialTheme, themeScript } from "../src/lib/theme";
import { DEPARTMENT_WORKSPACE, activeRoute, chatHref, findEmployeeBySlug, isImmersiveRoute, shellBreadcrumbs, shellDocumentTitle, shellRoutes, shellRoutesIn } from "../src/features/shell/navigation";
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

function effectiveRoute(route: string) {
  const source = readFileSync(join(APP_DIR, ...route.slice(1).split("/"), "page.tsx"), "utf8");
  const redirectTarget = source.match(/redirect\("([^"?]+)/)?.[1];
  return redirectTarget && !source.includes("PageHeader") && source.length < 800 ? redirectTarget : route.replace(/\[[^\]]+\]/g, "x");
}

test("navegação: toda página do painel continua acessível (menu, Mais, painel do funcionário ou conversa)", () => {
  const routes = appRoutes();
  assert.ok(routes.length >= 18, `rotas encontradas: ${routes.join(", ")}`);
  for (const route of routes) {
    const effective = effectiveRoute(route);
    const reachable = effective.startsWith("/chat/") || Boolean(activeRoute(effective));
    assert.ok(reachable, `rota sem acesso: ${route} (efetiva: ${effective})`);
  }
});

test("navegação: limpeza aprovada — removidas dão 404, as demais redirecionam ou continuam", () => {
  const routes = appRoutes();
  // Decisão do gestor (2026-12-17): Aprovações, Atividades e Delegações saem de vez.
  for (const gone of ["/aprovacoes", "/atividades", "/delegacoes"]) {
    assert.ok(!routes.includes(gone), `ainda existe: ${gone}`);
    assert.ok(!shellRoutes.some((item) => item.href === gone));
  }
  // As demais viram redirecionamentos para a conversa ou para Configurações.
  const redirects: Record<string, string> = {
    "/diretor": "/chat", "/briefing": "/chat", "/equipe": "/chat",
    "/compras": "/chat/carlos", "/atendimento": "/chat/sofia", "/comercial": "/chat/lucas", "/rotinas": "/configuracoes",
    "/central": "/chat", "/pendencias": "/chat/geral", "/store": "/chat", "/catalogo": "/chat",
  };
  for (const [from, to] of Object.entries(redirects)) assert.equal(effectiveRoute(from), to, `${from} → ${to}`);
  for (const kept of ["/workspace", "/financeiro", "/painel/lista-de-espera", "/configuracoes", "/chat/geral", "/equipe/[id]"]) {
    assert.ok(routes.includes(kept), `página removida sem decisão: ${kept}`);
  }
  assert.equal(new Set(shellRoutes.map((item) => item.href)).size, shellRoutes.length, "sem rotas duplicadas");
  assert.deepEqual(shellRoutesIn("principal").map((item) => item.href), ["/chat", "/configuracoes"]);
  assert.deepEqual(shellRoutesIn("mais").map((item) => item.href), ["/workspace", "/painel/lista-de-espera"]);
  assert.deepEqual(shellRoutesIn("contexto").map((item) => item.href).sort(), Object.values(DEPARTMENT_WORKSPACE).sort(), "departamentos abrem pelo painel do funcionário");
  assert.deepEqual(Object.values(DEPARTMENT_WORKSPACE), ["/financeiro"]);
  // Nenhum link do produto aponta para uma página removida.
  const sources = execSync("git ls-files src", { encoding: "utf8" }).split("\n").filter((file) => /\.(tsx?|css)$/.test(file) && existsSync(file));
  for (const file of sources) {
    const text = readFileSync(file, "utf8");
    assert.doesNotMatch(text, /href[=:]\s*[{"`'][^"`']*\/(aprovacoes|atividades|delegacoes|catalogo|store)\b/, `link para página removida em ${file}`);
  }
});

test("navegação: rota ativa, conversa por funcionário, trilha e título", () => {
  assert.equal(activeRoute("/equipe/abc")?.href, "/equipe");
  assert.equal(activeRoute("/painel/lista-de-espera")?.href, "/painel/lista-de-espera");
  assert.equal(activeRoute("/chatbot"), undefined, "prefixo só vale por segmento");
  const team = [{ id: "uuid-1", name: "Ana" }, { id: "uuid-2", name: "Carlos" }, { id: "imob", name: "Rafael" }];
  assert.equal(chatHref(team[0]), "/chat/ana");
  assert.equal(chatHref(team[2]), "/chat/imob", "sem personagem oficial, usa o id");
  assert.equal(findEmployeeBySlug(team, "carlos")?.id, "uuid-2");
  assert.equal(findEmployeeBySlug(team, "uuid-1")?.name, "Ana", "links antigos por id continuam valendo");
  assert.equal(findEmployeeBySlug(team, "marta"), undefined);
  assert.ok(isImmersiveRoute("/chat") && isImmersiveRoute("/chat/ana") && isImmersiveRoute("/chat/geral") && isImmersiveRoute("/configuracoes"));
  assert.ok(!isImmersiveRoute("/financeiro"));
  assert.deepEqual(shellBreadcrumbs("/workspace", { organization: "Empresa X" }), [{ label: "Empresa X", href: "/chat" }, { label: "Workspace" }]);
  assert.deepEqual(shellBreadcrumbs("/equipe/ana-1", { organization: "Empresa X", employeeName: (id) => id === "ana-1" ? "Ana" : undefined }), [{ label: "Empresa X", href: "/chat" }, { label: "Ana" }, { label: "Perfil" }]);
  assert.equal(shellBreadcrumbs("/equipe/desconhecido", { organization: "Empresa X" })[1].label, "Funcionário");
  assert.equal(shellDocumentTitle("/financeiro"), "Financeiro · Afterme");
  assert.equal(shellDocumentTitle("/chat"), "Nova conversa · Afterme");
  assert.equal(shellDocumentTitle("/chat/ana", { employeeName: (slug) => findEmployeeBySlug(team, slug)?.name }), "Ana · Afterme");
  assert.equal(shellDocumentTitle("/chat/geral"), "Geral · Afterme");
  assert.equal(shellDocumentTitle("/chat/xyz"), "Conversa · Afterme");
});

// ------------------------------------------------------------------ visão geral

const employee = (patch: Partial<Employee>): Employee => ({ id: "e", name: "Ana", initials: "AN", role: "Financeiro Digital", department: "Financeiro", level: "Pleno", description: "", status: "disponível", currentTask: "", tasksCompleted: 0, performance: 97, successRate: 99, averageTime: "", savings: 50000, color: "#000", skills: [], responsibilities: [], tools: [], ...patch });
const task = (status: Task["status"], id: string = status): Task => ({ id, employeeId: "e", title: id, description: "", priority: "média", status, dueAt: "", requiresApproval: true, createdAt: "" });
const approval = (status: Approval["status"], id: string = status): Approval => ({ id, taskId: "t", employeeId: "e", title: id, description: "", impact: "", risk: "baixo", status, amount: 1000, requestedAt: "Agora" });

test("visão geral: contagens diretas dos registros, sem estimativas", () => {
  const overview = buildOverview({
    employees: [employee({ id: "a", status: "trabalhando" }), employee({ id: "b" }), employee({ id: "c" })],
    tasks: [task("recebida"), task("executando"), task("aguardando aprovação"), task("concluída", "c1"), task("concluída", "c2"), task("falhou"), task("cancelada")],
    approvals: [approval("pendente", "p1"), approval("pendente", "p2"), approval("aprovada")],
    activities: Array.from({ length: 9 }, (_, index): Activity => ({ id: String(index), title: "x", description: "", type: "tarefa", createdAt: "Agora" })),
  });
  assert.equal(overview.team.length, 3);
  assert.equal(overview.workingNow, 1);
  assert.deepEqual(overview.inProgress.map((item) => item.status), ["recebida", "executando"]);
  assert.equal(overview.waitingDecision, 1);
  assert.equal(overview.pendingApprovals.length, 2);
  assert.equal(overview.completed, 2);
  assert.equal(overview.failed, 1);
  assert.equal(overview.recentActivities.length, 6);
  // Campos de demonstração (economia, performance) não entram em nenhum indicador.
  assert.deepEqual(Object.keys(overview).sort(), ["completed", "failed", "inProgress", "pendingApprovals", "recentActivities", "team", "waitingDecision", "workingNow"]);
});

test("Chat First: telas novas não usam estimativas nem mostram o seed antes dos dados reais", () => {
  for (const file of [["chat", "page.tsx"], ["chat", "geral", "page.tsx"], ["chat", "[employee]", "page.tsx"]]) {
    const page = readFileSync(join(APP_DIR, ...file), "utf8");
    for (const forbidden of ["buildCrewImpactSummary", "timeSaved", "moneyRecovered", ".performance", ".savings", "Math.round(", "schedules", "CrewOS"]) {
      assert.ok(!page.includes(forbidden), `${file.join("/")} não deve usar ${forbidden}`);
    }
    assert.match(page, /!ready/, `${file.join("/")} espera os dados reais`);
  }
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
  const delivered = Object.entries(AFTERME_CHARACTERS).filter(([, character]) => Object.keys(character.assets).length > 0).map(([id]) => id);
  assert.deepEqual(delivered.sort(), ["ana", "carlos", "julia", "lucas", "marta", "sofia"], "os seis têm imagens oficiais entregues");
  const html = renderToStaticMarkup(<CharacterPortrait name="Beatriz Nova" employeeStatus="trabalhando" />);
  assert.match(html, /data-portrait="placeholder"/);
  assert.match(html, /am-avatar--placeholder/);
  assert.match(html, /title="Identidade de Beatriz"/);
  assert.match(html, /aria-label="Beatriz Nova, trabalhando"/);
  assert.doesNotMatch(html, /<img/);
});

test("personagens: identidades fora do catálogo usam iniciais sem retratos antigos", () => {
  const html = renderToStaticMarkup(<CharacterPortrait name="Rafael" />);
  assert.match(html, /aria-hidden="true">R<\/span>/);
  assert.doesNotMatch(html, /<img/);
});

test("personagens: poses previstas, sem imagem inventada e figura ausente sem arquivo", async () => {
  const { CHARACTER_FILES, CharacterFigure, characterAsset, characterAssetPath } = await import("../src/design-system/components/character");
  assert.deepEqual(Object.keys(CHARACTER_FILES).sort(), ["avatar", "fullBody", "portrait", "showcase", "waving"]);
  assert.equal(characterAssetPath("ana", "waving"), "/brand/identities/ana.svg");
  assert.equal(characterAssetPath("ana", "showcase"), "/brand/identities/ana.svg");
  // Só a Ana tem aceno; os demais têm avatar, retrato e corpo inteiro.
  for (const id of ["sofia", "lucas", "carlos", "julia", "marta"]) for (const pose of ["waving", "showcase"] as const) assert.equal(characterAsset(id, pose), undefined, `${id}/${pose}`);
  // Showcase (9:16) ainda não foi entregue para ninguém.
  for (const id of Object.keys(AFTERME_CHARACTERS)) assert.equal(characterAsset(id, "showcase"), undefined, `${id}/showcase`);
  assert.equal(renderToStaticMarkup(<CharacterFigure name="Carlos" pose="waving" />), "");
});

test("personagens: Ana usa as imagens oficiais entregues, com arquivo presente em public/", async () => {
  const { existsSync } = await import("node:fs");
  const { CharacterFigure, characterAsset, characterAssetPath } = await import("../src/design-system/components/character");
  for (const pose of ["avatar", "portrait"] as const) {
    assert.equal(characterAsset("ana", pose), characterAssetPath("ana", pose));
    assert.ok(existsSync(`public${characterAssetPath("ana", pose)}`), `arquivo de ${pose}`);
  }
  const html = renderToStaticMarkup(<CharacterPortrait name="Ana Financeira" employeeStatus="trabalhando" />);
  assert.match(html, /<img[^>]+src="\/brand\/identities\/ana\.svg/);
  assert.doesNotMatch(html, /data-portrait="placeholder"/);
  assert.equal(renderToStaticMarkup(<CharacterFigure name="Ana" pose="waving" />), "");
});
