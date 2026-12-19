# Inventário reproduzível

Leitura estática da árvore de trabalho em 18/12/2026. Inclui alterações locais e arquivos ainda não commitados. HEAD não representa sozinho este estado. Não foram consultadas credenciais nem instâncias remotas.

```json
{
  "date": "2026-12-18",
  "head": "e4b6a25d2f894cc1f603256eaffaa15b92b0c72e",
  "branch": "afterme/rebranding-continuidade",
  "sourceFiles": 328,
  "codeFiles": 326,
  "codeLines": 30601,
  "apiRoutes": 59,
  "migrations": 11,
  "testFiles": 29,
  "tables": [
    "activities",
    "approvals",
    "artifacts",
    "audit_logs",
    "automation_events",
    "briefing_items",
    "conversations",
    "crew_briefings",
    "digital_employees",
    "employee_autonomy_policies",
    "employee_memories",
    "employee_metrics",
    "employee_permissions",
    "employee_templates",
    "employee_tools",
    "financial_accounts",
    "financial_balances",
    "financial_contacts",
    "integration_actions",
    "integration_credentials",
    "integration_sync_runs",
    "integration_sync_states",
    "integration_webhook_deliveries",
    "integrations",
    "jobs",
    "messages",
    "organization_members",
    "organizations",
    "profiles",
    "provider_runs",
    "recurring_delegations",
    "subscriptions",
    "task_steps",
    "tasks",
    "tool_executions",
    "tools",
    "trigger_rules",
    "waitlist_leads",
    "webhook_endpoints"
  ]
}
```

## Todas as rotas de API

Sinais de guarda são extraídos do texto; esta tabela não prova autorização correta. Rotas que delegam a helpers precisam ser avaliadas junto deles. A ausência de sinal não prova acesso público.

