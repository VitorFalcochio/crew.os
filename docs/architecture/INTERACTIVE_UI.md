# Afterme Interactive UI (AIUI)

> **Status (2026-12-17): decisões da seção 11 aprovadas; I1 implementada.** I0 (auditoria, contrato e protótipo isolado) na branch `afterme/interactive-ui`, a partir de `afterme/chat-first`. I1 na branch `afterme/aiui-i1`, a partir de `afterme/interactive-ui`: só front-end. Runtime, banco e autenticação continuam intocados; a implementação operacional (I3 em diante) aguarda a Fase 1 (Runtime Único).

A AIUI é a infraestrutura compartilhada que permite a qualquer funcionário digital mostrar, dentro da conversa, resultados que o usuário consegue ler e usar: tabelas filtráveis, indicadores, gráficos, progresso de tarefas, pedidos de aprovação, evidências, documentos e arquivos produzidos.

Este documento **não cria outro sistema**. Ele evolui o contrato de blocos da estratégia Chat First ([CHAT_FIRST_STRATEGY.md](../design/CHAT_FIRST_STRATEGY.md), seção 6), que já tem oito tipos em produção.

---

## 1. O que já existe

| Peça | Onde | Estado |
|---|---|---|
| Contrato de blocos v1 (8 tipos: `text`, `attachment`, `table`, `task`, `approval`, `evidence`, `report`, `capability`) | `src/features/conversation/blocks.ts` | Em produção. Só tipos TypeScript: **sem validação em tempo de execução e sem versão**. |
| Registro de renderizadores exaustivo | `src/components/conversation/message-blocks.tsx` | Em produção. Um tipo novo não compila sem renderizador. |
| Blocos de trabalho real na conversa | `src/features/conversation/work.ts` (`employeeWorkBlocks`) | Em produção: aprovações pendentes e tarefas ativas, lidas do estado atual. |
| Ações por callback | `MessageBlockActions.onApprovalDecision` | Em produção: sem callback, o bloco é só leitura. |
| Persistência prevista | `toMessageRow` → `messages.content` + `messages.metadata.blocks` | Escrita pronta, **não usada**: o histórico ainda está no navegador (etapa D). |
| Tabelas `conversations` / `messages` | migração `202608060001` + policies `202608060002` | Existem, com RLS por organização (select e insert). **Não há policy de update em `messages`.** |
| Zod 4.6.7 | `package.json` | Usado nas rotas de API e nos contratos do agente. |
| Saída estruturada do modelo | `AIProvider.generateStructured<T>({ schema })` | Existe no provider; o chat não usa. |
| Streaming do modelo | `AIProvider.streamText()` → `ReadableStream` | Existe no provider; **nenhum chamador**. A rota `POST /api/employees/[id]/chat` devolve JSON inteiro. |
| Aprovação | `PATCH /api/approvals/[id]` → RPC `resolve_task_approval` | Papéis owner/admin/manager, organização da sessão, rate limit. |
| Execução de ação externa aprovada | `POST /api/integrations/approvals/[id]/execute` → Action Gateway | Idempotente (`integration_actions` tem `unique (organization_id, idempotency_key)`; aprovação já executada devolve o resultado anterior). |
| Delegar tarefa | `POST /api/tasks` | Valida com Zod; `requiresApproval` padrão `true`. |
| Marcação de simulação | Action Gateway e worker gravam `simulated: true` e atividade "Ação simulada (nenhum sistema externo foi alterado)" | Em produção. |
| Nada concluído sem evidência | Worker (Fase 0, RUN-01/02/03) | Em produção no worker. |
| Tempo real (Realtime, SSE, polling de eventos) | — | **Não existe.** |
| Componentes do Design System | `Table` (com ordenação), `Badge`, `StatusBadge`, `Button`, `Field`, `Input`, `Select`, `Checkbox`, `Card` | Prontos. **Não há biblioteca de gráficos** (e não é necessária: ver 4.12). |

## 2. O que realmente precisa ser desenvolvido

