import assert from "node:assert/strict";
import test from "node:test";
import { detectIntent, interpretLocally, interpretMessage, lastSpeakers, matchByTopic, mentionQueryAt, parseMentions } from "../src/features/conversation/understanding";
import { teamChatKey } from "../src/features/conversation/chat-store";

const ana = { id: "ana", name: "Ana", role: "Assistente Administrativa e Financeira", department: "Financeiro" };
const carlos = { id: "carlos", name: "Carlos", role: "Comprador Digital", department: "Compras" };
const julia = { id: "julia", name: "Júlia", role: "Marketing Digital", department: "Marketing" };
const catalog = [ana, carlos, julia];
const team = [ana, carlos];

test("menções: reconhece qualquer funcionário e a equipe toda", () => {
  assert.deepEqual(parseMentions("@Ana, quanto tenho para pagar?", catalog), { ids: ["ana"], everyone: false, text: "quanto tenho para pagar?" });
  assert.deepEqual(parseMentions("oi @ana e @CARLOS", catalog).ids, ["ana", "carlos"]);
  assert.equal(parseMentions("@todos bom dia", catalog).everyone, true);
  assert.deepEqual(parseMentions("@julia faça um post", catalog).ids, ["julia"], "sem acento também vale");
  assert.equal(parseMentions("@Ana", catalog).text, "");
});

test("menções: e-mail e perfil de rede social não são menção", () => {
  const email = parseMentions("mande para compras@ana.com.br", catalog);
  assert.deepEqual([email.ids, email.text], [[], "mande para compras@ana.com.br"]);
  assert.equal(parseMentions("siga @afterme", catalog).text, "siga @afterme");
});

test("menções: trecho sendo digitado antes do cursor", () => {
  assert.deepEqual(mentionQueryAt("oi @an", 6), { start: 3, query: "an" });
  assert.deepEqual(mentionQueryAt("@", 1), { start: 0, query: "" });
  assert.equal(mentionQueryAt("oi @ana ", 8), undefined);
  assert.equal(mentionQueryAt("a@an", 4), undefined);
});

test("intenção: perguntas e conversa não viram tarefa", () => {
  for (const text of [
    "Quanto tenho para pagar?", "Quem está me devendo?", "O que aguarda aprovação?", "O que você pode fazer?", "Como você pode me ajudar?",
    "Quais tarefas estão em andamento?", "oi", "Bom dia, pessoal!", "obrigado", "Você pode fazer o quê?", "pode me explicar a projeção?",
    "não envie nada ainda", "Posso pagar o fornecedor hoje?", "quero saber quanto o fornecedor cobra", "preciso de uma ajuda", "compra de cimento está atrasada?",
    "quero fazer uma pergunta", "me mostre as contas vencidas", "Qual fornecedor você recomenda e quanto ele cobra?", "marca de cimento mais barata?",
  ]) assert.equal(detectIntent(text, team), "ask", text);
});

test("intenção: pedidos viram tarefa, inclusive em forma de pergunta", () => {
  for (const text of [
    "Prepare as cobranças das faturas vencidas", "Ana, prepara um relatório", "pode preparar a cobrança do João?", "por favor, envie a cotação",
    "Oi Ana! Cobre o cliente X.", "preciso que você organize as contas", "quero que o Carlos cote 50 sacos de cimento", "preciso de um relatório de vendas",
    "faça uma cotação de cimento", "marque uma reunião com o fornecedor", "pague o boleto da luz", "confira as contas e prepare as cobranças",
    "O cliente atrasou, cobre ele", "busque três fornecedores", "agende o pagamento", "publique no Instagram", "lance a nota",
  ]) assert.equal(detectIntent(text, team), "delegate", text);
});

test("assunto: encaminha pela área de cada um", () => {
  assert.deepEqual(matchByTopic("Quanto tenho para pagar?", team), ["ana"]);
  assert.deepEqual(matchByTopic("faça uma cotação de cimento com três fornecedores", team), ["carlos"]);
  assert.deepEqual(matchByTopic("bom dia", team), []);
});

test("encaminhamento local: pergunta geral vai para todos; tarefa sem responsável claro, para ninguém", () => {
  assert.deepEqual(interpretLocally("Bom dia, pessoal!", team), { intent: "ask", employeeIds: ["ana", "carlos"] });
  assert.deepEqual(interpretLocally("Carlos, tudo certo?", team).employeeIds, ["carlos"], "nome no começo vale como chamar");
  assert.deepEqual(interpretLocally("Prepare as cobranças vencidas", team), { intent: "delegate", employeeIds: ["ana"] });
  assert.deepEqual(interpretLocally("Organize a festa de fim de ano", team), { intent: "delegate", employeeIds: [] }, "não cria uma tarefa repetida por pessoa");
  assert.deepEqual(interpretLocally("Prepare isso então", team, ["carlos"]), { intent: "delegate", employeeIds: ["carlos"] }, "continuação segue com quem falou por último");
});

test("continuação: quem respondeu depois da última mensagem do gestor", () => {
  assert.deepEqual(lastSpeakers([
    { id: "1", from: "employee", text: "antes", employeeId: "carlos" },
    { id: "2", from: "user", text: "oi" },
    { id: "3", from: "employee", text: "depois", employeeId: "ana" },
  ]), ["ana"]);
});

test("modelo: usa a resposta válida, filtra ids desconhecidos e cai na leitura local quando falha", async () => {
  const original = globalThis.fetch;
  const reply = (body: unknown, status = 200) => { globalThis.fetch = (async () => Response.json(body, { status })) as typeof fetch; };
  try {
    reply({ intent: "delegate", employeeIds: ["carlos", "intruso"] });
    assert.deepEqual(await interpretMessage({ text: "resolve o cimento", team, messages: [] }), { intent: "delegate", employeeIds: ["carlos"] });
    reply({ fallback: true }, 503);
    assert.deepEqual(await interpretMessage({ text: "Quanto tenho para pagar?", team, messages: [] }), { intent: "ask", employeeIds: ["ana", "carlos"] });
    reply({ intent: "apagar tudo" });
    assert.equal((await interpretMessage({ text: "Quanto tenho para pagar?", team, messages: [] })).intent, "ask");
  } finally {
    globalThis.fetch = original;
  }
});

test("conversa geral: no modo conectado a chave separa as empresas", () => {
  assert.equal(teamChatKey({ backendEnabled: false, organization: "A" }), "geral");
  assert.notEqual(teamChatKey({ backendEnabled: true, email: "x@y.z", organization: "A" }), teamChatKey({ backendEnabled: true, email: "x@y.z", organization: "B" }));
});
