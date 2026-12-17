/**
 * Afterme Design System: garantias verificáveis.
 * - Contraste WCAG dos pares de cor usados pelos componentes, nos temas claro e escuro.
 * - Escopo: nenhum seletor CSS fora de `.am-` (não altera telas existentes).
 * - Acessibilidade da marcação gerada pelos componentes.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { Button, IconButton, buttonClassName } from "../src/design-system/components/button";
import { Field, Input } from "../src/design-system/components/field";
import { Badge, StatusBadge, statusBadgeProps } from "../src/design-system/components/badge";
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeaderCell, TableRow } from "../src/design-system/components/table";
import { initialsOf } from "../src/design-system/components/identity";

const tokensCss = readFileSync("src/design-system/tokens.css", "utf8").replace(/\r\n/g, "\n");
/** Escuro explícito, ou herdado do seletor do produto quando o ThemeRoot usa theme="app". */
const DARK_SELECTOR = '.am-theme[data-am-theme="dark"],\n:root[data-theme="dark"] .am-theme:not([data-am-theme])';
const componentsCss = readFileSync("src/design-system/components.css", "utf8");

// ------------------------------------------------------------------ tokens e contraste

function block(selector: string) {
  const start = tokensCss.indexOf(`${selector} {`);
  assert.notEqual(start, -1, `bloco ${selector} existe`);
  return tokensCss.slice(start, tokensCss.indexOf("\n}", start));
}

function declarations(css: string) {
  const map = new Map<string, string>();
  for (const match of css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/(--am-[a-z0-9-]+)\s*:\s*([^;]+);/g)) map.set(match[1], match[2].trim());
  return map;
}

const light = declarations(block(".am-theme"));
const dark = new Map([...light, ...declarations(block(DARK_SELECTOR))]);

function resolve(map: Map<string, string>, name: string, depth = 0): string {
  const value = map.get(name);
  assert.ok(value, `token ${name} definido`);
  const ref = value.match(/^var\((--am-[a-z0-9-]+)\)$/);
  if (ref) { assert.ok(depth < 8, "referência circular"); return resolve(map, ref[1], depth + 1); }
  return value;
}

function rgb(value: string): [number, number, number, number] {
  const hex = value.match(/^#([0-9a-f]{6})([0-9a-f]{2})?$/i);
  if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)).concat(hex[2] ? parseInt(hex[2], 16) / 255 : 1) as [number, number, number, number];
  const fn = value.match(/^rgb\((\d+) (\d+) (\d+)(?: \/ ([\d.]+))?\)$/);
  if (fn) return [Number(fn[1]), Number(fn[2]), Number(fn[3]), fn[4] ? Number(fn[4]) : 1];
  throw new Error(`cor não suportada no teste: ${value}`);
}

/** Compõe cor translúcida sobre o fundo (como o navegador faz). */
function over(fg: [number, number, number, number], bg: [number, number, number, number]): [number, number, number, number] {
  const a = fg[3];
  return [fg[0] * a + bg[0] * (1 - a), fg[1] * a + bg[1] * (1 - a), fg[2] * a + bg[2] * (1 - a), 1];
}

const luminance = ([r, g, b]: number[]) => {
  const c = [r, g, b].map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};

function contrast(map: Map<string, string>, fgToken: string, bgToken: string, baseToken = "--am-surface") {
  const base = rgb(resolve(map, baseToken));
  const bg = over(rgb(resolve(map, bgToken)), base);
  const fg = over(rgb(resolve(map, fgToken)), bg);
  const [l1, l2] = [luminance(fg), luminance(bg)].sort((a, b) => b - a);
  return (l1 + 0.05) / (l2 + 0.05);
}

/** Pares [texto, fundo] efetivamente usados nos componentes. */
const TEXT_PAIRS: Array<[string, string]> = [
  ["--am-text", "--am-bg"], ["--am-text", "--am-surface"], ["--am-text", "--am-surface-subtle"], ["--am-text", "--am-surface-hover"],
  ["--am-text-secondary", "--am-bg"], ["--am-text-secondary", "--am-surface"], ["--am-text-secondary", "--am-surface-sunken"],
  ["--am-text-tertiary", "--am-bg"], ["--am-text-tertiary", "--am-surface"], ["--am-text-tertiary", "--am-surface-subtle"],
  ["--am-on-primary", "--am-primary"], ["--am-on-primary", "--am-primary-hover"],
  ["--am-on-brand", "--am-brand"], ["--am-on-brand", "--am-brand-hover"],
  ["--am-brand-text", "--am-surface"], ["--am-brand-text", "--am-brand-soft"],
  ["--am-success-text", "--am-success-bg"], ["--am-warning-text", "--am-warning-bg"], ["--am-danger-text", "--am-danger-bg"], ["--am-info-text", "--am-info-bg"],
  ["--am-danger-text", "--am-surface"],
  ["--am-text-inverse", "--am-surface-inverse"],
];