1. **Validação em tempo de execução** dos blocos (Zod), porque blocos passarão a vir do modelo e do banco.
2. **Versão** no que é gravado em `messages.metadata`, com leitura do v1 já existente.
3. **Envelope por parte** com estado (`ready`, `loading`, `error`, `unavailable`), para mostrar o esqueleto antes do dado e falhar um bloco sem perder a mensagem.
4. **Origem e proveniência**: quem pode criar cada tipo (modelo ou servidor) e de onde vieram os números (`source`).
5. **Nove tipos novos**: `metric`, `chart`, `timeline`, `checklist`, `comparison`, `document`, `artifact`, `integration`, `form`.
6. **Interação local** na tabela (ordenar, filtrar, selecionar) e no checklist.
7. **Registro de ações** que traduz uma referência declarada no bloco para uma rota que já existe, com chave de idempotência.
8. **Redutor de eventos** do runtime para atualizar blocos já exibidos.
9. **Streaming** da resposta em quadros tipados (texto e partes).
10. **Canal de eventos** por organização (Fase 1).
11. **Ligação de dados** ("dataset binding"): o modelo escolhe a visualização, o servidor preenche os números a partir do resultado da ferramenta (Fase 1).

Os itens 1 a 8 estão **prototipados** nesta etapa (seção 8). Os itens 9 a 11 dependem da Fase 1.

## 3. Princípios de experiência

- **A conversa continua sendo texto.** Um bloco aparece só quando ajuda a entender ou agir: uma lista com mais de 3 itens vira tabela; uma tendência vira gráfico; uma decisão vira aprovação. Uma resposta simples não ganha bloco.
- **Não é dashboard.** Recomendação para o runtime: no máximo **3 partes ricas por mensagem**, no máximo **1 gráfico**, e indicadores com até 4 números, sem cartões.
- **Texto primeiro.** Toda mensagem rica começa com uma frase que diz a conclusão ("O caixa fica abaixo do mínimo na semana 3"). O bloco é a prova, não a resposta.
- **Origem sempre visível.** Todo bloco com números mostra "Fonte: …". Dado de demonstração, local ou ilustrativo ganha selo.
- **Design System da Afterme.** Os blocos novos usam `.am-block` e os tokens existentes; nenhum estilo novo de cor fora da paleta de gráficos (validada).

---

## 4. Arquitetura

### 4.1 Fluxo

```
Runtime (Fase 1)                        Servidor                                   Cliente
─────────────────                       ─────────────────────────────              ─────────────────────────────
tarefa, passo, aprovação,   ──────►     builders por capability                    MessageParts
integration_action, atividade           (linhas do banco → blocos "server")  ─►   ├─ registro PART_RENDERERS
                                                                                   ├─ estados ready/loading/error/unavailable
modelo (generateStructured) ──────►     acceptModelBlocks                          ├─ interação local (filtro, seleção)
                                        (só blocos "model", fonte com ref)    ─►   └─ ações → registro → rota existente
                                        partSchema.parse                                         │
                                        messages.metadata { aiui: 2, parts }                     ▼
eventos do runtime  ─────────────────►  canal por organização  ─────────────►     applyRuntimeEvent (redutor puro)
```

### 4.2 Componentes pedidos × tipos do contrato

| Componente pedido | Tipo | Novo? | Origem | Fonte real prevista |
|---|---|---|---|---|
| Gráficos interativos | `chart` | Sim | modelo escolhe, servidor preenche | consultas do Gateway (Conta Azul) |
| Indicadores e métricas | `metric` | Sim | modelo escolhe, servidor preenche | idem |
| Tabelas com seleção, filtros e ordenação | `table` (v2) | Estende | modelo escolhe, servidor preenche | `financial_accounts`, Gateway |
| Formulários contextuais | `form` | Sim | modelo | envio vira ação do registro |
| Progresso de tarefas | `task` | Existe | servidor | `tasks` + `task_steps` |
| Timeline de atividades | `timeline` | Sim | servidor | `activities`, `audit_logs` |
| Pedidos de aprovação | `approval` | Existe | servidor | `approvals` (+ `integration_actions`) |
| Comparações | `comparison` | Sim | modelo escolhe, servidor preenche | resultados de ferramentas |
| Visualização de documentos | `document` | Sim | servidor | Storage + extração (Fase 2) |
| Relatórios | `report` | Existe | modelo | briefings reais (futuro) |
| Checklists | `checklist` | Sim | modelo | — (conferência local) |
| Evidências de execução | `evidence` | Existe | servidor | `integration_actions.external_id`, `audit_logs` |
| Arquivos e artefatos produzidos | `artifact` | Sim | servidor | Storage (Fase 2) |
| Estados de integração e reconexão | `integration` | Sim | servidor | `integrations.status` |
| (existentes) | `text`, `attachment`, `capability` | Existem | — | — |

