import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync, existsSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ART_ASSETS } from "../src/features/landing/art-assets";
import { HeroWorkScene, RoutineWorkshop, CompanyDossier, ApprovalStudio } from "../src/components/landing/art-directed-sections";

(globalThis as { React?: typeof React }).React = React;
const read = (file: string) => readFileSync(file, "utf8");

test("arte: quatro assets locais WebP otimizados, com alpha nas três cenas de ação", () => {
  assert.equal(Object.keys(ART_ASSETS).length, 4);
  for (const [key, asset] of Object.entries(ART_ASSETS)) {
    const bytes = readFileSync(`public${asset.src}`);
    assert.equal(bytes.toString("ascii", 0, 4), "RIFF");
    assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
    assert.ok(bytes.length < 400_000, asset.src);
    assert.ok(asset.width >= 900 && asset.height >= 900);
    if (key !== "teamOffice") {
      assert.equal(bytes.toString("ascii", 12, 16), "VP8X");
      assert.ok(bytes[20] & 0x10, `${key}: transparência preservada`);
    }
  }
});

test("arte: prompts de produção preservam referências obrigatórias e proíbem interfaces nas imagens", () => {
  const record = JSON.parse(read("docs/design/art-direction-prompts.json")) as { mode: string; prompts: { key: string; args: { referenced_image_paths: string[]; prompt: string; transparent_background: boolean } }[] };
  assert.equal(record.mode, "built-in image_gen");
  assert.equal(record.prompts.length, 4);
  for (const item of record.prompts) {
    assert.ok(item.args.referenced_image_paths.length > 0);
    for (const file of item.args.referenced_image_paths) assert.ok(existsSync(file));
    assert.match(item.args.prompt, /mandatory/i);
    assert.match(item.args.prompt, /no.*(text|words|interface)|no generated words/i);
    assert.equal(item.args.transparent_background, item.key !== "office");
  }
});

test("direção: cenas explicam tarefas, interface usa renderizadores reais e recursos futuros continuam identificados", () => {
  const hero = renderToStaticMarkup(<HeroWorkScene />);
  assert.match(hero, /tablet\.webp/);
  assert.doesNotMatch(hero, /hero\.webp|am-ad-hero-delivery|<figcaption/);
  assert.match(renderToStaticMarkup(<RoutineWorkshop />), /documents\.webp/);
  const memory = renderToStaticMarkup(<CompanyDossier />);
  assert.match(memory, /ainda não disponível/);
  assert.match(memory, /Exemplo ilustrativo/);
  const approval = renderToStaticMarkup(<ApprovalStudio />);
  assert.match(approval, /am-block--approval/);
  assert.match(approval, /somente leitura/);
  assert.match(approval, /disabled/);
  assert.doesNotMatch(read("src/components/landing/art-directed-sections.tsx"), /fetch\(|\/api\/|useDemo|setInterval/);
});
