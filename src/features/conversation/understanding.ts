/**
 * Entender a mensagem: para quem ela é (@menções, nome, assunto) e se é pergunta ou tarefa.
 *
 * O caminho principal é o modelo (POST /api/chat/interpret). Estas funções puras cobrem as @menções,
 * que nunca dependem do modelo, e servem de reserva quando não há chave de IA ou a chamada falha.
 * Na dúvida, a mensagem é uma PERGUNTA: responder à toa custa menos que criar uma tarefa errada.
 * Testes em tests/conversation-understanding.test.ts.
 */
import type { ChatIntent, StoredChatMessage } from "./chat-store";

export interface TeamMember { id: string; name: string; role: string; department: string }

export interface Interpretation {
  intent: ChatIntent;
  /** Quem deve cuidar da mensagem. Vazio só em tarefa sem responsável claro. */
  employeeIds: string[];
}

export const fold = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? "";

/* ------------------------------------------------------------------ @menções */

// O @ precisa começar uma palavra: "compras@empresa.com" não é menção.
const MENTION = /(^|[^\p{L}\p{N}@._-])@([\p{L}\p{N}]+)/gu;
const EVERYONE = ["todos", "todas", "equipe", "geral"];

export interface Mentions { ids: string[]; everyone: boolean; /** Texto sem as menções reconhecidas. */ text: string }

export function parseMentions(text: string, employees: { id: string; name: string }[]): Mentions {
  const ids = new Set<string>();
  let everyone = false;
  const clean = text.replace(MENTION, (match, before: string, handle: string) => {
    const wanted = fold(handle);
    if (EVERYONE.includes(wanted)) { everyone = true; return before; }
    const found = employees.filter((employee) => fold(firstName(employee.name)) === wanted);
    if (!found.length) return match;
    found.forEach((employee) => ids.add(employee.id));
    return before;
  });
  return { ids: [...ids], everyone, text: clean.replace(/[ \t]{2,}/g, " ").replace(/\s+([,.!?;:])/g, "$1").replace(/^[\s,;:.]+/, "").trim() };
}

/** Trecho "@an" sendo digitado imediatamente antes do cursor. */
export function mentionQueryAt(text: string, caret: number): { start: number; query: string } | undefined {
  const match = text.slice(0, caret).match(/(?:^|[^\p{L}\p{N}@._-])@([\p{L}\p{N}]*)$/u);
  return match ? { start: caret - match[1].length - 1, query: match[1] } : undefined;
}

/* ------------------------------------------------------------------ pergunta ou tarefa */

const words = (value: string) => fold(value).match(/[\p{L}\p{N}]+/gu) ?? [];

const QUESTION = new Set("quanto quanta quantos quantas quem qual quais como quando onde por porque cade ha existe existem tem temos tenho devo posso podemos sera estou esta estao".split(" "));
/** Palavras que só introduzem um pedido. As de PEDIDO valem mesmo com "?" no fim ("pode preparar...?"). */
const FILLER = new Set("oi oie ola bom boa dia tarde noite tudo bem pessoal equipe time galera gente entao agora hoje amanha urgente ja tambem e ai".split(" "));
const REQUEST = new Set("favor pfv voce voces vc vcs alguem pode podem poderia poderiam consegue conseguem preciso precisamos quero queremos queria gostaria que de me nos".split(" "));
const WANT = new Set(["preciso", "precisamos", "quero", "queremos", "queria", "gostaria"]);
const ARTICLE_BEFORE_NAME = new Set(["o", "a", "ao", "pro", "pra", "para"]);
const ARTICLE = new Set(["um", "uma", "uns", "umas"]);
/** "Preciso de uma ajuda/explicação" é conversa, não tarefa. */
const TALK = /^(ajuda|inform|respost|opini|explica|sugest|dica|ideia|duvida|pergunta|conversa|palavra)/;
// Também são substantivos: "compra de cimento", "pesquisa do mercado".
const NOUN_LIKE = new Set(["compra", "marca", "pesquisa", "troca", "busca", "liga", "cota", "cobra", "programa"]);