### 4.3 Contratos TypeScript discriminados e schemas Zod

`src/features/interactive-ui/contracts.ts`. Os tipos TypeScript são **derivados dos schemas** (`z.infer`), então não há duas definições que possam divergir.

```ts
export const AIUI_VERSION = 2 as const;

export const blockSchemaV2 = z.discriminatedUnion("kind", [
  textBlock, attachmentBlock, tableV2, taskBlock, approvalBlock, evidenceBlock, reportBlock, capabilityBlock,
  metricBlock, chartBlock, timelineBlock, checklistBlock, comparisonBlock, documentBlock, artifactBlock, integrationBlock, formBlock,
]);
export type Block = z.infer<typeof blockSchemaV2>;

// Proveniência: dado "runtime" ou "integration" sem referência é recusado.
export const sourceSchema = z.object({
  kind: z.enum(["runtime", "integration", "local", "demo", "illustrative"]),
  label: text(120), ref: z.string().max(200).optional(), at: isoDate.optional(),
}).refine((s) => !["runtime", "integration"].includes(s.kind) || Boolean(s.ref));

// Links: só caminhos internos. Recusa "javascript:", "https://…" e "//host".
export const internalHref = z.string().max(300).regex(/^\/(?!\/)[\w\-./?=&%#]*$/);
```

Limites em todos os campos (tamanho de texto, até 500 linhas, 12 colunas, 4 séries, 60 pontos, 24 partes por mensagem) para que um bloco malformado ou exagerado não trave a interface.

**Compatibilidade com o v1:** `blockSchemaV1` reproduz exatamente `MessageBlock`. O teste checa a atribuição nos dois sentidos e que os oito exemplos validam sem mudar.

### 4.4 Versionamento

- O que é gravado: `messages.metadata = { aiui: 2, parts: MessagePart[] }`. O `content` continua sendo o texto legível (`partToText`), usado em busca, notificações e leitores de tela.
- Leitura tolerante (`readMessageMetadata`): aceita v2; aceita v1 (`metadata.blocks` sem versão) e converte com `upgradeV1` (a tabela ganha ids de linha e fonte "local"); qualquer outra coisa resulta em zero partes e o `content` continua aparecendo. **Nunca lança.**
- Partes inválidas dentro de uma v2 são descartadas uma a uma e registradas em `rejected`; o resto da mensagem aparece.
- Regras para mudar o contrato: campo novo é **opcional**; mudança incompatível cria `aiui: 3` e um `upgradeV2`. Um tipo novo exige renderizador (o compilador obriga), entrada em `BLOCK_ORIGIN` e texto em `partToText`.

### 4.5 Registro centralizado de renderizadores

`src/components/interactive-ui/message-parts.tsx`:

```ts
export const PART_RENDERERS: { [K in BlockKind]: Renderer<K> } = {
  text: legacy, attachment: legacy, task: legacy, approval: legacy, evidence: legacy, report: legacy, capability: legacy,
  table: (block, actions) => <InteractiveTable block={block} actions={actions} />,
  chart: (block) => <ChartView block={block} />,
  …
};
```

Os sete tipos v1 que não mudaram usam **o mesmo renderizador da produção** (`MessageBlocks`), para não existir dois visuais do mesmo bloco. Quando a AIUI entrar no produto, o registro antigo passa a ser este.

### 4.6 Mensagens com múltiplas partes

Uma mensagem é uma lista ordenada de **partes**. Cada parte tem um `id` estável e um estado:

