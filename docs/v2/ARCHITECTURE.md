# Arquitetura — CrewOS

Este documento descreve a arquitetura **como está** (com base no código) e a arquitetura **alvo** da Crew 2.0, que reaproveita os mesmos módulos. Achados que motivam as mudanças estão em [AUDIT.md](AUDIT.md).

---

## 1. Stack

| Camada | Tecnologia | Versão (lockfile) |
|---|---|---|
| Aplicação web + API | Next.js (App Router, Turbopack, `proxy.ts`) | 16.3.0 |
| UI | React, Tailwind CSS 4, framer-motion, gsap, lenis, lucide | 19.2.8 |
| Validação | Zod | 4.4.3 |
| Banco, Auth, RLS | Supabase (`@supabase/ssr`, `supabase-js`) | 0.10.0 / 2.109.0 |
| IA | OpenAI Responses API via `fetch` (sem SDK) | — |
| Documentos | `pdfjs-dist` (texto de PDF), `tesseract.js` (OCR, `por`) | 5.4 / 7.0 |
| Agendamento | Vercel Cron → rotas internas | — |
| Testes | `node:test` + `tsx` | — |

Não há SDKs de Google nem de Conta Azul: os clientes são escritos à mão sobre `fetch`.

---

## 2. Três modos de execução (estado atual)

O comportamento muda conforme as variáveis de ambiente. Isso é a principal fonte de complexidade.

```text
                 NEXT_PUBLIC_SUPABASE_URL + chave pública?
                         │
            ┌────────────┴─────────────┐
           não                         sim
            │                           │
  NODE_ENV=production e            MODO SUPABASE (multi-tenant)
  CREWOS_ALLOW_DEMO≠true?          - sessão por cookie SSR
     │            │                - dados via /api/bootstrap (polling 30 s)
    sim          não               - worker /api/internal/tick
     │            │                - Conta Azul OAuth + sync (real, leitura)
  503 em tudo   MODO LOCAL / DEMO  - Google OAuth grava tokens (não usados)
                - conta e empresa em localStorage
                - estado do app em localStorage
                - Google: tokens em .crewos-data/ (arquivo)
                - cobranças/e-mails reais via Gmail (allowlist)
                - OCR de documentos (rota stateless)
```

Arquivos que decidem o modo: [config.ts](../../src/lib/supabase/config.ts), [proxy.ts](../../src/lib/supabase/proxy.ts), [demo-provider.tsx](../../src/features/demo/demo-provider.tsx) (`hasBackend`), [collection-api-security.ts](../../src/features/finance/collection-api-security.ts) (APIs locais recusam quando Supabase está configurado).

---

## 3. Mapa de módulos

```text
src/
├─ app/                    Rotas (UI e API). 31 páginas, 56 rotas de API.
│  ├─ (app)/               Área autenticada: central, equipe, delegacoes, aprovacoes, financeiro, compras, ...
│  ├─ (auth)/              acesso, login, cadastro, recuperar, nova-senha
│  └─ api/                 tasks, approvals, bootstrap, integrations/*, internal/*, webhooks, ana/*, carlos/*, sofia/*, lucas/*
├─ agents/                 "Runtime" de agentes
│  ├─ brains/              8 cérebros (Diretor, Ana, Carlos, Sofia, Júlia, Lucas, Marta, Rafael) + registry
│  ├─ providers/           OpenAIResponsesProvider, model-router, ProviderRegistry (não usado)
│  ├─ orchestration/       ContinuousWorker (usado), EmployeeOrchestrator (não usado)
│  ├─ tools/               mock-tools (não usado)
│  └─ core/contracts.ts    AIProvider, EmployeeTool, ToolContext
├─ integrations/           Integration Engine
│  ├─ core/                capability-registry, action-gateway, policy-engine, provider-registry, reliability, store, types, errors
│  ├─ security/            credential-vault (AES-256-GCM), sanitize
│  ├─ providers/           mock-adapter, google/ (oauth, workspace-client, local-credential-store), conta-azul/ (oauth, client, credential-store, normalizers, sync)
│  ├─ persistence/         SupabaseIntegrationStore
│  ├─ events/ webhooks/    EventBus, TriggerEngine, WebhookEngine (testados, não usados pela app)
│  ├─ flows/               ana-financial-inbox
│  └─ runtime.ts           monta ProviderRegistry com adapters mock + ActionGateway
├─ features/               Regras de domínio e estado de cliente
│  ├─ demo/                DemoProvider (contexto React global, 70 KB), seed, backend-adapter
│  ├─ local/               conta/workspace em localStorage, análise local de recebíveis
│  ├─ finance/             document-intelligence, financial-operations, collection-email, local-collection-store
│  ├─ procurement/         Carlos (local)
│  ├─ customer-operations/ Sofia/Lucas (local)
│  ├─ crew/                capabilities (catálogo de UI), autonomy (regras de UI), intelligence, director, employee-chat
│  ├─ auth/ organizations/ waitlist/
├─ services/job-queue.ts   claim/succeed/fail/waitForApproval sobre a tabela jobs
├─ lib/                    supabase (client/server/admin/proxy/config), auth (session, internal), rate-limit, api/responses
└─ types/domain.ts         Tipos de UI (DemoState etc.)
```

