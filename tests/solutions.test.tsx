import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AFTERME_CHARACTERS, characterAsset } from "../src/design-system/components/character";
import { skillsOf } from "../src/features/skills/registry";
import { SOLUTIONS, findSolution } from "../src/features/landing/solutions";
import { homeHref, solutionHref, SOLUTION_LINKS } from "../src/features/landing/solution-links";
import { solutionMetadata } from "../src/features/landing/solution-metadata";
import { SiteHeader } from "../src/components/landing/site-header";
import { SiteFooter } from "../src/components/landing/site-footer";
import { SolutionDemo } from "../src/components/landing/solution-demo";

(globalThis as { React?: typeof React }).React = React;
const read = (file: string) => readFileSync(file, "utf8");

test("soluções: seis áreas com personagens existentes e somente habilidades implementadas", () => {
  assert.equal(SOLUTIONS.length, 6);
  assert.equal(new Set(SOLUTIONS.map((item) => item.slug)).size, 6);
  assert.deepEqual(SOLUTIONS.map((item) => item.employeeId), ["ana", "carlos", "sofia", "julia", "lucas", "marta"]);
  for (const solution of SOLUTIONS) {
    const asset = characterAsset(solution.employeeId, "fullBody");
    assert.ok(asset && existsSync(`public${asset}`), solution.employeeId);
    const skills = skillsOf(solution.brainKey);
    for (const help of solution.help) assert.equal(skills.find((skill) => skill.id === help.skillId)?.stage, "active", help.skillId);
    assert.equal(solution.pains.length, 3);
    assert.equal(solution.requests.length, 3);
    assert.equal(solution.benefits.length, 3);
    assert.ok(solution.limits.length > 80);
    assert.ok(solution.demo.rows.every((row) => row.length === solution.demo.columns.length));
  }
  assert.equal(findSolution("nao-existe"), undefined);
});

test("soluções: metadados e endereços únicos, com canonical e compartilhamento por área", () => {
  const titles = new Set<string>();
  const descriptions = new Set<string>();
  for (const solution of SOLUTIONS) {
    const path = solutionHref(solution.slug);
    const metadata = solutionMetadata(solution.seoTitle, solution.description, path);
    titles.add(solution.seoTitle); descriptions.add(solution.description);
    assert.equal(metadata.alternates?.canonical, path);
    assert.deepEqual(metadata.title, { absolute: `${solution.seoTitle} · Afterme` });
    assert.equal(metadata.openGraph?.url, path);
    assert.equal(metadata.twitter?.description, solution.description);
  }
  assert.equal(titles.size, 6); assert.equal(descriptions.size, 6);
  const page = read("src/app/(site)/solucoes/[segmento]/page.tsx");
  assert.match(page, /generateStaticParams/);
  assert.match(page, /dynamicParams = false/);
  assert.match(page, /notFound\(\)/);
});

test("soluções: cabeçalho e rodapé apontam para todas as áreas; âncoras voltam à home", () => {
  for (const Component of [SiteHeader, SiteFooter]) {
    const html = renderToStaticMarkup(<Component home={false} />);
    assert.match(html, /href="\/solucoes"/);
    for (const link of SOLUTION_LINKS) assert.ok(html.includes(`href="${solutionHref(link.slug)}"`));
    assert.match(html, /href="\/#como-funciona"/);
    assert.doesNotMatch(html, /href="#/);
    assert.match(html, /href="\/lista-de-espera"/);
  }
  assert.equal(homeHref("#pedidos", true), "#pedidos");
  assert.equal(homeHref("#pedidos"), "/#pedidos");
});

test("soluções: demonstrações usam dados fictícios e não executam ações ou downloads", () => {
  for (const solution of SOLUTIONS) {
    const html = renderToStaticMarkup(<SolutionDemo solution={solution} employeeName={AFTERME_CHARACTERS[solution.employeeId].name} />);
    assert.match(html, /Demonstração ilustrativa · dados fictícios/);
    assert.match(html, /<caption>/);
    assert.match(html, /scope="col"/);
    assert.match(html, /aria-pressed="true"/);
    assert.ok(html.includes(solution.demo.file));
    assert.doesNotMatch(html, /download=|<a |<form/);
  }
  assert.doesNotMatch(read("src/components/landing/solution-demo.tsx"), /fetch\(|\/api\/|useDemo|demo-provider|setInterval|setTimeout/);
});

test("home: seções originais preservadas, link discreto para soluções e equipe sem contratação individual", () => {
  const page = read("src/app/(site)/page.tsx");
  const sections = page + ["use-case-bento", "immersive-integrations", "cinematic-team", "art-directed-sections"].map((file) => read(`src/components/landing/${file}.tsx`)).join("\n");
  for (const id of ["hero", "stats", "problem", "showcase", "requests", "how", "integrations", "memory", "security", "benefits", "final", "faq"]) assert.ok(sections.includes(`am-lp-${id}-title`), id);
  assert.match(page, /<SiteHeader \/>/);
  assert.match(page, /<IntegrationMarquee \/>/);
  assert.match(page, /<SiteFooter home \/>/);
  assert.match(read("src/components/landing/use-case-bento.tsx"), /href=\{SITE_ROUTES.solutions\}/);
  assert.doesNotMatch(page, /Montar minha equipe|[Cc]ontrate/);
});