```ts
type MessagePart =
  | { id; state: "ready"; block: Block }
  | { id; state: "loading"; kind: BlockKind; label: string }            // esqueleto, aria-busy
  | { id; state: "error"; kind; message: string; retryable: boolean }   // role="alert", "Tentar de novo"
  | { id; state: "unavailable"; kind; reason: string; href?: string };  // motivo conhecido + "Resolver"
```

O `id` permite que o streaming e os eventos substituam uma parte no lugar (de `loading` para `ready`) sem reordenar a conversa.

### 4.7 Atualização progressiva por eventos reais

`src/features/interactive-ui/events.ts` define os eventos (espelho do que o runtime já grava) e um **redutor puro**:

| Evento | Vem de | Efeito |
|---|---|---|
| `task.status` | `tasks.status` | Atualiza o bloco `task` com o mesmo `taskId`. **"concluída" sem `evidence` é recusado.** |
| `task.step` | `task_steps` | Atualiza ou acrescenta o passo na ordem. |
| `approval.resolved` | `approvals.status` | Atualiza o bloco `approval`. |
| `action.succeeded` | `integration_actions` (`succeeded`, `external_id`) | Acrescenta evidência à mensagem que mostra a tarefa. Simulada ⇒ rotulada "(simulado) … nenhum sistema externo foi alterado". |
| `integration.status` | `integrations.status` | Atualiza o bloco `integration`. |

Regras: o evento só **altera** blocos que já referenciam a mesma entidade; nunca cria tarefa, aprovação ou métrica; é idempotente por `seq` (reaplicar não muda nada); evento inválido é recusado. Na conversa, o estado real continua sendo o da entidade: ao recarregar, os blocos de origem `server` são remontados a partir do banco (regra "referência, não cópia" do v1).

### 4.8 Interações locais

Não alteram dados nem chamam APIs:

- **Tabela:** ordenar por coluna (`aria-sort`), filtrar com contagem anunciada ("1 de 5", `aria-live`), selecionar linhas com caixa acessível por linha e "selecionar todas as visíveis".
- **Gráfico:** tooltip ao passar o mouse, "Ver como tabela".
- **Checklist:** itens `checkable` marcados localmente (conferência), sem efeito no runtime.
- **Formulário:** validação nativa e do servidor; nada é enviado sem ação do registro.

Estado local não é persistido nesta etapa. Se for (ex.: filtro lembrado), vai para o estado da UI, nunca para o bloco.

### 4.9 Ações operacionais vinculadas às APIs existentes

O bloco **não carrega URL, método nem corpo**: só um `ActionRef` (tipo + ids). `src/features/interactive-ui/actions.ts` traduz para uma rota que já existe:

| `ActionRef` | Rota existente | Idempotência | Papéis |
|---|---|---|---|
| `approval.resolve` | `PATCH /api/approvals/:id` | `approval:<id>:<decisão>`; a RPC recusa aprovação já resolvida | owner, admin, manager |
| `integration.execute` | `POST /api/integrations/approvals/:id/execute` | `execute:<id>`; o Gateway devolve o resultado anterior (`unique (organization_id, idempotency_key)`) | owner, admin, manager; **pede confirmação** |
| `task.delegate` | `POST /api/tasks` | `delegate:<funcionário>:<hash(título+descrição)>` | todos os membros |
| `approval.request` | **não existe** | — | Bloqueado até a Fase 1 criar o caminho pelo Gateway |

O cliente usa `roles` só para esconder botões. **Quem decide é o servidor:** organização da sessão (`requireOrganization`), papel, estado da entidade e idempotência. A chave de idempotência hoje é só deduplicação no cliente; aceitá-la como cabeçalho nas rotas é trabalho da Fase 1.

### 4.10 Persistência futura dos blocos

- **Sem migration nova:** `messages.metadata` (jsonb) recebe `{ aiui: 2, parts }`; `messages.content` recebe o texto legível.
- Grava-se **o que foi mostrado** (snapshot com ids). Blocos de origem `server` são remontados do banco ao abrir a conversa, então o estado atual vence o snapshot.
- Partes em `loading` não são gravadas; partes em `error`/`unavailable` podem ser, para o histórico explicar o que aconteceu.
- `messages` não tem policy de update. A proposta não precisa dela: atualização progressiva acontece na tela e no estado das entidades, não reescrevendo a mensagem.