const AR_STEMS = "prepar|cri|envi|mand|cobr|cot|compr|agend|marc|remarc|organiz|elabor|mont|atualiz|cadastr|registr|pag|ger|public|post|contat|lig|negoci|acompanh|revis|analis|compar|busc|procur|pesquis|levant|cancel|planej|program|prospect|qualific|encaminh|deleg|providenci|concili|lanc|solicit|apresent|troc|separ|avis|notific|import|export|gerenci|resolv".split("|");
const ER_FORMS = "faca faz facam fazer escreva escreve escrever redija redige redigir responda responde responder emita emite emitir resolva resolve resolver corrija corrige corrigir peca pede pedir abra abre abrir";
/** Infinitivo, imperativo e o imperativo coloquial: preparar / prepare / prepara. */
const ACTIONS = new Set<string>(ER_FORMS.split(" "));
for (const stem of AR_STEMS) {
  // Ajuste ortográfico antes de "e": marque, pague, lance.
  const soft = stem !== "lanc" && stem.endsWith("c") ? `${stem.slice(0, -1)}qu` : stem.endsWith("g") ? `${stem}u` : stem;
  for (const form of [`${stem}ar`, `${stem}a`, `${stem}em`, `${soft}e`, `${soft}em`]) ACTIONS.add(form);
}

function sentenceIsTask(sentence: string, names: Set<string>): boolean {
  const asked = sentence.endsWith("?");
  const tokens = words(sentence);
  let index = 0;
  let requested = false;
  let wanted = false;
  while (index < tokens.length && (FILLER.has(tokens[index]) || REQUEST.has(tokens[index]) || names.has(tokens[index]) || (ARTICLE_BEFORE_NAME.has(tokens[index]) && names.has(tokens[index + 1])) || (tokens[index] === "por" && tokens[index + 1] === "favor"))) {
    if (REQUEST.has(tokens[index])) requested = true;
    if (WANT.has(tokens[index])) wanted = true;
    index += 1;
  }
  const word = tokens[index];
  const next = tokens[index + 1] ?? "";
  if (!word) return false;
  // "preciso de um relatório de vendas"
  if (wanted && ARTICLE.has(word)) return Boolean(next) && !TALK.test(next);
  if (ACTIONS.has(word)) {
    if (asked && !requested) return false;
    if (NOUN_LIKE.has(word) && /^(de|do|da|dos|das)$/.test(next)) return false;
    // "você pode fazer o quê?", "quero fazer uma pergunta"
    if (/\bo que$/.test(tokens.join(" ")) || (word.startsWith("faz") && TALK.test(tokens[index + 2] ?? ""))) return false;
    return true;
  }
  if (QUESTION.has(word) || (word === "o" && next === "que")) return false;
  // "confira as contas e prepare as cobranças", "o cliente atrasou, cobre ele"
  return !asked && sentence.split(/\s+e\s+|,/i).slice(1).some((part) => ACTIONS.has(words(part)[0] ?? "") && !NOUN_LIKE.has(words(part)[0] ?? ""));
}

export function detectIntent(text: string, team: { name: string }[] = []): ChatIntent {
  const names = new Set(team.map((member) => fold(firstName(member.name))));
  const sentences = text.match(/[^.!?;\n]+[.!?;]*/g) ?? [];
  return sentences.some((sentence) => sentenceIsTask(sentence.trim(), names)) ? "delegate" : "ask";
}

/* ------------------------------------------------------------------ assunto → funcionário */

const TOPICS: { match: (member: TeamMember) => boolean; words: RegExp }[] = [
  { match: (m) => /fiscal/i.test(m.role), words: /^(imposto|tribut|fisca|nfe?$|nfse|das$|icms|iss$|simples$|sped|obrigac|declarac)/ },
  { match: (m) => /imobili/i.test(m.role), words: /^(imove|imobili|apartament|terreno|corretor|aluguel|alugue|locac|visita)/ },
  { match: (m) => m.department === "Financeiro" && !/fiscal/i.test(m.role), words: /^(conta|caixa|pagar|paga|pague|pagamento|receb|boleto|fatura|cobr|dever?$|devendo|devem?$|devedor|inadimpl|vencid|venciment|vence|atrasad|saldo|financ|despesa|receita|banc|concili|fluxo|extrato|lucro)/ },
  { match: (m) => m.department === "Compras", words: /^(compr|cota[crn]|cote|cota$|cotem|fornecedor|requisic|suprimento|materia[il]|orcamento|pedido|estoque|frete|insumo)/ },
  { match: (m) => m.department === "Atendimento", words: /^(atend|chamado|suporte|reclama|ticket|sac$|satisfac|devoluc|whatsapp)/ },
  { match: (m) => m.department === "Marketing", words: /^(marketing|campanha|post$|poste$|posts$|postag|instagram|facebook|linkedin|anuncio|conteudo|rede$|redes$|social|sociais|divulg|criativo)/ },
  { match: (m) => m.department === "Comercial" && !/imobili/i.test(m.role), words: /^(venda|vender|comercia|lead|prospec|proposta|funil|follow|oportunidade|negociac|crm$)/ },
];