/** Elementos de interface (WCAG 1.4.11): ≥ 3:1. */
const UI_PAIRS: Array<[string, string]> = [
  ["--am-focus-ring", "--am-surface"], ["--am-focus-ring", "--am-bg"],
  ["--am-border-control", "--am-surface"],
];

for (const [themeName, map] of [["claro", light], ["escuro", dark]] as const) {
  test(`contraste de texto ≥ 4,5:1 no tema ${themeName}`, () => {
    const failures = TEXT_PAIRS.map(([fg, bg]) => ({ fg, bg, ratio: contrast(map, fg, bg) })).filter((pair) => pair.ratio < 4.5);
    assert.deepEqual(failures.map((f) => `${f.fg} sobre ${f.bg}: ${f.ratio.toFixed(2)}`), []);
  });
  test(`contraste de elementos de interface ≥ 3:1 no tema ${themeName}`, () => {
    const failures = UI_PAIRS.map(([fg, bg]) => ({ fg, bg, ratio: contrast(map, fg, bg) })).filter((pair) => pair.ratio < 3);
    assert.deepEqual(failures.map((f) => `${f.fg} sobre ${f.bg}: ${f.ratio.toFixed(2)}`), []);
  });
}

test("tema escuro redefine todos os tokens semânticos de cor do tema claro", () => {
  const darkOwn = declarations(block(DARK_SELECTOR));
  const semanticColors = [...light.keys()].filter((name) => !/^--am-(color|text-(xs|sm|base|md|lg|xl|\dxl)|leading|weight|tracking|space|radius|border-width|control|duration|ease|z|sidebar|container|measure|font)/.test(name));
  const missing = semanticColors.filter((name) => !darkOwn.has(name));
  assert.deepEqual(missing, []);
});

test("tema escuro do design system acompanha o seletor do produto", () => {
  // ThemeRoot theme="app" não define data-am-theme: o tema vem de <html data-theme>, o mesmo
  // atributo que o script inicial e o ThemeToggle gravam. Um tema fixo no ThemeRoot prevalece.
  assert.ok(tokensCss.includes(`${DARK_SELECTOR} {`));
  const themeRoot = readFileSync("src/design-system/theme-root.tsx", "utf8");
  assert.match(themeRoot, /theme = "app"/);
  assert.match(themeRoot, /data-am-theme=\{theme === "app" \? undefined : theme\}/);
});

test("escala tipográfica não tem tamanho abaixo de 12px", () => {
  const sizes = [...light.entries()].filter(([name]) => /^--am-text-(xs|sm|base|md|lg|xl|\dxl)$/.test(name)).map(([, value]) => parseFloat(value));
  assert.ok(sizes.length >= 10);
  assert.equal(Math.min(...sizes), 12);
  const literalPx = [...componentsCss.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)].map((m) => Number(m[1]));
  assert.deepEqual(literalPx.filter((px) => px < 12), [], "nenhum font-size literal abaixo de 12px");
});

// ------------------------------------------------------------------ escopo

