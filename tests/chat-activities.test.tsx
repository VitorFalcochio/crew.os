/** O que a conversa mostra: atividades, arquivos, formulários e conexões que faltam. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ActivityTrail } from "../src/components/conversation/activity-trail";
import { SkillChips } from "../src/components/conversation/skill-chips";
import { MessageParts } from "../src/components/interactive-ui/message-parts";
import { readActivities, settleActivities, summarizeActivities, upsertActivity, type ChatActivity } from "../src/features/conversation/activity";
import { mergeServerHistory } from "../src/features/conversation/chat-store";
import { skillFormMessage } from "../src/features/conversation/skill-form";
import { resolveAction } from "../src/features/interactive-ui/actions";
import { partSchema } from "../src/features/interactive-ui/contracts";
import { NO_CAPABILITIES, skillsOf } from "../src/features/skills/registry";

(globalThis as { React?: typeof React }).React = React;
const step = (id: string, state: ChatActivity["state"], patch: Partial<ChatActivity> = {}): ChatActivity => ({ id, label: `Etapa ${id}`, state, ...patch });

test("atividades: atualizam no lugar, resumem o estado real e interrompida não vira concluída", () => {
  const list = upsertActivity(upsertActivity([step("a", "running")], step("b", "running")), step("a", "done"));
  assert.deepEqual(list.map((item) => item.state), ["done", "running"]);
  assert.equal(summarizeActivities(list).label, "Etapa b");
  assert.equal(summarizeActivities([step("a", "done")]).label, "Atividade concluída");
  assert.equal(summarizeActivities([step("a", "done"), step("b", "waiting")]).state, "waiting");
  assert.equal(summarizeActivities(settleActivities(list)).state, "error");
  assert.deepEqual(readActivities([step("a", "done"), { id: "x", label: "x", state: "inventado" }, null]).map((item) => item.id), ["a"]);
});

test("trilha: aberta durante o pedido, recolhida com os detalhes técnicos ao terminar", () => {
  const activities = [step("a", "done", { detail: "5 lançamentos lidos", ms: 1_500 })];
  const live = renderToStaticMarkup(<ActivityTrail activities={[step("a", "running")]} live />);
  assert.doesNotMatch(live, /<details/);
  assert.match(live, /data-state="running".*em andamento/);
  const done = renderToStaticMarkup(<ActivityTrail activities={activities} />);
  assert.match(done, /^<details class="am-chat-trail" data-state="done"><summary>/, "fechada por padrão");
  assert.match(done, /5 lançamentos lidos.*1,5 s/);
  assert.equal(renderToStaticMarkup(<ActivityTrail activities={[]} />), "");
});

test("arquivos: cartão com nome, tipo, ver e baixar; conexão que falta tem o botão para conectar", () => {
  const html = renderToStaticMarkup(<MessageParts parts={[
    partSchema.parse({ id: "f", state: "ready", block: { kind: "artifact", files: [{ fileId: "1", name: "Relatório.pdf", kind: "pdf", size: 2048, href: "/api/artifacts/1" }] } }),
    partSchema.parse({ id: "i", state: "ready", block: { kind: "integration", provider: "google-workspace", label: "Gmail", status: "disconnected", reconnectHref: "/configuracoes?tab=integracoes" } }),
  ]} />);
  assert.match(html, /Relatório\.pdf<\/strong><small>PDF · 2 KB/);
  assert.match(html, /aria-label="Ver Relatório\.pdf"/);
  assert.match(html, /href="\/api\/artifacts\/1\?download=1"/);
  assert.match(html, /href="\/configuracoes\?tab=integracoes">Conectar</);
});

test("formulário da habilidade: campos do registro, envio pelo registro de ações e volta preenchido", () => {
  const skill = skillsOf("carlos-compras")[0];
  const form = skillFormMessage({ id: "carlos" }, skill, { item: "Cimento", propostas: "A; 1\nB; 2" });
  const part = partSchema.parse(form.parts![0]);
  assert.ok(part.state === "ready" && part.block.kind === "form" && part.block.submit.type === "skill.run");
  const html = renderToStaticMarkup(<MessageParts parts={[part]} actions={{ run: () => undefined }} />);
  assert.match(html, /value="Cimento"/);
  assert.match(html, /Fornecedor; preço; frete/);
  const request = resolveAction(part.block.submit, { type: "skill.run", values: { item: "x" } });
  assert.ok(!("error" in request));
  assert.deepEqual([request.path, request.body], ["/api/employees/carlos/chat", { skill: { id: "carlos-cotacoes", values: { item: "x" } } }]);
  // Todo formulário do registro cabe no contrato.
  for (const key of ["ana-financeiro", "carlos-compras", "sofia-atendimento", "julia-marketing", "lucas-comercial", "marta-fiscal", "rafael-imobiliario"]) for (const item of skillsOf(key)) if (item.form) partSchema.parse(skillFormMessage({ id: "x" }, item).parts![0]);
});

test("sugestões: abaixo do campo, com o que falta à vista", () => {
  const html = renderToStaticMarkup(<SkillChips items={skillsOf("sofia-atendimento").filter((skill) => skill.stage === "active").map((skill) => ({ skill }))} capabilities={NO_CAPABILITIES} onPick={() => undefined} />);
  assert.match(html, /Responder cliente<small>precisa da IA<\/small>/);
  for (const page of ["src/app/(app)/chat/page.tsx", "src/app/(app)/chat/[employee]/page.tsx"]) {
    const source = readFileSync(page, "utf8");
    assert.ok(source.indexOf("<SkillChips") > source.indexOf("<ChatComposer"), page);
  }
});

test("histórico: servidor vazio é autoritativo e não recupera conversa do navegador", () => {
  const local = [{ id: "l1", from: "user" as const, text: "oi", at: "2026-12-18T10:00:00Z" }];
  assert.deepEqual(mergeServerHistory([], local), []);
});