/** Funcionários cujo assunto mais aparece na mensagem; empate devolve todos os empatados. */
export function matchByTopic(text: string, team: TeamMember[]): string[] {
  const tokens = words(text);
  const scored = team.map((member) => ({
    id: member.id,
    score: TOPICS.filter((topic) => topic.match(member)).reduce((sum, topic) => sum + tokens.filter((token) => topic.words.test(token)).length, 0),
  }));
  const best = Math.max(0, ...scored.map((item) => item.score));
  return best === 0 ? [] : scored.filter((item) => item.score === best).map((item) => item.id);
}

/** "Ana, como está o caixa?": o nome no começo vale como chamar a pessoa, mesmo sem @. */
function calledByName(text: string, team: TeamMember[]): string[] {
  for (const word of words(text)) {
    const member = team.find((item) => fold(firstName(item.name)) === word);
    if (member) return [member.id];
    if (!FILLER.has(word) && !REQUEST.has(word) && !ARTICLE_BEFORE_NAME.has(word)) return [];
  }
  return [];
}

/** Continuação da conversa ("e isso?", "prepare essa também"): vale para quem falou por último. */
const FOLLOW_UP = /^(isso|isto|esse|essa|esses|essas|este|esta|ele|ela|eles|elas|dele|dela|deles|delas|disso|nisso|mesmo|mesma|tambem|outro|outra)$/;

export function lastSpeakers(messages: StoredChatMessage[]): string[] {
  const ids = new Set<string>();
  for (let index = messages.length - 1; index >= 0 && messages[index].from !== "user"; index -= 1) {
    const id = messages[index].employeeId;
    if (id) ids.add(id);
  }
  return [...ids];
}

/** Reserva sem modelo. Pergunta sem assunto claro vai para todos; tarefa, não (viraria trabalho repetido). */
export function interpretLocally(text: string, team: TeamMember[], previous: string[] = []): Interpretation {
  const intent = detectIntent(text, team);
  const called = calledByName(text, team);
  if (called.length) return { intent, employeeIds: called };
  const topic = matchByTopic(text, team);
  // Tarefa tem um responsável: empate não é palpite, é pergunta de volta.
  if (topic.length && intent === "delegate" && topic.length > 1) return { intent, employeeIds: [] };
  if (topic.length) return { intent, employeeIds: topic };
  const known = previous.filter((id) => team.some((member) => member.id === id));
  if (known.length && (intent === "ask" || known.length === 1) && words(text).some((word) => FOLLOW_UP.test(word))) return { intent, employeeIds: known };
  if (team.length === 1 || intent === "ask") return { intent, employeeIds: team.map((member) => member.id) };
  return { intent, employeeIds: [] };
}

/** Modelo primeiro; sem chave, com erro ou resposta inválida, a leitura local. */
export async function interpretMessage(input: { text: string; team: TeamMember[]; messages: StoredChatMessage[] }): Promise<Interpretation> {
  const { text, team, messages } = input;
  // Failure cannot choose an executor by topic, name, keyword or regex.
  const explicit = parseMentions(text, team);
  const local: Interpretation = { intent: "ask", employeeIds: explicit.ids.length ? explicit.ids : team.map((member) => member.id) };
  try {
    const history = messages.filter((message) => message.from !== "system").slice(-6).map((message) => ({
      from: message.from === "user" ? "Gestor" : team.find((member) => member.id === message.employeeId)?.name ?? "Funcionário",
      text: message.text.slice(0, 600),
    }));
    const response = await fetch("/api/chat/interpret", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: text, history, team: team.map(({ id, name, role, department }) => ({ id, name, role, department })) }),
    });
    if (!response.ok) return local;
    const payload = await response.json() as Partial<Interpretation>;
    if (payload.intent !== "ask" && payload.intent !== "delegate") return local;
    const employeeIds = (payload.employeeIds ?? []).filter((id) => team.some((member) => member.id === id));
    if (!employeeIds.length && payload.intent === "ask") return { intent: "ask", employeeIds: team.map((member) => member.id) };
    return { intent: payload.intent, employeeIds };
  } catch {
    return local;
  }
}
