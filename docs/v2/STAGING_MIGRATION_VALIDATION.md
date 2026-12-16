# Plano de validação da migration da Fase 0 em staging

Migration: [`202612160001_phase0_security_runtime_hardening.sql`](../../supabase/migrations/202612160001_phase0_security_runtime_hardening.sql)
Rollback de ensaio: [`supabase/rollback/202612160001_phase0_security_runtime_hardening.down.sql`](../../supabase/rollback/202612160001_phase0_security_runtime_hardening.down.sql)

**Regras:**

- Nada deste plano roda em produção.
- O ambiente precisa ser um projeto Supabase separado (staging) ou um Supabase local. A branch só vai para a `main` depois que todos os critérios da [seção 9](#9-critérios-de-aprovação) estiverem comprovados.

## 1. O que já está comprovado e o que falta

| Item | Onde foi comprovado | Falta |
|---|---|---|
| A migration aplica sobre as 7 anteriores | PGlite (Postgres real em WASM), local e no CI | Supabase real |
| Isolamento entre duas organizações em 8 tabelas | `tests/db/rls-isolation.test.ts`, local e no CI | Via PostgREST com JWT real |
| SEC-02/05/06/07 e RUN-01/02/03 corrigidos | Mesmo arquivo, inclusive com as falhas reproduzidas no schema anterior | Via PostgREST e no app |
| O rollback restaura o catálogo anterior e a migration pode ser reaplicada | Teste "rollback da Fase 0 …" | Ensaio no Supabase |
| O app renderiza igual após a atualização de Next e Tailwind | Comparação pixel a pixel `main` × branch: 22 telas, desktop e mobile, 0 px de diferença | Fluxos com Supabase e worker |

O PGlite não tem PostgREST, GoTrue nem os grants e policies que o projeto real possa ter recebido fora do repositório. Este plano cobre essa diferença.

## 2. Pré-requisitos

1. **Ambiente:** uma das opções abaixo.
   - **Projeto Supabase de staging**, separado da produção, criado pelo responsável pela conta.
   - **Supabase local:** exige Docker e Supabase CLI, que não estavam disponíveis na máquina usada na Fase 0. O repositório não tem `supabase/config.toml`, então é preciso rodar `supabase init` uma vez e versionar o arquivo num commit separado.
2. **Dados:**
   - **Esquema:** as migrations do repositório.
   - **Seed:** `supabase/seed.sql` (catálogo) e, opcionalmente, `supabase/seed/demo.sql`.
   - **Dados reais:** não copie dados de produção para staging sem autorização e anonimização.
3. **Pessoas de teste:** dois usuários de teste em organizações diferentes, A e B. Na organização A, também um *manager* e um *member*. Use e-mails de teste, nunca de clientes.
4. **App apontando para staging:**
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` e `SUPABASE_SERVICE_ROLE_KEY` do projeto de staging.
   - `CREWOS_PLATFORM_ADMIN_EMAILS` com um e-mail de teste.
   - `INTEGRATION_MODE` vazio.
   - `CREWOS_WORKER_SECRET` e `CRON_SECRET` próprios de staging.

## 3. Antes de aplicar: comparar staging com o repositório

Se o staging foi criado a partir da produção, ou se alguém alterou policies pelo painel, o estado pode diferir do que as migrations descrevem. Rode estas consultas e guarde o resultado como evidência:

```sql
-- Migrations registradas
select version, name from supabase_migrations.schema_migrations order by version;

-- Policies das tabelas que a migration altera
select tablename, policyname, cmd, roles, qual, with_check from pg_policies
where schemaname = 'public' and tablename in ('organization_members','integrations','subscriptions','activities','approvals')
order by 1, 2;

-- Funções que serão substituídas e quem pode executá-las
select p.oid::regprocedure as funcao, p.proacl from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname in ('enqueue_approved_job','resolve_task_approval','claim_next_job','record_task_created_activity');
```

**Resultado esperado antes:**

- As policies `members_manage`, `integrations_tenant`, `subscriptions_tenant_manage`, `activities_tenant_insert` e `approvals_tenant_update` existem.
- `record_task_created_activity` não existe.

**Se houver policy a mais:** uma policy que não está nas migrations pode reabrir o que a Fase 0 fecha. Pare e registre o achado antes de continuar.

## 4. Backup

1. **Projeto de staging:** confirme que existe backup ou PITR. No mínimo, rode `pg_dump --schema-only` e um dump das tabelas afetadas.
2. **Supabase local:** `supabase db dump` antes de aplicar.

## 5. Aplicar

| Ambiente | Comando |
|---|---|
| Supabase local | `supabase db reset`, que aplica todas as migrations e o `seed.sql`, ou `supabase migration up` |
| Projeto de staging | `supabase link --project-ref <ref-de-staging>` e depois `supabase db push` |

Antes do `db push`, confira o *ref* do projeto: ele **nunca** pode ser o da produção.

Depois, repita as consultas da seção 3. **Resultado esperado depois:**

- Só existe `integrations_tenant_select` (SELECT) em `integrations`.
- Não existem `members_manage`, `subscriptions_tenant_manage`, `activities_tenant_insert` nem `approvals_tenant_update`.
- O trigger `record_task_created` existe em `tasks`.
- `claim_next_job` só pode ser executada por `service_role`.
- `resolve_task_approval` pode ser executada por `authenticated`, mas não por `anon`.

## 6. Testes via PostgREST

Use o JWT de cada usuário de teste, obtido no login pelo app ou pela API de auth do staging. Cada linha da tabela corresponde a um teste do PGlite. Registre o status HTTP e o corpo da resposta.

| # | Quem | Ação | Esperado |
|---|---|---|---|
| 1 | Owner A | `GET /rest/v1/tasks` | Só tarefas de A |
| 2 | Owner A | `GET /rest/v1/tasks?organization_id=eq.<B>` | `[]` |
| 3 | Owner A | `POST /rest/v1/tasks` com `organization_id` de B | Erro de RLS (403/401) |
| 4 | Manager A | `PATCH /rest/v1/organization_members?user_id=eq.<manager>` com `role=owner` | 0 linhas afetadas ou erro, e o papel não muda (SEC-02) |
| 5 | Manager A | `POST /rest/v1/organization_members` | Erro de RLS (SEC-02) |
| 6 | Manager A | `GET /rest/v1/integrations` | Lê as integrações de A |
| 7 | Manager A | `PATCH /rest/v1/integrations?id=eq.<id>` | 0 linhas, sem alteração (SEC-05) |
| 8 | Owner A | `PATCH /rest/v1/subscriptions` alterando plano ou preço | 0 linhas, sem alteração (SEC-06) |
| 9 | Member A | `POST /rest/v1/activities` | Erro de RLS (SEC-07) |
| 10 | Manager A | `PATCH /rest/v1/approvals` com `status=aprovada` | 0 linhas (SEC-07) |
| 11 | Manager A | `POST /rest/v1/rpc/resolve_task_approval` numa aprovação de A | Sucesso |
| 12 | Manager A | O mesmo RPC numa aprovação de B | Erro |
| 13 | Anônimo | `POST /rest/v1/rpc/resolve_task_approval` | Erro de permissão |
| 14 | Qualquer usuário | `POST /rest/v1/rpc/claim_next_job` | Erro de permissão; só o worker com service role consegue |
| 15 | Owner A | Criar tarefa pelo app | A atividade "Nova delegação recebida" aparece, gravada pelo trigger |

## 7. Fluxos no app e no worker (staging)

1. **Aprovação de tarefa (RUN-01):**
   - Crie uma tarefa para o funcionário financeiro e aprove a cobrança proposta.
   - **Esperado:** o job `resume_after_approval` é criado com `action_type`; a tarefa vai para "aguardando ferramenta"; a atividade diz "aprovadas, mas não enviadas".
   - **Nunca deve aparecer:** "Cobranças enviadas".
2. **Recusa (RUN-02):** recuse uma aprovação. **Esperado:** a tarefa fica cancelada, o job fica `failed/APPROVAL_REJECTED` e o funcionário volta a "disponível".
3. **Ajuste (RUN-02):** peça ajuste numa aprovação. **Esperado:** o job atual fica `ADJUSTMENT_REQUESTED`, surge um novo `execute_task` com a observação e uma nova aprovação.
4. **Lease (RUN-03):**
   - Com service role, ponha um job `running` com `locked_at` mais antigo que o lease (padrão: 10 min) e `attempt = max_attempts`. Chame o worker. **Esperado:** o job fica `dead` e `last_error.code` é `LEASE_EXPIRED`.
   - Repita com `attempt < max_attempts`. **Esperado:** o job volta para `queued`, com `run_after` no futuro.
5. **Lista de espera (SEC-01):** só o e-mail listado em `CREWOS_PLATFORM_ADMIN_EMAILS`, já confirmado, abre `/painel/lista-de-espera`; o owner de uma empresa não abre.
6. **Integrações (SEC-04):** com `INTEGRATION_MODE` vazio, conectar um mock retorna 501.
7. **Conta Azul (INT-02/03):** só se houver conta sandbox do Conta Azul. Sincronize e confira se títulos com valor ou vencimento inválido aparecem como "precisam de revisão".

## 8. Ensaio de rollback

1. Aplique `supabase/rollback/202612160001_phase0_security_runtime_hardening.down.sql` com `psql` ou no SQL editor do staging.
2. Repita as consultas da seção 3. **Esperado:** o estado é igual ao registrado antes da aplicação.
3. Reaplique a migration (`supabase db push` ou `psql -f`) e repita as consultas da seção 5.

O rollback **reabre** SEC-02/05/06/07 e RUN-01/02/03. Ele existe para ensaio e emergência, não como caminho normal. Não apaga dados: atividades gravadas pelo trigger e jobs finalizados pela nova lógica permanecem.

## 9. Critérios de aprovação

A Fase 0 só passa a "validada em staging" quando todos estes itens tiverem evidência anexada ao PR. O ensaio de rollback é a seção 8 acima.

- [ ] Comparação da seção 3 sem policies fora do repositório, ou com as diferenças explicadas.
- [ ] Migration aplicada em staging, com o estado da seção 5 conferido.
- [ ] Os 15 casos da seção 6 com o resultado esperado.
- [ ] Os fluxos 1 a 6 da seção 7 com o resultado esperado. O fluxo 7 só se houver sandbox.
- [ ] Rollback e reaplicação ensaiados (seção 8).
- [ ] Auditoria dos dados do Conta Azul executada em staging ([FINANCIAL_DATA_AUDIT.md](FINANCIAL_DATA_AUDIT.md), fase A).

## 10. Bloqueios conhecidos

- **Máquina usada na Fase 0:** não tinha Docker nem Supabase CLI.
- **Acesso:** não houve acesso a nenhum projeto Supabase. Quem tiver acesso à conta precisa criar o staging ou fornecer as credenciais dele, nunca as da produção.