### 4.11 Estados de carregamento, erro e indisponibilidade

| Estado | Visual | Acessibilidade |
|---|---|---|
| `loading` | Esqueleto com três linhas (sem animação se `prefers-reduced-motion`) | `role="status"`, `aria-busy`, rótulo lido ("Carregando contas a receber") |
| `error` | Borda vermelha, mensagem e "Tentar de novo" se `retryable` | `role="alert"`; botão desabilitado sem `onRetry` |
| `unavailable` | Borda tracejada, motivo e "Resolver" (ex.: Configurações > Integrações) | texto normal, link nomeado |

`unavailable` é o caminho honesto para "não sei": integração desconectada, competência não disponível, Fase ainda não entregue. Nunca um número zerado no lugar.

### 4.12 Acessibilidade e responsividade

- Tabelas: `caption`, cabeçalhos com `scope`, região rolável alcançável por teclado, `aria-sort`, caixas de seleção com nome por linha.
- Gráficos: SVG com `role="img"` e descrição textual completa dos valores; "Ver como tabela"; legenda a partir de 2 séries; identidade nunca só pela cor. Regras da skill de visualização: um eixo só (nada de eixo duplo), barras até 24 px com ponta arredondada e base reta, linha de referência tracejada com nome e valor, eixo compacto ("R$ 42 mil") e valores completos no tooltip e na tabela. Cor da série 1 validada contra as superfícies clara (`#ffffff`) e escura (`#181817`).
- Sem biblioteca de gráficos: barras e linha em SVG cobrem o que o contrato permite, sem peso extra.
- Mobile: tabelas e comparações rolam na horizontal dentro do bloco; indicadores e campos de documento quebram em colunas; linha do tempo empilha horário e evento. O protótipo não tem rolagem lateral a 390 px.
- axe sem violações no protótipo, tema claro e escuro.

### 4.13 Streaming de respostas e de eventos operacionais

**Resposta do funcionário** (Fase 1): a rota de chat passa a devolver um fluxo NDJSON (ou SSE) de quadros tipados, cada um validado no servidor antes de sair:

```ts
type ChatFrame =
  | { type: "text.delta"; partId: string; delta: string }
  | { type: "part.start"; part: { id; state: "loading"; kind; label } }   // esqueleto aparece já
  | { type: "part.ready"; part: MessagePart }                              // substitui no lugar pelo id
  | { type: "part.error"; part: MessagePart }
  | { type: "done"; messageId: string }                                    // gravado em messages
  | { type: "abort"; reason: string };
```

O texto vem de `streamText()`; os blocos vêm de `generateStructured()` com o schema Zod (convertido com `z.toJSONSchema`) e passam por `acceptModelBlocks` antes de qualquer `part.ready`. Se o cliente perder a conexão, a mensagem gravada no `done` é a fonte; partes incompletas não são gravadas.

**Eventos operacionais** (Fase 1): um canal por organização alimenta `applyRuntimeEvent`. Recomendação: **Supabase Realtime** (`postgres_changes`) em `tasks`, `task_steps`, `approvals`, `integration_actions`, `integrations` e `activities`, porque respeita a RLS já testada entre organizações; ordenação e idempotência pelo `commit_timestamp`. Exige incluir essas tabelas na publicação do Realtime, ou seja, **uma migration**, por isso fica na Fase 1. Alternativa sem migration: leitura periódica das mesmas tabelas pela API existente enquanto a tarefa estiver ativa.

---

## 5. Segurança