---

## 4. Componentes centrais

### 4.1 Brains (`src/agents/brains`)

- `defineBrain` valida com Zod uma definição declarativa: identidade, missão, especialidades, princípios, método, critérios de qualidade, escalonamento, política de memória, autonomia por ferramenta e raciocínio preferido.
- `buildBrainPrompt` transforma a definição em *system prompt*.
- `resolveEmployeeBrain` resolve por `configuration.brainKey` e, como fallback, por regex de cargo.
- **Uso real:** prompt do planejador do worker e prompt do chat. As chaves de `tools` do cérebro (`consult_accounts`, `generate_collection`, ...) **não** correspondem às capabilities do Integration Engine (`finance.accountsPayable.list`, ...).

### 4.2 Providers de IA (`src/agents/providers`)

- `OpenAIResponsesProvider`: `generateText`, `generateStructured` (JSON Schema estrito a partir de Zod), `streamText`; `store: false`, `safety_identifier` com hash da organização.
- `model-router`: três rotas (`fast/standard/complex`) por prioridade, tamanho e raciocínio do cérebro.
- `ProviderRegistry` (de IA): seleciona o "preferido" ou o primeiro — não é usado.
- Sem `OPENAI_API_KEY`, o worker usa um plano determinístico fixo de 3 passos.

### 4.3 Runtime contínuo

```text
POST /api/tasks ──insert──► tasks ──trigger enqueue_new_task──► jobs(queued)
                                                                   │
Vercel Cron ─► GET /api/internal/tick (Bearer secret)              │
   ├─ rpc enqueue_due_recurring_delegations                        │
   └─ loop: rpc claim_next_job (FOR UPDATE SKIP LOCKED) ◄──────────┘
            └─ ContinuousWorker.process
                 ├─ execute_task
                 │    ├─ plano (OpenAI estruturado ou fallback)
                 │    ├─ role_name ~ /financeiro/ ? analisa financial_accounts
                 │    │      └─ vencidos? cria approval + job waiting_approval
                 │    └─ senão: conclui a tarefa com o plano (nada é executado)
                 └─ resume_after_approval
                      └─ registra envio SIMULADO e conclui
PATCH /api/approvals/:id ─► rpc resolve_task_approval ─► trigger enqueue_approved_job ─► jobs(resume_after_approval)
```

Tabelas de suporte: `jobs`, `tool_executions` (idempotência), `provider_runs` (observabilidade de IA), `task_steps`, `activities`, `audit_logs`.

### 4.4 Integration Engine

```text
Employee (da tarefa) ─► Capability ─► ActionGateway.execute
                                         ├─ assertNoSecurityOverrides(payload)
                                         ├─ store.hasPermission(org, employee, capability)
                                         ├─ ProviderRegistry.resolve(capability, conexões do tenant por prioridade)
                                         ├─ store.reserveAction(idempotencyKey)  ← unique(org, key)
                                         ├─ decideAutonomy(políticas employee > org, capability > "*")
                                         │     └─ requer aprovação? createApproval → awaiting_approval
                                         └─ run: rate limit (memória) → withRetry → adapter.executeAction
                                                  → update action + audit_logs + activities
POST /api/integrations/approvals/:id/execute ─► ActionGateway.executeApproved (consome uma vez)
```

- **Capability Registry:** 34 capabilities universais em 6 domínios (`email`, `files`, `calendar`, `finance`, `crm`, `messages`), cada uma marcada `critical` ou não.
- **Provider Registry:** um adapter por `provider`; resolve a conexão ativa de maior prioridade que declara a capability.
- **Adapters registrados:** somente `MockProviderAdapter` (9 instâncias). O contrato `CrewIntegrationAdapter` já prevê `connect`, `disconnect`, `testConnection`, `executeAction`, `sync`, `verifyWebhook`, `normalizeWebhook`.
- **Persistência:** `SupabaseIntegrationStore` sobre `integrations`, `employee_permissions`, `employee_autonomy_policies`, `integration_actions`, `approvals`, `audit_logs`, `activities`.

### 4.5 Integrações reais (fora do Gateway)

| Integração | OAuth | Armazenamento de credencial | Operações implementadas | Ligada ao Gateway? |
|---|---|---|---|---|
| Conta Azul | Authorization Code + `state` + cookie de organização | `integration_credentials` cifrado, por organização, refresh automático | Leitura: pessoas (clientes/fornecedores), contas a receber, contas a pagar, contas financeiras, saldo atual → upsert em `financial_contacts`, `financial_accounts`, `financial_balances` | Não |
| Google Workspace | Authorization Code + PKCE + `state` | Modo Supabase: `integration_credentials` (não consumido). Modo local: arquivo `.crewos-data/` | Leitura Gmail (lista, mensagem), Calendar (eventos), envio Gmail com reconciliação por `Message-ID` — **apenas modo local** | Não |

