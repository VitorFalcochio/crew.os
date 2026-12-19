# Dívida técnica

Catálogo priorizado. Cada item indica impacto, esforço estimado (P ≤ 1 dia · M 2–5 dias · G > 1 semana) e a ação recomendada. IDs de segurança e bugs vêm de [AUDIT.md](AUDIT.md).

Princípio de priorização para a Crew 2.0: **primeiro o que bloqueia a Ana em produção multi-tenant ou expõe dados; depois o que duplica regras; por último estética de código.**

---

## 1. Bloqueadores (P0)

| ID | Dívida | Impacto | Esforço | Ação |
|---|---|---|---|---|
| TD-01 | **Três modos de execução** (demo, local, Supabase) com caminhos de código paralelos; recursos reais só no modo local | Nada do que funciona de verdade chega ao cliente pagante | G | Supabase como único runtime; demo = tenant marcado; dev = Supabase local |
| TD-02 | **Action Gateway sem adapters reais** | Toda capability é simulada | M | Adapter `conta-azul` real (leitura primeiro) e `google-workspace` real, lendo credenciais do cofre por organização; mocks só em testes |
| TD-03 | **Google Workspace com credencial em arquivo** e cliente acoplado a ele | Impossível multi-tenant | M | `getValidGoogleAccessToken(organizationId)` espelhando o store do Conta Azul |
| TD-04 | **Correções de segurança** SEC-01 a SEC-04 | Vazamento e escalonamento | P–M | ver seção 5 |
| TD-05 | **Retomada pós-aprovação genérica** (RUN-01) e jobs órfãos (RUN-02) | Registros falsos de "cobrança enviada"; funcionários travados | M | Despachar retomada por `action_type`/`integration_action_id`; tratar recusa e ajuste no trigger |
| TD-06 | **Bugs de normalização Conta Azul** (INT-02, INT-03) | Valores financeiros errados no banco | P | parser monetário com detecção de separador; vencimento ausente = `null` + revisão |
| TD-07 | **Dependências vulneráveis** (Next crítica) e override de `nanoid` | Superfície de ataque | P | atualizar `next` ≥ 16.5.2, `zod` ≥ 4.6.6; remover/atualizar overrides; rodar build e testes |
| TD-08 | **Sem git e sem CI** | Nenhuma rastreabilidade das mudanças da 2.0 | P | `git init`, CI com typecheck/lint/test/build/audit |

## 2. Duplicação

| ID | O que está duplicado | Onde | Ação |
|---|---|---|---|
| TD-10 | **Quatro modelos de autonomia**: `AutonomyMode` da UI (`observe/approval_required/autonomous/blocked`), autonomia do cérebro (`read/draft/act_within_scope/approval_required/forbidden`), `AutonomyLevel` do Gateway (`observe_only/suggest/approval_required/automatic/automatic_with_limits`), e a coluna `mode` aceitando 8 valores | [autonomy.ts](../../src/features/crew/autonomy.ts), [brain.ts](../../src/agents/brains/brain.ts), [types.ts](../../src/integrations/core/types.ts), migration 5 | Um único enum persistido, aplicado só pelo Gateway; UI e cérebro leem dele |
| TD-11 | **Dois catálogos de "capacidade"**: `features/crew/capabilities.ts` (49 itens de marketing com `stage`) e o `CapabilityRegistry` (34 contratos técnicos). As ferramentas do cérebro usam uma terceira nomenclatura (`consult_accounts`, `generate_collection`) e a tabela `tools`, uma quarta | [capabilities.ts](../../src/features/crew/capabilities.ts), [capability-registry.ts](../../src/integrations/core/capability-registry.ts), seed | Fonte única: `CapabilityRegistry`; UI deriva o catálogo dele; remover `tools`/`employee_tools` ou mapear |
| TD-12 | **Dois `ProviderRegistry`** (IA e integrações) | `agents/providers`, `integrations/core` | Resolvido: o de IA virou a fábrica de provedores do [Afterme Engine](../architecture/AFTERME_ENGINE.md) |
| TD-13 | **Três stores locais quase idênticos** (cobranças, cotações, e-mails de Sofia/Lucas): fila em memória + JSON em disco + máquina de estados `awaiting_approval → sending → sent/failed` | `features/finance/local-collection-store.ts`, `features/procurement/local-quote-request-store.ts`, `features/customer-operations/local-outbound-email-store.ts` | Substituir pela `integration_actions` + Gateway (`email.send`) |
| TD-14 | **Rotas `approve-and-send` / `retry` copiadas** para Ana e Carlos; Sofia/Lucas já usam helper | `app/api/ana/*`, `app/api/carlos/*` | Uma rota de execução de ação aprovada (já existe: `/api/integrations/approvals/:id/execute`) |
| TD-15 | **Três implementações de OAuth token store** | callback Google inline, `google/local-credential-store.ts`, `conta-azul/credential-store.ts` | Um `OAuthCredentialStore` genérico por organização/provider |
| TD-16 | **Três rate limiters em memória** | `lib/rate-limit.ts`, `features/waitlist/rate-limit.ts`, `integrations/core/reliability.ts` | Um limiter com backend durável (tabela Postgres ou Redis/KV) |
| TD-17 | **Duas implementações de parse monetário BR** com comportamentos diferentes | `document-intelligence.ts` (`money`), `conta-azul/normalizers.ts` (`amount`) | Utilitário único testado |
| TD-18 | **Dois mapeamentos de status em PT/EN** (approvals `pendente/aprovada` ↔ `pending/approved`, coluna extra `integration_status`) | `supabase-store.ts`, migration 5 | Unificar estados de aprovação |