| Requisito | Como o contrato garante | Onde |
|---|---|---|
| Não executar HTML ou JavaScript do modelo | Não existe tipo de bloco com HTML; tipos desconhecidos são descartados; textos são renderizados como texto React; nenhum `dangerouslySetInnerHTML` (teste). Links só internos (recusa `javascript:`, `https://`, `//`). | `contracts.ts`, teste |
| Validar todos os dados | `blockSchemaV2`/`partSchema` com limites; `readMessageMetadata` e `acceptModelBlocks` nunca confiam em entrada. | `contracts.ts` |
| Componentes não contornam permissões ou aprovações | Bloco só declara `ActionRef`; rota, método e corpo vêm do registro; servidor revalida papel e organização. Aprovação e tarefa são origem `server`: o modelo não consegue criar uma "aprovada". Executar ação externa sempre passa por aprovação e confirmação. | `actions.ts`, `BLOCK_ORIGIN` |
| Validar ações sensíveis no servidor | Rotas existentes já validam com Zod, `requireOrganization`, papel e RPC/Gateway. | rotas de API |
| Isolamento entre organizações | Nada no cliente escolhe organização; ações usam a organização da sessão; eventos via Realtime respeitam RLS; histórico já é filtrado por funcionários da empresa (Chat First). | rotas, RLS |
| Idempotência | Chave estável por ação; Gateway com `unique (organization_id, idempotency_key)`; redutor idempotente por `seq`. | `actions.ts`, `events.ts` |
| Dados reais × demonstrativos | `source.kind` obrigatório em blocos com números; `runtime`/`integration` exigem `ref`; `demo`, `local` e `illustrative` ganham selo visível. | `contracts.ts`, `SourceNote` |
| Nunca inventar eventos, evidências ou métricas | Evidência só de `action.succeeded` com `externalId`; métricas do modelo só com fonte verificável (Fase 1: o servidor preenche); indisponível vira estado `unavailable`, nunca zero. | `events.ts`, 4.11 |
| IA não conclui tarefa sem comprovação | `task` é origem `server` (o modelo não emite); `task.status = concluída` sem evidência é recusado pelo redutor; o worker já exige evidência (Fase 0). | `events.ts`, worker |

**Ligação de dados (Fase 1):** para tabelas, métricas, gráficos e comparações, o modelo não deve escrever números. Ele devolve a **visualização** (tipo, colunas, séries, título) e uma referência ao resultado de uma ferramenta executada no mesmo turno; o servidor confere que a referência existe naquela tarefa e organização e preenche os valores a partir de `integration_actions.output_data`. No protótipo, `acceptModelBlocks` já recusa fonte real sem `ref`; a conferência da `ref` contra as chamadas do turno é o trabalho que falta.

---

## 6. Exemplos de interação

**Caixa (Ana).** "Quais contas vencem nos próximos dias e como fica o caixa?" → uma frase com a conclusão; `metric` (a pagar, a receber, saldo projetado); `chart` de barras por semana com a linha "Saldo mínimo"; `table` de contas a pagar com filtro e seleção. Selecionar 2 contas e "Pedir aprovação para 2 itens" gera um pedido de aprovação (nunca pagamento direto). Conta Azul desconectado ⇒ as três partes viram `unavailable` com "Resolver".

**Cobrança (Ana).** "Pode cobrar os clientes com mais de 15 dias de atraso?" → `task` (planejando) e `approval` (3 e-mails, risco médio). Os eventos atualizam os passos; ao aprovar, a ação de e-mail passa pelo Gateway; a evidência aparece com o id da mensagem enviada (ou rotulada como simulada); só então a tarefa fica "Concluída".

**Decisão.** "Qual a melhor forma de pagar a fatura?" → `comparison` (à vista, no vencimento, em 3 vezes) com impacto no caixa e uma sugestão marcada. "Escolher" cria pedido de aprovação (depende da Fase 1).

**Delegação.** Um `form` curto (tarefa, detalhes, prioridade) preenchido a partir da conversa; "Delegar à Ana" chama `POST /api/tasks` com chave de idempotência.

**Documento (Fase 2).** Uma NF anexada vira `document` com os campos extraídos; campo com confiança baixa ganha "Conferir".

## 7. Componentes reutilizáveis

| Componente | Reutiliza | Novo |
|---|---|---|
| `MessageParts` / `PartView` | — | Renderiza partes em qualquer estado |
| `InteractiveTable` | `Table`, `TableHeaderCell` (ordenação), `Input`, `Button` | Filtro, seleção, ação sobre a seleção |
| `ChartView` | `Button`, `Table` (visão em tabela) | Barras/linha em SVG, tooltip, referência |
| `metric`, `timeline`, `document`, `artifact`, `integration` | `Badge`, `Link`, `buttonClassName` | Layouts leves sobre `.am-block` |
| `ChecklistView`, `FormView` | `Checkbox`, `Field`, `Input`, `Select`, `Textarea`, `Button` | — |
| `SourceNote` | `Badge` | Proveniência visível |
| Sete tipos v1 | `MessageBlocks` (produção) | — |

