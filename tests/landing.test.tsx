/**
 * Afterme · site comercial: garantias verificáveis.
 * - Elenco: os seis personagens oficiais, sem substitutos; arte ausente vira espaço reservado identificado.
 * - Honestidade: estágios vêm do catálogo do produto; nada de preço, métrica, cliente ou parceria inventados.
 * - Rotas: o site só aponta para páginas que existem e não toca autenticação, backend nem runtime.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { AFTERME_CHARACTERS, characterAssetPath } from "../src/design-system/components/character";
import { getEmployeeCapabilities } from "../src/features/crew/capabilities";
import { CONTROLS, FAQ, INTEGRATIONS, LANDING_EMPLOYEES, PROBLEMS, SITE_ROUTES, capabilitiesOf, capabilityOf } from "../src/features/landing/content";
import { BRAND_ASSETS } from "../src/features/landing/brand-assets";
import { CharacterArt } from "../src/components/landing/character-art";

const read = (path: string) => readFileSync(path, "utf8");
const LANDING_FILES = [
  "src/app/(site)/page.tsx",
  "src/features/landing/content.ts",
  ...readdirSync("src/components/landing").filter((file) => file.endsWith(".tsx")).map((file) => join("src/components/landing", file)),
];

test("landing: os seis funcionários oficiais, na ordem do briefing, com catálogo real", () => {
  assert.deepEqual(LANDING_EMPLOYEES.map((employee) => `${employee.name} · ${employee.area}`), [
    "Ana · Financeiro", "Lucas · Comercial", "Sofia · Atendimento", "Carlos · Compras", "Júlia · Marketing", "Marta · Fiscal e tributário",
  ]);
  for (const employee of LANDING_EMPLOYEES) {
    assert.ok(AFTERME_CHARACTERS[employee.id], `${employee.id} existe no registro de personagens`);
    assert.equal(AFTERME_CHARACTERS[employee.id].name, employee.name);
    const catalog = getEmployeeCapabilities({ id: employee.catalogId, name: employee.name, role: "x", department: employee.area });
    assert.ok(catalog.capabilities.length > 0 && !catalog.summary.includes("terá um catálogo"), `${employee.name} usa o catálogo do produto`);
  }
});

test("landing: estágio de competência vem do catálogo, nunca de uma cópia", () => {
  for (const problem of PROBLEMS) assert.doesNotThrow(() => capabilityOf(problem.capability.catalogId, problem.capability.key), problem.situation);
  const ana = LANDING_EMPLOYEES.find((employee) => employee.id === "ana")!;
  const { byStage } = capabilitiesOf(ana);
  const catalog = getEmployeeCapabilities({ id: "ana", name: "Ana", role: "", department: "" }).capabilities;
  assert.equal(byStage.available.length + byStage.validation.length + byStage.planned.length, catalog.length);
  // Hoje nada está "disponível": o site não pode mostrar o contrário.
  for (const employee of LANDING_EMPLOYEES) {
    const real = getEmployeeCapabilities({ id: employee.catalogId, name: "", role: "", department: "" }).capabilities;
    for (const stage of ["available", "validation", "planned"] as const) {
      assert.equal(capabilitiesOf(employee).byStage[stage].length, real.filter((item) => item.stage === stage).length, `${employee.name}/${stage}`);
    }
  }
});

test("landing: arte ausente vira espaço reservado identificado; nenhuma imagem substituta", () => {
  const placeholder = renderToStaticMarkup(<CharacterArt id="carlos" pose="waving" sizes="100px" />);
  assert.match(placeholder, /Espaço reservado: arte oficial de Carlos em produção/);
  assert.doesNotMatch(placeholder, /<img/);
  const ana = renderToStaticMarkup(<CharacterArt id="ana" pose="portrait" sizes="100px" />);
  assert.match(ana, /<img/);
  assert.match(ana, /brand\/identities\/ana\.svg/);
  // Nenhuma imagem do elenco antigo: originais e derivados referenciados, sem substituir personagens.
  for (const file of LANDING_FILES) assert.doesNotMatch(read(file), /\/employees\/|crewos-humanoide|newemployers/, file);
  for (const asset of Object.values(BRAND_ASSETS)) if (asset) assert.ok(existsSync(join("public", asset.src)), asset.src);
});

test("landing: galeria usa artes oficiais existentes e não anuncia placeholders em produção", () => {
  for (const employee of LANDING_EMPLOYEES) {
    assert.equal(characterAssetPath(employee.id, "showcase"), `/brand/identities/${employee.id}.svg`);
    // O registro só aponta para arquivos que existem de fato em public/.
    for (const src of Object.values(AFTERME_CHARACTERS[employee.id].assets)) assert.ok(src && existsSync(join("public", src)), src);
    if (!AFTERME_CHARACTERS[employee.id].assets.showcase) {
      assert.equal(existsSync(join("public", "characters", employee.id, "showcase.webp")), false, `${employee.id}: showcase.webp existe mas não foi registrado`);
    }
  }
  const showcase = read("src/components/landing/employee-showcase.tsx");
  assert.doesNotMatch(showcase, /Imagem do carrossel em produção|showcase__initial/);
  assert.match(showcase, /characterAsset\(employee\.id, "showcase"\)/);
  assert.match(showcase, /characterAsset\(employee\.id, "portrait"\)/);
  // O selo do card nunca passa do catálogo: "Disponível" só se alguma competência estiver disponível.
  assert.match(showcase, /byStage\.available\.length \? "available"/);
});

test("landing: honestidade comercial (sem preço, métrica, cliente, depoimento ou parceria inventados)", () => {
  const copy = read("src/features/landing/content.ts").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(copy, /R\$\s?\d|\d+\s?%|\bclientes? (satisfeitos|atendidos)|depoimento|avalia[çc][ãa]o|certifica|parceir[oa]s? oficia/i);
  const page = read("src/app/(site)/page.tsx");
  assert.match(read("src/components/landing/immersive-integrations.tsx"), /Não representam parceria oficial/);
  const artSections = read("src/components/landing/art-directed-sections.tsx");
  assert.match(artSections, /Exemplo ilustrativo/);
  assert.match(artSections, /Memória empresarial · em desenvolvimento/);
  assert.doesNotMatch(page, /\+\s?\d+\s?(empresas|clientes|usuários)|empresas confiam|mais de \d/i);
  assert.ok(INTEGRATIONS.every((item) => item.stage !== "available"), "nenhuma integração liberada para uso geral ainda");
  assert.ok(CONTROLS.some((item) => item.stage !== "implemented"), "controles ainda não prontos aparecem como tal");
  assert.match(FAQ.map((item) => item.answer).join(" "), /em desenvolvimento/);
});

test("landing: demonstração é ilustrativa e não chama o backend", () => {
  const demo = read("src/components/landing/product-demo.tsx");
  assert.match(demo, /Demonstração ilustrativa · dados fictícios/);
  for (const file of LANDING_FILES) {
    const source = read(file);
    assert.doesNotMatch(source, /fetch\(|\/api\/|supabase|useDemo|demo-provider/i, `${file} não toca backend nem estado do produto`);
  }
});

test("landing: só aponta para rotas que existem; o resto são âncoras da própria página", () => {
  const page = (route: string) => route === "/"
    ? existsSync("src/app/(site)/page.tsx")
    : ["", "(auth)", "(site)"].some((group) => existsSync(join("src/app", group, route.slice(1), "page.tsx")));
  for (const route of Object.values(SITE_ROUTES)) assert.ok(page(route), `rota ${route}`);
  const hrefs = LANDING_FILES.flatMap((file) => [...read(file).matchAll(/href=["{`]+([^"}`$]+)/g)].map((match) => match[1]));
  for (const href of hrefs) assert.ok(href.startsWith("#") || href.startsWith("SITE_ROUTES") || href.startsWith("link.") || href.startsWith("homeHref(") || href.startsWith("solutionHref(") || href === "/", `href literal inesperado: ${href}`);
  assert.equal(existsSync("src/app/page.tsx"), false, "uma única página inicial (no grupo (site))");
  // Imagem de compartilhamento estática: rota gerada cairia no proxy de sessão (redireciona para /acesso).
  assert.ok(existsSync("public/brand/mascot/hero.webp"));
  assert.match(read("src/app/(site)/page.tsx"), /url: "\/brand\/mascot\/hero\.webp"/);
  assert.equal(existsSync("src/app/(site)/opengraph-image.tsx"), false);
});