## 3. Código morto ou não ligado

| ID | Item | Ação |
|---|---|---|
| TD-20 | `agents/orchestration/orchestrator.ts`, `agents/tools/mock-tools.ts`, `delegationSchema` em `agents/core/contracts.ts` | Remover |
| TD-21 | `integrations/events/*`, `integrations/webhooks/webhook-engine.ts` (testados, não usados) | **Manter** e ligar na fase de gatilhos (são a base certa para e-mail → Ana) |
| TD-22 | Tabelas sem uso: `employee_memories`, `employee_tools`, `tools`, `trigger_rules`, `integration_webhook_deliveries`, `employee_metrics`, `crew_briefings`, `briefing_items` | Manter as que entram no roadmap (trigger_rules, webhook_deliveries, memories); documentar o resto como "reservado" ou remover em migration futura |
| TD-23 | `tests/orchestration.test.mjs` tautológico | Substituir por teste do `ContinuousWorker` com store falso |
| TD-24 | Pastas `IDEIAS/`, `ideiasdoclaude.txt`, `Designer/` na raiz do código | Mover para fora do repositório de produto ou para `docs/ideas` |

## 4. Complexidade excessiva

| ID | Item | Tamanho | Ação |
|---|---|---|---|
| TD-30 | `features/demo/demo-provider.tsx` — contexto React global que concentra estado, regras de negócio, chamadas de API e três modos | ~70 KB, 542 linhas muito longas | Quebrar por domínio após TD-01; regras de negócio vão para o servidor |
| TD-31 | `components/finance/ana-finance-workspace.tsx` | ~51 KB | Dividir em componentes por competência; preservar visual |
| TD-32 | Estilo de código com dezenas de instruções por linha (rotas de 1–2 linhas com 1.000+ caracteres) | rotas `api/integrations/*`, `continuous-worker.ts`, `supabase-store.ts` | Formatter (Prettier) antes de refatorar, para diffs legíveis |
| TD-33 | `landing-experience.module.css` (1.238 linhas) e animações (gsap, lenis, framer-motion) no mesmo bundle do produto | | Fora do escopo da Ana; avaliar separar landing do app depois |
| TD-34 | Worker com regra de negócio da Ana embutida (`executeFinancialTask`) | | Extrair para skill `ana.*` executada via capabilities |

## 5. Segurança — correções recomendadas

| ID | Correção |
|---|---|
| SEC-01 | Painel da lista de espera restrito a uma lista explícita de administradores da plataforma (ex.: `CREWOS_PLATFORM_ADMINS` ou tabela `platform_admins`), nunca a papel de tenant |
| SEC-02 | `organization_members`: managers só leem; mudanças de papel via RPC que impede promover acima do próprio papel e remover o último owner |
| SEC-03 | Policy engine: valor obrigatório numérico, lido pelo `amountPath` da capability; valor ausente/ inválido em capability com limite ⇒ exige aprovação; `observe_only` ⇒ bloqueia |
| SEC-04 | Conexões mock só com `INTEGRATION_MODE=mock` **explícito** e nunca em produção; nunca `upsert` sobre provider com credencial real |
| SEC-05/06/07 | Remover `for all` de `integrations`, `subscriptions`, `approvals` e `activities` para managers; escrita só via service role/RPC auditada |
| SEC-09 | Rate limit durável e por usuário/tenant |
| Cofre | Versionar chave (`key_version` já existe na tabela) e suportar rotação |

## 6. Dados e migrations

| ID | Dívida | Ação |
|---|---|---|
| TD-40 | Seed não reexecutável e com métricas/briefings fictícios | Separar `seed.sql` (catálogo) de `seed_demo.sql` (tenant demo), tudo com `on conflict` |
| TD-41 | Sem Supabase local (`config.toml`) nem testes de RLS | `supabase init`; testes SQL (pgTAP) para isolamento entre duas organizações |
| TD-42 | Sync Conta Azul sem remoção de itens apagados e com truncamento silencioso | Marcar `last_seen_at` por sync e arquivar não vistos; registrar truncamento |
| TD-43 | `financial_accounts.customer_name` usado também para fornecedores | Renomear para `counterparty_name` na migração de domínio da Ana |
| TD-44 | Sem tabela para documentos processados nem armazenamento de arquivos | `financial_documents` + Supabase Storage por organização |