| Rota sob /api | Métodos | Guardas ou helpers encontrados |
|---|---|---|
| [/ana/collections/prepare](../../../src/app/api/ana/collections/prepare/route.ts) | POST | assertLocalCollectionApi |
| [/ana/collections/[id]/approve-and-send](../../../src/app/api/ana/collections/[id]/approve-and-send/route.ts) | POST | assertLocalCollectionApi |
| [/ana/collections/[id]/reject](../../../src/app/api/ana/collections/[id]/reject/route.ts) | POST | assertLocalCollectionApi |
| [/ana/collections/[id]/retry](../../../src/app/api/ana/collections/[id]/retry/route.ts) | POST | assertLocalCollectionApi |
| [/ana/collections/[id]](../../../src/app/api/ana/collections/[id]/route.ts) | GET, PATCH | assertLocalCollectionApi |
| [/approvals](../../../src/app/api/approvals/route.ts) | GET | requireOrganization |
| [/approvals/[id]](../../../src/app/api/approvals/[id]/route.ts) | PATCH | requireOrganization |
| [/artifacts/[id]](../../../src/app/api/artifacts/[id]/route.ts) | GET | requireEngineAccess |
| [/bootstrap](../../../src/app/api/bootstrap/route.ts) | GET | requireOrganization |
| [/carlos/quote-requests/prepare](../../../src/app/api/carlos/quote-requests/prepare/route.ts) | POST | assertLocalCollectionApi |
| [/carlos/quote-requests/[id]/approve-and-send](../../../src/app/api/carlos/quote-requests/[id]/approve-and-send/route.ts) | POST | assertLocalCollectionApi |
| [/carlos/quote-requests/[id]/reject](../../../src/app/api/carlos/quote-requests/[id]/reject/route.ts) | POST | assertLocalCollectionApi |
| [/carlos/quote-requests/[id]/retry](../../../src/app/api/carlos/quote-requests/[id]/retry/route.ts) | POST | assertLocalCollectionApi |
| [/carlos/quote-requests/[id]](../../../src/app/api/carlos/quote-requests/[id]/route.ts) | GET, PATCH | assertLocalCollectionApi |
| [/chat/capabilities](../../../src/app/api/chat/capabilities/route.ts) | GET | requireEngineAccess |
| [/chat/interpret](../../../src/app/api/chat/interpret/route.ts) | POST | requireEngineAccess |
| [/employees/[id]/chat](../../../src/app/api/employees/[id]/chat/route.ts) | POST, GET | requireEngineAccess |
| [/employees/[id]](../../../src/app/api/employees/[id]/route.ts) | PATCH | requireOrganization |
| [/events](../../../src/app/api/events/route.ts) | POST | requireOrganization |
| [/financial/accounts](../../../src/app/api/financial/accounts/route.ts) | GET, POST | requireOrganization |
| [/financial/documents](../../../src/app/api/financial/documents/route.ts) | POST | ver proxy / helpers importados; sem guard reconhecido na rota |
| [/integrations/actions](../../../src/app/api/integrations/actions/route.ts) | POST | requireOrganization |
| [/integrations/approvals/[id]/execute](../../../src/app/api/integrations/approvals/[id]/execute/route.ts) | POST | requireOrganization |
| [/integrations/connections](../../../src/app/api/integrations/connections/route.ts) | GET, POST | requireOrganization |
| [/integrations/connections/[id]](../../../src/app/api/integrations/connections/[id]/route.ts) | DELETE | requireOrganization |
| [/integrations/connections/[id]/test](../../../src/app/api/integrations/connections/[id]/test/route.ts) | POST | requireOrganization |
| [/integrations/conta-azul/callback](../../../src/app/api/integrations/conta-azul/callback/route.ts) | GET | requireOrganization |
| [/integrations/conta-azul/connect](../../../src/app/api/integrations/conta-azul/connect/route.ts) | GET | requireOrganization |
| [/integrations/conta-azul/disconnect](../../../src/app/api/integrations/conta-azul/disconnect/route.ts) | DELETE | requireOrganization |
| [/integrations/conta-azul/status](../../../src/app/api/integrations/conta-azul/status/route.ts) | GET | requireOrganization |
| [/integrations/conta-azul/sync](../../../src/app/api/integrations/conta-azul/sync/route.ts) | POST | requireOrganization |
| [/integrations/google/callback](../../../src/app/api/integrations/google/callback/route.ts) | GET | requireOrganization |
| [/integrations/google/connect](../../../src/app/api/integrations/google/connect/route.ts) | GET | requireOrganization |
| [/integrations/google/disconnect](../../../src/app/api/integrations/google/disconnect/route.ts) | DELETE | ver proxy / helpers importados; sem guard reconhecido na rota |
| [/integrations/google/messages/[id]](../../../src/app/api/integrations/google/messages/[id]/route.ts) | GET | ver proxy / helpers importados; sem guard reconhecido na rota |
| [/integrations/google/overview](../../../src/app/api/integrations/google/overview/route.ts) | GET | ver proxy / helpers importados; sem guard reconhecido na rota |
| [/integrations/google/status](../../../src/app/api/integrations/google/status/route.ts) | GET | ver proxy / helpers importados; sem guard reconhecido na rota |
| [/integrations/mock/gmail/events](../../../src/app/api/integrations/mock/gmail/events/route.ts) | POST | requireOrganization |
| [/integrations/permissions](../../../src/app/api/integrations/permissions/route.ts) | POST | requireOrganization |
| [/internal/conta-azul-sync](../../../src/app/api/internal/conta-azul-sync/route.ts) | GET | authorizeInternal |
| [/internal/tick](../../../src/app/api/internal/tick/route.ts) | GET, POST | authorizeInternal |
| [/lucas/follow-ups/prepare](../../../src/app/api/lucas/follow-ups/prepare/route.ts) | POST | prepareAgentEmail |
| [/lucas/follow-ups/[id]/approve-and-send](../../../src/app/api/lucas/follow-ups/[id]/approve-and-send/route.ts) | POST | sendAgentEmail |
| [/lucas/follow-ups/[id]/reject](../../../src/app/api/lucas/follow-ups/[id]/reject/route.ts) | POST | rejectAgentEmail |
| [/lucas/follow-ups/[id]/retry](../../../src/app/api/lucas/follow-ups/[id]/retry/route.ts) | POST | sendAgentEmail |
| [/lucas/follow-ups/[id]](../../../src/app/api/lucas/follow-ups/[id]/route.ts) | GET, PATCH | getAgentEmail, patchAgentEmail |
| [/me](../../../src/app/api/me/route.ts) | GET | requireOrganization |
| [/recurring](../../../src/app/api/recurring/route.ts) | GET, POST | requireOrganization |
| [/recurring/[id]](../../../src/app/api/recurring/[id]/route.ts) | PATCH, DELETE | requireOrganization |
| [/settings](../../../src/app/api/settings/route.ts) | PATCH | requireOrganization |
| [/sofia/replies/prepare](../../../src/app/api/sofia/replies/prepare/route.ts) | POST | prepareAgentEmail |
| [/sofia/replies/[id]/approve-and-send](../../../src/app/api/sofia/replies/[id]/approve-and-send/route.ts) | POST | sendAgentEmail |
| [/sofia/replies/[id]/reject](../../../src/app/api/sofia/replies/[id]/reject/route.ts) | POST | rejectAgentEmail |
| [/sofia/replies/[id]/retry](../../../src/app/api/sofia/replies/[id]/retry/route.ts) | POST | sendAgentEmail |
| [/sofia/replies/[id]](../../../src/app/api/sofia/replies/[id]/route.ts) | GET, PATCH | getAgentEmail, patchAgentEmail |
| [/tasks](../../../src/app/api/tasks/route.ts) | GET, POST | requireOrganization |
| [/waitlist](../../../src/app/api/waitlist/route.ts) | POST, GET | requireWaitlistAdmin |
| [/webhooks](../../../src/app/api/webhooks/route.ts) | GET, POST | requireOrganization |
| [/webhooks/[key]](../../../src/app/api/webhooks/[key]/route.ts) | POST | matchesSecret |