## 8. Protótipo isolado

Rota `/design-system/interactive-ui` (404 em produção, `noindex`, fora do menu, sem `DemoProvider`, sem `fetch`, garantido por teste). Arquivos:

- `src/features/interactive-ui/contracts.ts` — schemas Zod, versão, origem, envelope, leitura tolerante, filtro do modelo.
- `src/features/interactive-ui/events.ts` — eventos do runtime e redutor.
- `src/features/interactive-ui/actions.ts` — registro de ações.
- `src/components/interactive-ui/message-parts.tsx` + `aiui.css` — registro de renderizadores e blocos novos.
- `src/app/design-system/interactive-ui/` — `page.tsx`, `prototype.tsx`, `prototype.css`, `fixtures.ts`.
- `tests/interactive-ui.test.tsx` — 9 testes.

O que a tela mostra, com dados **ilustrativos e rotulados** (os dados de exemplo passam pela mesma validação que um bloco real):

1. Conversa de caixa com indicadores, gráfico e tabela interativa.
2. Cobrança com tarefa e aprovação, e um botão **"Reproduzir"** que aplica uma sequência fixa de eventos ilustrativos: os passos avançam, a aprovação muda, a tentativa de concluir sem evidência aparece como **recusada**, a evidência simulada chega rotulada e só então a tarefa conclui.
3. Comparação e formulário de delegação.
4. Documento, checklist, linha do tempo, arquivos produzidos, integração a reconectar e os três estados (`loading`, `error`, `unavailable`).
5. "Saída do modelo, depois do filtro": 5 blocos recebidos, 1 aceito, 4 descartados (HTML, aprovação inventada, métrica "real" sem referência, link externo), com o motivo.

Todos os botões de ação aparecem desabilitados com "Protótipo: nenhuma ação é executada".

## 9. Dependências da Fase 1 (e seguintes)

| Precisa de | Para | Fase |
|---|---|---|
| Runtime único no modo Supabase | Qualquer bloco de origem `server` com dado real | 1 |
| Adapters reais (Conta Azul leitura, Google) | Dados de `table`, `metric`, `chart`, `comparison`; evidências reais | 1 |
| Worker por skill, falha explícita | `task`/`timeline` fiéis; "concluída" só com evidência | 1 |
| UI de aprovação pelo Gateway, estados unificados (TD-18) | `approval` + `integration.execute` na conversa | 1 |
| Persistência de conversas (etapa D) | Gravar `{ aiui: 2, parts }` em `messages` | 1 |
| Realtime nas tabelas do runtime (migration de publicação) | Atualização progressiva sem recarregar | 1 |
| Saída estruturada + streaming na rota de chat | `ChatFrame`, `acceptModelBlocks` no servidor | 1 |
| Ligação de dados (ref do resultado da ferramenta) | Números do modelo só com fonte conferida | 1 |
| Caminho de "pedir aprovação" a partir de uma escolha | `approval.request` (comparação, seleção na tabela) | 1 |
| Storage por organização e extração | `document`, `artifact`, `attachment` real | 2 |
| Tenant de demonstração com selo | `source.kind = "demo"` | 1 |

## 10. Ordem incremental de implementação

Cada etapa é uma PR própria, em rascunho, com aprovação antes do merge.

