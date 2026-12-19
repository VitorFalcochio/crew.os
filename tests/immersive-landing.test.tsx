import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BENTO_CASES, caseStage, INTEGRATION_LOGOS, integrationStage } from "../src/features/landing/immersive-content";
import { capabilityOf, STAGE_LABEL } from "../src/features/landing/content";
import { AFTERME_CHARACTERS } from "../src/design-system/components/character";
import { UseCaseBento } from "../src/components/landing/use-case-bento";
import { ImmersiveIntegrations } from "../src/components/landing/immersive-integrations";
import { CinematicTeam } from "../src/components/landing/cinematic-team";

(globalThis as { React?: typeof React }).React = React;
const read = (file: string) => readFileSync(file, "utf8");

test("bento: cada personagem tem pedido, resultado, cor original e estágio da competência específica", () => {
  const html = renderToStaticMarkup(<UseCaseBento />);
  assert.equal(BENTO_CASES.length, 6);
  assert.equal(new Set(BENTO_CASES.map((item) => item.employeeId)).size, 6);
  for (const item of BENTO_CASES) {
    assert.equal(caseStage(item), capabilityOf(item.catalogId, item.capability).stage);
    assert.ok(html.includes(`data-character="${item.employeeId}"`));
    assert.ok(html.includes(AFTERME_CHARACTERS[item.employeeId].tone!.solid));
    assert.ok(html.includes(STAGE_LABEL[caseStage(item)]));
    assert.ok(html.includes(item.request));
    assert.ok(html.includes(item.result));
  }
  assert.match(html, /dados fictícios/);
  assert.match(html, /Prévia de recurso em desenvolvimento/);
  assert.match(html, /scope="col"/);
  assert.doesNotMatch(html, /download=|<form/);
});

test("integrações: logos locais originais, estado real e prévia web sem conexões simuladas como concluídas", () => {
  for (const logo of INTEGRATION_LOGOS) {
    assert.ok(existsSync(`public${logo.src}`));
    assert.ok(["available", "validation", "planned"].includes(integrationStage(logo.integration)));
    assert.doesNotMatch(read(`public${logo.src}`), /<script|<foreignObject|<image|\bonload=/i);
  }
  assert.equal(integrationStage("Google Drive"), "planned");
  const html = renderToStaticMarkup(<ImmersiveIntegrations />);
  assert.match(html, /Aplicação web · exemplo ilustrativo/);
  assert.match(html, /Não conectada/);
  assert.match(html, /A demonstração não conecta contas/);
  assert.match(html, /Não representam parceria oficial/);
  assert.doesNotMatch(html, /App Store|Google Play|<iframe|href="https?:/);
});

test("cinema: cena exclusiva com referências originais e benefícios preservados", () => {
  const html = renderToStaticMarkup(<CinematicTeam />);
  assert.match(html, /data-scene="asset"/);
  assert.match(html, /hero\.webp/);
  assert.match(html, /Uma identidade. Continuidade em cada detalhe./);
  assert.match(html, /Menos trabalho repetitivo/);
  assert.match(read("src/components/landing/cinematic-team.tsx"), /BRAND_ASSETS.teamOffice/);
});

test("home: composições substituem seções anteriores sem chamadas de execução ou animação contínua", () => {
  const home = read("src/app/(site)/page.tsx");
  for (const [component, file] of [["UseCaseBento", "use-case-bento"], ["ImmersiveIntegrations", "immersive-integrations"], ["CinematicTeam", "cinematic-team"]]) {
    assert.equal(home.split(`<${component} />`).length - 1, 1);
    assert.doesNotMatch(read(`src/components/landing/${file}.tsx`), /fetch\(|\/api\/|setInterval|setTimeout|useDemo/);
  }
  assert.doesNotMatch(home, /REQUESTS.map|BENEFITS.map|INTEGRATION_STAGES.map/);
  assert.match(read("src/components/landing/immersive.css"), /prefers-reduced-motion: reduce/);
});