## Ordem das migrations

- [202608060001_initial_schema.sql](../../../supabase/migrations/202608060001_initial_schema.sql)
- [202608060002_multi_user_backend.sql](../../../supabase/migrations/202608060002_multi_user_backend.sql)
- [202608060003_continuous_operations.sql](../../../supabase/migrations/202608060003_continuous_operations.sql)
- [202608060004_crew_intelligence.sql](../../../supabase/migrations/202608060004_crew_intelligence.sql)
- [202608100001_integration_engine.sql](../../../supabase/migrations/202608100001_integration_engine.sql)
- [202608100002_waitlist.sql](../../../supabase/migrations/202608100002_waitlist.sql)
- [202608110001_conta_azul_financial_sync.sql](../../../supabase/migrations/202608110001_conta_azul_financial_sync.sql)
- [202612160001_phase0_security_runtime_hardening.sql](../../../supabase/migrations/202612160001_phase0_security_runtime_hardening.sql)
- [202612180001_afterme_engine.sql](../../../supabase/migrations/202612180001_afterme_engine.sql)
- [202612180002_default_team.sql](../../../supabase/migrations/202612180002_default_team.sql)
- [202612180003_chat_artifacts.sql](../../../supabase/migrations/202612180003_chat_artifacts.sql)

## Arquivos de teste

- [tests/afterme-engine.test.ts](../../../tests/afterme-engine.test.ts)
- [tests/art-direction.test.tsx](../../../tests/art-direction.test.tsx)
- [tests/brains.test.ts](../../../tests/brains.test.ts)
- [tests/capabilities.test.ts](../../../tests/capabilities.test.ts)
- [tests/chat-activities.test.tsx](../../../tests/chat-activities.test.tsx)
- [tests/chat-first.test.tsx](../../../tests/chat-first.test.tsx)
- [tests/chat-skills.test.ts](../../../tests/chat-skills.test.ts)
- [tests/conversation-understanding.test.ts](../../../tests/conversation-understanding.test.ts)
- [tests/crew-intelligence.test.ts](../../../tests/crew-intelligence.test.ts)
- [tests/customer-operations.test.ts](../../../tests/customer-operations.test.ts)
- [tests/dashboard-shell.test.tsx](../../../tests/dashboard-shell.test.tsx)
- [tests/db/rls-isolation.test.ts](../../../tests/db/rls-isolation.test.ts)
- [tests/default-team.test.ts](../../../tests/default-team.test.ts)
- [tests/deployment-mode.test.ts](../../../tests/deployment-mode.test.ts)
- [tests/design-system.test.tsx](../../../tests/design-system.test.tsx)
- [tests/director.test.ts](../../../tests/director.test.ts)
- [tests/employee-chat.test.ts](../../../tests/employee-chat.test.ts)
- [tests/financial-operations.test.ts](../../../tests/financial-operations.test.ts)
- [tests/immersive-landing.test.tsx](../../../tests/immersive-landing.test.tsx)
- [tests/integration-engine.test.ts](../../../tests/integration-engine.test.ts)
- [tests/interactive-ui.test.tsx](../../../tests/interactive-ui.test.tsx)
- [tests/landing.test.tsx](../../../tests/landing.test.tsx)
- [tests/local-finance.test.ts](../../../tests/local-finance.test.ts)
- [tests/orchestration.test.ts](../../../tests/orchestration.test.ts)
- [tests/phase0-regressions.test.ts](../../../tests/phase0-regressions.test.ts)
- [tests/procurement.test.ts](../../../tests/procurement.test.ts)
- [tests/providers.test.ts](../../../tests/providers.test.ts)
- [tests/solutions.test.tsx](../../../tests/solutions.test.tsx)
- [tests/waitlist.test.ts](../../../tests/waitlist.test.ts)