### 4.6 Segurança

- Autenticação: Supabase Auth com cookies SSR; `proxy.ts` revalida claims e protege rotas; `requireOrganization` deriva o tenant da sessão (cookie `crewos_organization_id` só escolhe entre organizações das quais o usuário é membro).
- Autorização: papéis `owner/admin/manager/member/viewer` checados nas rotas + RLS por `is_organization_member/manager`.
- Rotas internas: Bearer `CREWOS_WORKER_SECRET` ou `CRON_SECRET` com comparação em tempo constante.
- Segredos: cofre AES-256-GCM com chave única de ambiente (sem rotação/versão efetiva).

### 4.7 Modelo de dados (resumo)

```text
organizations ─┬─ organization_members (role)
               ├─ digital_employees ─┬─ employee_permissions (capability, allowed)
               │                     ├─ employee_autonomy_policies (action_key, mode, limits)
               │                     ├─ employee_tools ─ tools            [não usado pela app]
               │                     ├─ employee_memories                 [não usado]
               │                     └─ conversations ─ messages          [não usado]
               ├─ tasks ─┬─ task_steps
               │         ├─ approvals (+ integration_action_id, capability, provider, integration_status)
               │         ├─ jobs ─ tool_executions / provider_runs
               │         └─ integration_actions
               ├─ integrations ─┬─ integration_credentials (só service role)
               │                ├─ integration_sync_states / integration_sync_runs
               │                └─ integration_webhook_deliveries   [não usado]
               ├─ financial_accounts / financial_contacts / financial_balances
               ├─ automation_events, webhook_endpoints, recurring_delegations, trigger_rules [trigger_rules não usado]
               ├─ activities, audit_logs, subscriptions
               └─ employee_metrics, crew_briefings ─ briefing_items   [só seed]
waitlist_leads (global, sem tenant)
```

---

## 5. Arquitetura alvo — Crew 2.0

Princípio: **uma funcionária = um conjunto de competências universais; cada empresa liga essas competências aos sistemas que já usa.** A Ana de uma empresa com Conta Azul e a Ana de uma empresa com Omie executam o mesmo procedimento; muda apenas o adapter resolvido pelo Provider Registry.

```text
                       ┌──────────────────────────────────────────┐
  Gatilhos             │            CREW RUNTIME (único)          │
  - delegação humana   │                                          │
  - recorrência  ─────►│  Job Queue (jobs, SKIP LOCKED)           │
  - webhook/e-mail     │        │                                 │
  - sync de ERP        │        ▼                                 │
                       │  Worker ─► Skill (procedimento da Ana)   │
                       │             │   ├─ passos determinísticos│
                       │             │   └─ IA só onde agrega     │
                       │             ▼                            │
                       │  ACTION GATEWAY (toda ação passa aqui)   │
                       │   permissão · policy única · aprovação · │
                       │   idempotência · auditoria · rate limit  │
                       │             │                            │
                       │  PROVIDER REGISTRY ─► resolve por tenant │
                       └─────────────┼────────────────────────────┘
              ┌──────────────┬───────┴──────┬────────────────┬──────────────┐
         Conta Azul      Omie (futuro)   Google Workspace   Banco/extrato   Gov (leitura
         adapter real    adapter         adapter real       (OFX/CSV)       autorizada)
```

Decisões estruturais:

1. **Um único modo de produção:** Supabase multi-tenant. O modo local vira apenas ambiente de desenvolvimento apontando para um Supabase local; o modo demo vira um *tenant de demonstração* com dados marcados, não um caminho de código paralelo.
2. **Skills de funcionário** substituem o `if (/financeiro/i)` do worker: cada competência da Ana é um procedimento versionado (`ana.invoice_intake`, `ana.bank_reconciliation`, `ana.document_processing`, `ana.gov_lookup`) que só age via capabilities.
3. **Uma policy de autonomia**, persistida, aplicada exclusivamente pelo Action Gateway. Cérebro e UI apenas exibem.
4. **Adapters reais registrados no runtime**, com credenciais lidas do cofre por organização. Mocks só em testes.
5. **Ferramentas internas também são capabilities** (ex.: `documents.parse`, `reconciliation.match`), executadas por um provider `crew-internal`. Assim a mesma trilha de permissão, aprovação e auditoria vale para tudo.
6. **Memória** fica restrita ao que tem valor operacional comprovado (regras de classificação aprovadas, mapeamentos de plano de contas, correspondências contraparte↔fornecedor), persistida por organização e consultada pelos skills — não um "histórico de conversa".

O plano de transição, em fases, está em [ROADMAP.md](ROADMAP.md).