| Etapa | Entrega | Backend? | Pré-requisito |
|---|---|---|---|
| **I0. Esta** | Auditoria, contrato v2, registro, eventos, ações, protótipo isolado, documento | Não | — |
| **I1. Contrato no produto** ✅ | O chat passa a usar `MessageParts` e `partSchema` para os blocos que já aparecem (aprovações e tarefas da etapa B). Visual igual; ganha validação e estados. | Não | Chat First (empilhada sobre a PR do Chat First enquanto ela não é mesclada) |
| **I2. Integração e estados honestos** | Bloco `integration` na conversa quando a integração do funcionário precisa de reconexão (estado que o produto já tem); `unavailable` onde hoje há silêncio. | Não | I1 |
| **I3. Persistência** | Gravar `{ aiui: 2, parts }` em `messages.metadata` junto com a etapa D; remontar blocos `server` do banco. | Sim (rotas) | Fase 1 / etapa D |
| **I4. Resposta estruturada e streaming** | Rota de chat com `ChatFrame`; `generateStructured` + `acceptModelBlocks`; ligação de dados com Conta Azul para `table`, `metric`, `chart`. | Sim | Fase 1 (adapters, runtime) |
| **I5. Eventos em tempo real** | Realtime nas tabelas do runtime + `applyRuntimeEvent`; aprovação e execução pela conversa, com idempotência aceita nas rotas. | Sim (migration de publicação) | Fase 1 (Gateway na UI, TD-18) |
| **I6. Formulários e comparações** | `form` → `task.delegate`; `approval.request` pelo Gateway para escolhas e seleções. | Sim | I5 |
| **I7. Documentos e artefatos** | `document`, `artifact` e anexos reais com Storage. | Sim | Fase 2 |

Critérios para avançar: testes do contrato verdes; axe sem violações desktop e mobile nos dois temas; nenhum número sem `source` real fora do tenant de demonstração (teste de conteúdo); roteiro validado em staging a partir de I3.

### 10.1 I1 entregue

- `employeeWorkParts` (`src/features/conversation/work.ts`) transforma os blocos de `employeeWorkBlocks` em partes com **id estável** (`approval:<id>`, `task:<id>`) e as valida com `partSchema`. Os blocos são exatamente os mesmos de antes.
- O chat (`/chat/[funcionário]`) renderiza o trabalho em andamento com `MessageParts` em vez de `MessageBlocks`. Aprovações e tarefas usam o mesmo renderizador da produção, então o visual não muda; a chave de cada item passa a ser o id (antes era a posição).
- Um bloco que não passa no contrato (por exemplo, aprovação sem descrição) não some nem quebra a conversa: vira `unavailable` com o motivo e o link para a tela própria (Aprovações ou Delegações).
- Nada de backend, migration, autenticação ou runtime. Teste: `aiui I1` em `tests/interactive-ui.test.tsx`.

## 11. Decisões para aprovação

**Aprovadas em 2026-12-17**, as seis, como escritas abaixo.

1. **Evoluir o contrato v1 para o v2** descrito aqui (17 tipos, Zod, `{ aiui: 2, parts }` em `messages.metadata`), em vez de um sistema paralelo.
2. **Origem por tipo:** o modelo só propõe blocos de apresentação; tarefas, aprovações, evidências, linha do tempo, documentos, artefatos e integrações só pelo servidor.
3. **Ligação de dados:** o modelo escolhe a visualização; os números vêm do resultado da ferramenta, conferido pelo servidor.
4. **Gráficos em SVG próprio**, sem biblioteca, limitados a barras e linha, um eixo, até 4 séries.
5. **Tempo real via Supabase Realtime** (com migration de publicação na Fase 1), com leitura periódica como alternativa.
6. **Ordem I1 a I7**, com I1 e I2 sem backend, logo depois do Chat First.

## 12. Riscos e questões em aberto

- **Tamanho de `metadata`:** tabelas grandes inflam a mensagem. Proposta: limite de 500 linhas no contrato e, acima de ~50, gravar só o resumo e remontar pelo servidor.
- **Modelo sugerindo blocos demais:** limite de partes por mensagem no servidor e instrução de sistema "texto primeiro".
- **Saída estruturada e streaming juntos:** o texto pode chegar antes dos blocos; o esqueleto (`part.start`) cobre a espera.
- **Realtime e RLS:** validar em staging com duas organizações (mesmo roteiro dos testes de RLS da Fase 0).
- **Chave de idempotência nas rotas:** hoje a idempotência está no Gateway e nas RPCs; aceitar o cabeçalho nas rotas é mudança de backend da Fase 1.
