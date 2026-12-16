# Auditoria técnica — CrewOS (retomada 2.0)

Data: 2026-12-16 · Escopo: repositório completo · Nenhuma funcionalidade foi alterada durante a auditoria.

Documentos relacionados: [ARCHITECTURE.md](ARCHITECTURE.md) · [CURRENT_STATE.md](CURRENT_STATE.md) · [TECHNICAL_DEBT.md](TECHNICAL_DEBT.md) · [ROADMAP.md](ROADMAP.md)

---

## 1. Resumo executivo

O CrewOS tem **uma boa fundação de arquitetura** (contrato universal de capabilities, Action Gateway com permissão/autonomia/aprovação/idempotência, cofre AES-256-GCM, fila durável com `SKIP LOCKED`, RLS por organização) e **código que compila, passa no lint, nos testes e no build**.

O problema central não é qualidade de compilação, e sim **desconexão**:

1. **Existem três produtos paralelos** no mesmo código — modo demo (seed em memória), modo "MVP local" (localStorage + arquivos em `.crewos-data/`, monousuário) e modo Supabase (multi-tenant). Os fluxos reais da Ana (OCR de documentos, envio de cobrança por Gmail) **só existem no modo local**, que é bloqueado em produção. O modo Supabase, o único permitido em produção, **desliga explicitamente** upload de documentos, análise de cobrança e importação.
2. **O Integration Engine não está ligado aos clientes reais.** O runtime registra apenas adapters mock, inclusive com os nomes `conta-azul` e `google-workspace` ([runtime.ts:8](../../src/integrations/runtime.ts#L8)). Os clientes reais de Google e Conta Azul existem, mas são chamados por rotas próprias, fora do Gateway.
3. **O worker contínuo executa apenas um fluxo** (recebíveis vencidos → aprovação → envio **simulado**). Para todos os outros cargos ele conclui a tarefa com o próprio plano, sem executar nada ([continuous-worker.ts:115](../../src/agents/orchestration/continuous-worker.ts#L115)).
4. **Nenhuma das quatro competências-alvo da Ana existe de ponta a ponta em produção**: não há lançamento de nota fiscal em ERP, não há conciliação bancária, o processamento de documentos não persiste no modo multi-tenant e não há nenhuma integração governamental.

Foram encontrados **4 problemas de segurança de alta severidade** (vazamento cross-tenant da lista de espera, escalonamento de papel via RLS, bypass do limite de autonomia, sobrescrita de conexão real por mock) e **bugs funcionais confirmados por execução** (valores do Conta Azul inflados 100×, vencimento ausente vira "hoje", aprovação de qualquer tipo dispara "Cobranças enviadas").

**Recomendação:** não recriar. Consolidar em **um único runtime multi-tenant (Supabase)**, ligar os adapters reais ao Action Gateway, corrigir os achados de segurança e construir as competências da Ana como capabilities universais sobre o que já existe. Detalhes em [ROADMAP.md](ROADMAP.md).

---

## 2. Método

- Leitura integral de `src/agents`, `src/integrations`, `src/app/api`, `src/lib`, `src/services`, `src/features` (exceto componentes de UI puramente visuais, inspecionados por busca), `supabase/migrations`, `supabase/seed.sql`, `tests/` e `docs/`.
- Busca de usos (grep) para identificar código morto e tabelas sem leitura/escrita.
- Execução dos comandos de qualidade do `package.json` após `npm ci` com o lockfile.
- Execução de sondas pontuais (script `tsx` fora do repositório) para confirmar comportamento de normalizadores e do policy engine.
- **Limites:** não há projeto Supabase, credenciais OAuth nem chave OpenAI no ambiente. Nenhuma chamada real a Google, Conta Azul, OpenAI ou Supabase foi feita. RLS e funções SQL foram auditadas por leitura, não executadas. O diretório **não é um repositório git** (apesar de `docs/mvp-roadmap.md` afirmar o contrário), então não há histórico para consultar.

---

## 3. Resultados dos comandos

Ambiente: Node v26.13.1, npm 11.20.0, Windows 11.

| Comando | Resultado | Observações |
|---|---|---|
| `npm ci` | ✅ sucesso | `node_modules` não existia; instalado pelo lockfile |
| `npm run typecheck` (`tsc --noEmit`) | ✅ 0 erros | `strict: true` |
| `npm run lint` (`eslint .`) | ✅ 0 erros, 0 avisos | config `next/core-web-vitals` + `next/typescript` |
| `npm test` | ✅ **60/60** passando, 0 falhas, ~3,5 s | ver ressalvas abaixo |
| `npm run build` (`next build`, Turbopack) | ✅ sucesso, 63 rotas | apenas aviso de depreciação do Node (`module.register`) |
| `npm audit --omit=dev` | ❌ **7 vulnerabilidades: 1 crítica, 5 altas, 1 moderada** | `next` 16.3.0 (crítica), `zod` <4.6.6, `sharp`, `source-map-js`, `fast-uri`, `nanoid` ≤3.3.17, `semver` |
| `npm outdated` | ⚠️ 24 pacotes defasados | `next` 16.3.0 → 16.5.2; `zod` 4.4.3 → 4.6.7 |

### Ressalvas sobre os testes

- Os testes são **unitários e puros**. Nenhum teste exercita Supabase, RLS, funções SQL, rotas HTTP, o `ContinuousWorker` contra banco, nem os fluxos de UI.
- [tests/orchestration.test.mjs](../../tests/orchestration.test.mjs#L4) é **tautológico**: define a função `runSensitiveTool` dentro do próprio teste e verifica essa função. Não importa nada de `src/`. Os 2 testes desse arquivo não cobrem o orquestrador real.
- [tests/providers.test.ts](../../tests/providers.test.ts) cobre o roteamento de modelo e o provider OpenAI com `fetch` falso, mas não o fluxo do worker.
- O arquivo mais valioso é [tests/integration-engine.test.ts](../../tests/integration-engine.test.ts) (16 testes do Gateway, cofre, sanitização, triggers, webhooks e normalizadores Conta Azul) — todos com store em memória e adapters mock.
- O override `"nanoid": "3.3.11"` em [package.json:46](../../package.json#L46) **força** uma versão hoje vulnerável.

---

## 4. Achados por severidade

Legenda: **C** crítico · **A** alto · **M** médio · **B** baixo. "Confirmado" = reproduzido por execução; "Por leitura" = inferido do código/SQL sem executar.

### 4.1 Segurança e isolamento multi-tenant

| ID | Sev. | Achado | Evidência | Status |
|---|---|---|---|---|
| SEC-01 | **A** | **Vazamento cross-tenant da lista de espera.** `requireWaitlistAdmin` aceita owner/admin de *qualquer* organização; a listagem usa service role sobre a tabela global `waitlist_leads` (nome, e-mail, empresa, cargo). Como o cadastro é público e `create_organization_with_owner` torna o criador owner, qualquer pessoa que crie uma conta lê todos os leads. | [admin-auth.ts:15](../../src/features/waitlist/admin-auth.ts#L15), [waitlist-store.ts:118](../../src/features/waitlist/waitlist-store.ts#L118) | Por leitura |
| SEC-02 | **A** | **Escalonamento de papel via RLS.** A policy `members_manage` (`for all`) permite a qualquer `manager` inserir/alterar linhas de `organization_members`, inclusive promover-se a `owner` ou adicionar usuários arbitrários, chamando o PostgREST diretamente. | [initial_schema.sql:125](../../supabase/migrations/202608060001_initial_schema.sql#L125) | Por leitura |
| SEC-03 | **A** | **Bypass do limite de autonomia.** `amountFrom` usa `Number(...)`; valores em string como `"1.000,00"` viram `NaN → 0`, então `automatic_with_limits` executa automaticamente uma ação acima do limite. O campo `amountPath` do registry não é usado. | [policy-engine.ts:3](../../src/integrations/core/policy-engine.ts#L3) | **Confirmado** |
| SEC-04 | **A** | **Conexão mock sobrescreve conexão real.** `POST /api/integrations/connections` faz `upsert` por `(organization_id, provider)` com `status: connected`, `metadata.simulated`. Com `INTEGRATION_MODE` ausente o padrão é `mock`; criar o provider `conta-azul` substitui a linha da conexão OAuth real e amplia capabilities para escrita simulada. | [connections/route.ts:20](../../src/app/api/integrations/connections/route.ts#L20), [mock-adapter.ts:11](../../src/integrations/providers/mock-adapter.ts#L11) | Por leitura |
| SEC-05 | M | `integrations_tenant` (`for all`, managers) permite a managers editar `integrations` direto pelo PostgREST (status, capabilities, priority), contornando a regra "apenas owner/admin" das rotas. | [initial_schema.sql:138](../../supabase/migrations/202608060001_initial_schema.sql#L138) | Por leitura |
| SEC-06 | M | `subscriptions_tenant_manage` permite a managers alterar plano/preço da própria assinatura. | [multi_user_backend.sql:150](../../supabase/migrations/202608060002_multi_user_backend.sql#L150) | Por leitura |
| SEC-07 | M | `activities_tenant_insert` permite a qualquer membro inserir atividades arbitrárias — a timeline/"auditoria" visível ao gestor pode ser forjada. `approvals_tenant_update` permite resolver aprovações sem passar pela RPC que grava `audit_logs`. | [crew_intelligence.sql:89](../../supabase/migrations/202608060004_crew_intelligence.sql#L89) | Por leitura |
| SEC-08 | M | **Dependências vulneráveis**, incluindo `next` 16.3.0 (crítica: exposição de cookie HttpOnly, injeção de resposta cross-client, envenenamento de cache) e `zod` (exaustão de memória). | `npm audit` | **Confirmado** |
| SEC-09 | M | Rate limiting **em memória por instância** em três implementações diferentes; ineficaz em serverless. O chat usa chave por *slug do funcionário*, compartilhada por todos os usuários. | [rate-limit.ts:1](../../src/lib/rate-limit.ts#L1), [chat/route.ts:29](../../src/app/api/employees/%5Bid%5D/chat/route.ts#L29) | Por leitura |
| SEC-10 | B | Webhook genérico valida tamanho só pelo cabeçalho `content-length` (não pelo corpo lido). | [webhooks/[key]/route.ts:8](../../src/app/api/webhooks/%5Bkey%5D/route.ts#L8) | Por leitura |
| SEC-11 | B | `/api/financial/documents` não autentica no handler (depende do proxy) e não tem rate limit; OCR é CPU-intensivo. | [documents/route.ts:20](../../src/app/api/financial/documents/route.ts#L20) | Por leitura |

**Pontos fortes confirmados:** contexto de organização sempre derivado da sessão; rotas validam `employeeId` contra a organização; credenciais OAuth cifradas (AES-256-GCM) em tabela sem policy para `authenticated`; OAuth Google com PKCE e `state`; OAuth Conta Azul com `state` e vínculo de organização em cookie; segredos de webhook guardados como hash e comparados em tempo constante; `claim_next_job` e `enqueue_*` restritos à `service_role`; sanitização recursiva de segredos em logs; bloqueio de chaves de segurança em payloads (`assertNoSecurityOverrides`).

### 4.2 Runtime e execução contínua

| ID | Sev. | Achado | Evidência | Status |
|---|---|---|---|---|
| RUN-01 | **A** | **Qualquer aprovação dispara "Cobranças enviadas".** O trigger `enqueue_approved_job` cria `resume_after_approval` para toda aprovação aprovada; o worker não verifica `action_type` e sempre registra `generate_collection` simulado e a atividade "Cobranças enviadas" — inclusive para aprovações do Integration Engine (ex.: conta a pagar). | [continuous_operations.sql:112](../../supabase/migrations/202608060003_continuous_operations.sql#L112), [continuous-worker.ts:101-108](../../src/agents/orchestration/continuous-worker.ts#L101) | Por leitura |
| RUN-02 | **A** | **Recusa ou "ajuste solicitado" deixam o job órfão.** Recusa põe a tarefa em `cancelada`, mas o job fica `waiting_approval` para sempre e o funcionário fica em `aguardando_aprovacao`. Ajuste põe a tarefa em `planejando` sem novo job. | [multi_user_backend.sql:123](../../supabase/migrations/202608060002_multi_user_backend.sql#L123) | Por leitura |
| RUN-03 | M | Recuperação de lease expirado recoloca o job em `queued` **sem checar `max_attempts`** → um job que sempre estoura o tempo entra em loop infinito. | [continuous_operations.sql:130](../../supabase/migrations/202608060003_continuous_operations.sql#L130) | Por leitura |
| RUN-04 | M | Roteamento do worker por regex no nome do cargo (`/financeiro/i`), não por `brainKey` nem por capability. | [continuous-worker.ts:47](../../src/agents/orchestration/continuous-worker.ts#L47) | Por leitura |
| RUN-05 | M | Tarefas não financeiras são marcadas `concluida` com a nota "Ferramentas específicas deste cargo serão conectadas em módulos próprios" — o sistema reporta conclusão sem trabalho executado. | [continuous-worker.ts:115](../../src/agents/orchestration/continuous-worker.ts#L115) | Por leitura |
| RUN-06 | B | Cron de 1 em 1 minuto (`vercel.json`) e `maxDuration` de 300 s exigem plano pago da Vercel; não há worker dedicado. | [vercel.json](../../vercel.json) | Por leitura |
| RUN-07 | B | Nomes de modelo padrão (`gpt-5.6-luna/terra/sol`) não são verificáveis a partir do repositório; ficam dependentes de variáveis de ambiente. | [model-router.ts:6](../../src/agents/providers/model-router.ts#L6) | Não verificado |

### 4.3 Integrações

| ID | Sev. | Achado | Evidência | Status |
|---|---|---|---|---|
| INT-01 | **A** | Action Gateway só tem adapters mock registrados. Nenhuma capability executa em sistema real pelo Gateway. | [runtime.ts:8](../../src/integrations/runtime.ts#L8) | Por leitura |
| INT-02 | **A** | **Conta Azul: valor em string com ponto decimal é inflado 100×** (`"1250.50"` → `125050`), pois o normalizador remove todos os pontos antes de trocar vírgula. | [normalizers.ts:5](../../src/integrations/providers/conta-azul/normalizers.ts#L5) | **Confirmado** |
| INT-03 | M | Conta Azul: vencimento ausente/ inválido vira **a data de hoje** silenciosamente. | [normalizers.ts:12](../../src/integrations/providers/conta-azul/normalizers.ts#L12) | **Confirmado** |
| INT-04 | M | Conta Azul: sync é *full refresh* limitado a 20 páginas × 500 itens por recurso (trunca sem aviso) e nunca remove/arquiva registros apagados no ERP. Somente leitura. | [client.ts:47](../../src/integrations/providers/conta-azul/client.ts#L47) | Por leitura |
| INT-05 | **A** | Google Workspace: leitura e envio reais **só funcionam com credenciais em arquivo local** (`.crewos-data/google-workspace.json`), uma conta para toda a instalação, bloqueado em produção. No modo Supabase o OAuth grava tokens cifrados por organização, mas **nenhum código os consome**; as rotas de leitura retornam 501. | [local-credential-store.ts:24](../../src/integrations/providers/google/local-credential-store.ts#L24), [overview/route.ts:5](../../src/app/api/integrations/google/overview/route.ts#L5) | Por leitura |
| INT-06 | M | Lógica de tokens OAuth duplicada em três lugares (callback Google inline, store local Google, store Conta Azul). | ver [TECHNICAL_DEBT.md](TECHNICAL_DEBT.md) | Por leitura |

### 4.4 Produto e verdade operacional

| ID | Sev. | Achado | Evidência | Status |
|---|---|---|---|---|
| PRD-01 | **A** | No modo Supabase, upload de documentos, análise de cobrança e importação são desligados no cliente. | [demo-provider.tsx:340](../../src/features/demo/demo-provider.tsx#L340), [:286](../../src/features/demo/demo-provider.tsx#L286), [:218](../../src/features/demo/demo-provider.tsx#L218) | Por leitura |
| PRD-02 | M | Métricas exibidas com valores padrão inventados quando ausentes no banco (`performance` 90, `successRate` 95). | [backend-adapter.ts:30](../../src/features/demo/services/backend-adapter.ts#L30) | Por leitura |
| PRD-03 | M | A Central mostra uma agenda fixa ("14:00 Conciliação financeira — Ana") em todos os modos, inclusive produção. | [central/page.tsx:38](../../src/app/%28app%29/central/page.tsx#L38) | Por leitura |
| PRD-04 | M | O chat com IA mapeia slugs (`ana`, `carlos`...) para cérebros; no modo Supabase os IDs são UUID e a rota responde 404. O contexto é enviado pelo cliente. | [chat/route.ts:7](../../src/app/api/employees/%5Bid%5D/chat/route.ts#L7) | Por leitura |
| PRD-05 | M | NF-e em XML não tem nenhum campo extraído (valor, emitente, CNPJ). A classificação documental é por regex em texto livre. | [document-intelligence.ts](../../src/features/finance/document-intelligence.ts) | **Confirmado** |
| PRD-06 | M | Quatro sistemas de autonomia divergentes: frontend permite "enviar cobrança" automaticamente até R$ 500; o cérebro exige aprovação; o policy engine do Gateway usa outra escala; a tabela usa uma quinta nomenclatura. | [autonomy.ts:48](../../src/features/crew/autonomy.ts#L48), [ana-financeiro.ts](../../src/agents/brains/ana-financeiro.ts) | Por leitura |
| PRD-07 | B | Memória dos funcionários: tabelas `employee_memories`, `conversations`, `messages` existem, mas nenhum código lê ou escreve nelas. | grep | Por leitura |

### 4.5 Migrations e dados

- As 7 migrations são **lineares e aditivas**; a 4ª e a 5ª corrigem constraints de forma idempotente (`drop … if exists`). Não foram encontradas incompatibilidades de ordem.
- `employee_autonomy_policies.mode` aceita **8 valores** de duas nomenclaturas (`observe/autonomous/blocked` e `observe_only/suggest/automatic/automatic_with_limits`), mapeadas em código.
- O seed **não é reexecutável**: `employee_autonomy_policies`, `employee_metrics`, `activities` e `briefing_items` não têm `on conflict`. Ele também publica métricas e briefings fictícios para a "Construtora Alpha" e, ao inserir tarefas, o trigger cria jobs `execute_task` para elas.
- Não há estrutura de testes de banco (pgTAP ou similar), nem `supabase/config.toml`.

---

## 5. Diagnóstico das competências da Ana (objetivo comercial)

| Competência-alvo | O que existe de fato | Lacuna |
|---|---|---|
| Lançamento de notas fiscais | Classificador regex de PDF/imagem/texto (modo local); capability `finance.accountsPayable.create` no registry, executável apenas por mock; fluxo `processAnaFinancialInbox` (mock) | Sem parser NF-e XML, sem persistência multi-tenant de documentos, sem adapter de escrita real em ERP |
| Conciliação bancária | Vínculo simples documento↔lançamento por valor+contraparte no modo local; saldos e eventos lidos do Conta Azul | Sem importação de extrato (OFX/CNAB/CSV), sem motor de conciliação, sem baixa no ERP |
| Processamento de documentos | Pipeline real (pdfjs + tesseract + classificador) em rota stateless; organização/duplicidade em memória do navegador | Desligado no modo Supabase; sem armazenamento, sem fila, sem revisão humana persistida |
| Consultas a sistemas governamentais | **Nada** — nenhuma referência a Receita, SEFAZ, e-CAC, certificado digital ou similar | Tudo a construir |

---

## 6. Conclusão

O que é real hoje, em produção multi-tenant: autenticação, onboarding, organizações e papéis, tarefas e fila durável, aprovação humana com auditoria, análise determinística de recebíveis a partir de `financial_accounts`, OAuth e sincronização somente leitura do Conta Azul, OAuth do Google (sem uso posterior), webhooks genéricos e recorrências.

O que é real apenas no MVP local monousuário: OCR/extração de documentos, preparação e envio real de e-mails (Ana, Carlos, Sofia, Lucas) via Gmail com allowlist e idempotência por `Message-ID`.

O que é simulado: todo o Action Gateway (adapters mock), o envio de cobranças no worker, a simulação de Gmail, os demais funcionários além da Ana, métricas, briefings e a agenda da Central.

A base é aproveitável. O esforço prioritário é **unificar e ligar**, não reescrever.