test("CSS do design system só atinge elementos dentro de .am-* (não altera telas existentes)", () => {
  const css = (tokensCss + "\n" + componentsCss).replace(/\/\*[\s\S]*?\*\//g, "");
  const selectors: string[] = [];
  const walk = (source: string) => {
    let depth = 0; let start = 0;
    for (let i = 0; i < source.length; i++) {
      if (source[i] === "{") {
        if (depth === 0) {
          const prelude = source.slice(start, i).trim();
          if (prelude.startsWith("@media") || prelude.startsWith("@supports")) {
            let inner = 1; let j = i + 1;
            for (; j < source.length && inner > 0; j++) { if (source[j] === "{") inner++; if (source[j] === "}") inner--; }
            walk(source.slice(i + 1, j - 1)); i = j - 1; start = j; continue;
          }
          if (!prelude.startsWith("@keyframes")) selectors.push(...prelude.split(",").map((s) => s.trim()));
        }
        depth++;
      } else if (source[i] === "}") { depth--; if (depth === 0) start = i + 1; }
    }
  };
  walk(css);
  assert.ok(selectors.length > 100);
  const allowedGlobal = new Set(["from", "to"]);
  const outside = selectors.filter((s) => !allowedGlobal.has(s) && !/(^|[\s>+~(])\.am-/.test(s) && !s.startsWith("a.am-"));
  assert.deepEqual(outside, []);
});

// ------------------------------------------------------------------ componentes

test("Button: tipo padrão 'button', loading desabilita e anuncia ocupado", () => {
  const html = renderToStaticMarkup(<Button loading>Salvar</Button>);
  assert.match(html, /type="button"/);
  assert.match(html, /disabled=""/);
  assert.match(html, /aria-busy="true"/);
  assert.match(html, /am-button__spinner/);
  assert.equal(buttonClassName({ variant: "secondary", size: "sm" }), "am-button am-button--secondary am-button--sm");
});

test("IconButton sempre tem nome acessível", () => {
  const html = renderToStaticMarkup(<IconButton label="Fechar" icon={<svg />} />);
  assert.match(html, /aria-label="Fechar"/);
});

test("Field liga rótulo, ajuda e erro ao controle", () => {
  const html = renderToStaticMarkup(<Field label="E-mail" hint="Usado para login." error="Informe um e-mail válido." required><Input type="email" /></Field>);
  const id = html.match(/<input[^>]*id="([^"]+)"/)?.[1];
  assert.ok(id, "controle recebe id");
  assert.match(html, new RegExp(`<label[^>]*for="${id}"`));
  assert.match(html, new RegExp(`aria-describedby="${id}-hint ${id}-error"`));
  assert.match(html, /aria-invalid="true"/);
  assert.match(html, /required=""/);
  assert.match(html, /role="alert"/);
});

test("Field preserva id informado e não marca inválido sem erro", () => {
  const html = renderToStaticMarkup(<Field label="Nome"><Input id="nome" /></Field>);
  assert.match(html, /<label[^>]*for="nome"/);
  assert.doesNotMatch(html, /aria-invalid/);
  assert.doesNotMatch(html, /aria-describedby/);
});

test("StatusBadge cobre os enums reais e nunca trata desconhecido como sucesso", () => {
  const migrations = ["202608060001_initial_schema.sql"].map((f) => readFileSync(`supabase/migrations/${f}`, "utf8")).join("\n");
  const enums = [...migrations.matchAll(/create type public\.(task_status|approval_status|employee_status) as enum \(([^)]*)\)/g)]
    .flatMap((m) => m[2].split(",").map((v) => v.trim().replace(/'/g, "")));
  assert.ok(enums.length >= 15, "enums encontrados nas migrations");
  const unmapped = enums.filter((status) => statusBadgeProps(status).label === status);
  assert.deepEqual(unmapped, [], "todo status real tem rótulo legível");
  assert.deepEqual(statusBadgeProps("algo_novo"), { tone: "neutral", label: "algo_novo" });
  assert.equal(statusBadgeProps("Concluída").tone, "success", "aceita a forma acentuada usada na interface");
  assert.match(renderToStaticMarkup(<StatusBadge status="falhou" />), /am-badge--danger/);
  assert.match(renderToStaticMarkup(<Badge dot>x</Badge>), /am-badge__dot[^>]*aria-hidden="true"/);
});

test("Table: cabeçalho com scope, ordenação anunciada e números à direita", () => {
  const html = renderToStaticMarkup(
    <Table caption="Contas">
      <TableHead><TableRow><TableHeaderCell>Cliente</TableHeaderCell><TableHeaderCell numeric sort="descending" onSort={() => undefined}>Valor</TableHeaderCell></TableRow></TableHead>
      <TableBody><TableRow><TableCell>A</TableCell><TableCell numeric>1</TableCell></TableRow><TableEmpty colSpan={2}>Vazio</TableEmpty></TableBody>
    </Table>,
  );
  assert.match(html, /<caption>Contas<\/caption>/);
  assert.equal((html.match(/scope="col"/g) ?? []).length, 2);
  assert.match(html, /aria-sort="descending"/);
  assert.match(html, /<button type="button" class="am-table__sort">/);
  assert.match(html, /class="am-cell--numeric">1</);
  assert.match(html, /colSpan="2"|colspan="2"/);
});

test("initialsOf gera iniciais estáveis", () => {
  assert.equal(initialsOf("Ana"), "A");
  assert.equal(initialsOf("Ana Lima"), "AL");
  assert.equal(initialsOf("  júlia  maria souza "), "JS");
  assert.equal(initialsOf(""), "?");
});
