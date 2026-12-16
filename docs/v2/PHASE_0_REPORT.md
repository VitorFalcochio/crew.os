# Fase 0 — Relatório técnico: fundação segura

Data: 2026-12-16 · Branch: `crew-v2/foundation` (local, **não enviada** ao GitHub) · Base: `origin/main` @ `8632f83`

Fontes: [AUDIT.md](AUDIT.md), [TECHNICAL_DEBT.md](TECHNICAL_DEBT.md), [ROADMAP.md](ROADMAP.md).

## Resumo

- **Corrigido e com teste:** SEC-01 a SEC-08 e INT-02/03. Também corrigi RUN-01/02/03 e o RUN-05, porque ele violava a regra de que nada é concluído sem evidência.
- **Testes:** 86 testes unitários e 15 testes de banco, todos passando. Os testes de banco rodam num Postgres real (PGlite) com as migrations do repositório e comprovam o isolamento entre duas organizações.
- **Dependências:** `npm audit` mostra 0 vulnerabilidades, antes eram 8 (1 crítica).
- **Ainda não validado:** a migration nova não foi aplicada em nenhum Supabase real e o CI nunca rodou no GitHub. Detalhes em [Problemas pendentes](#problemas-pendentes).
- **Fora do escopo:** nenhuma funcionalidade nova, nenhuma mudança visual e nenhum deploy.

---

## 1. Controle de versão

O diretório local não tinha `.git`. Ignorando a quebra de linha (CRLF/LF), seu conteúdo era idêntico ao `main` de `github.com/VitorFalcochio/crew.os` (verificado com `diff -rq --strip-trailing-cr`); a única diferença era `docs/v2/`.

O diretório foi ligado ao histórico original sem sobrescrever nada:

1. `git init` seguido de `git remote add origin` e `git fetch`.
2. `git reset --mixed origin/main`: aponta para o histórico remoto sem tocar nos arquivos.
3. Branch `crew-v2/foundation`.

Não foi criado histórico independente. Não houve push nem force push.

Notas:

- **Identidade dos commits:** autor `VitorFalcochio` com e-mail noreply do GitHub, configurada só neste repositório para não expor e-mail pessoal no repositório público.
- **`next-env.d.ts`:** é regenerado a cada build (o Next alterna entre `.next/dev/types` e `.next/types`). Restaurei antes de cada commit.

### Commits (do mais antigo ao mais recente)

| Commit | Conteúdo |
|---|---|
| `30ea999` | Documentos da auditoria (`docs/v2`) |
| `8d6fe86` | Dependências: SEC-08 |
| `3907176` | SEC-01. Inclui por engano a remoção de `tests/orchestration.test.mjs`, que pertencia ao commit de testes (`0861747`) |
| `f140988` | SEC-03 + parser monetário |
| `ea7f22f` | SEC-04 |
| `8f3ad5b` | INT-02, INT-03 |
| `2d3593b` | Migration: SEC-02/05/06/07, RUN-01/02/03 |
| `144ac3b` | Worker: RUN-01, RUN-05 |
| `0861747` | Testes de regressão, worker real e RLS |
| `57770c2` | Seeds: catálogo × demonstração |
| `0735345` | CI e `.env.example` |

## 2. Dependências (SEC-08)

| Pacote | Antes | Depois | Motivo |
|---|---|---|---|
| `next`, `eslint-config-next` | 16.3.0 | 16.5.2 | vulnerabilidade crítica |
| `zod` | ^4.1.5 (4.4.3 instalado) | ^4.6.7 | alta (exaustão de memória) |
| `tailwindcss`, `@tailwindcss/postcss` | 4.1.12 | 4.3.5 | o `@tailwindcss/oxide` 4.1.12 dependia de `tar` 7.x vulnerável (alta); a versão 4.3.5 não depende mais do `tar` |
| override `nanoid: 3.3.11` | fixava versão vulnerável | removido (resolve para 3.3.20) | alta |
| override `js-yaml: 4.1.0` | fixava versão antiga | removido (resolve para 4.3.3) | revisão dos overrides |
| transitivas (`fast-uri`, `sharp`, `source-map-js`, `semver`, `cross-spawn`, `minimatch`, `brace-expansion`, `@typescript-eslint/*`) | vulneráveis | corrigidas via `npm audit fix` | sem `--force` |
| `@electric-sql/pglite` (dev) | — | 0.6.3 | testes de banco sem Docker |

O lockfile foi atualizado e commitado. As atualizações de Next e Tailwind são minor: o build passa, mas **não houve verificação visual nem navegação no app** (ver riscos).

## 3. Achados corrigidos e evidências

"Antes" indica como a falha foi confirmada antes da correção:

- **Reproduzido:** um teste no schema anterior ou contra o código original falhou.
- **Por leitura:** confirmado só lendo o código, sem executar.

| Achado | Correção | Antes | Evidência após |
|---|---|---|---|
| **SEC-01** Lista de espera vazava para owner/admin de qualquer empresa | Acesso só para e-mail **confirmado** em `CREWOS_PLATFORM_ADMIN_EMAILS`; lista vazia nega todos. [admin-auth.ts](../../src/features/waitlist/admin-auth.ts), [platform-admin.ts](../../src/features/waitlist/platform-admin.ts) | Por leitura | `phase0-regressions`: "SEC-01 …" |
| **SEC-02** Manager se promovia a owner pela API do banco | Remove a policy `members_manage`. Nenhuma escrita direta em `organization_members`; o owner continua sendo criado por `create_organization_with_owner` | **Reproduzido** no schema anterior | `rls-isolation`: "SEC-02 (antes…)" e "SEC-02: manager não se promove…" |
| **SEC-03** Valor `"1.000,00"` burlava o limite automático | Parser monetário único ([money.ts](../../src/lib/money.ts)). Valor ausente, inválido, ambíguo, zero ou negativo exige revisão humana. Usa o `amountPath` da capability. `observe_only`/`suggest` **bloqueiam** ações críticas (`POLICY_BLOCKED`). Policies inativas são ignoradas. [policy-engine.ts](../../src/integrations/core/policy-engine.ts) | **Reproduzido** (8 testes SEC-03 falham no código original) | 8 testes SEC-03 em `phase0-regressions`, 2 deles passando pelo Gateway |
| **SEC-04** Mock sobrescrevia conexão real; mock ligado por padrão | Mock só com `INTEGRATION_MODE=mock` explícito e nunca com `NODE_ENV=production` ([mock-mode.ts](../../src/integrations/providers/mock-mode.ts)). A rota devolve 409 se existir conexão real ou com credenciais. Resultados simulados sempre trazem `simulated: true` e a atividade diz "Ação simulada (nenhum sistema externo foi alterado)" | Por leitura | 4 testes SEC-04 |
| **SEC-05** Managers editavam `integrations` | Managers passam a ter só leitura (`integrations_tenant_select`) | **Reproduzido** | "SEC-05/06 …" |
| **SEC-06** Managers editavam a assinatura | Remove a policy `subscriptions_tenant_manage` | **Reproduzido** | "SEC-05/06 …" |
| **SEC-07** Atividades forjáveis; aprovações resolvidas sem a RPC | Remove `activities_tenant_insert` e `approvals_tenant_update`. A atividade "Nova delegação recebida" passa a ser gravada pelo trigger `record_task_created` | **Reproduzido** | "SEC-07 …" (2 testes) |
| **SEC-08** Dependências vulneráveis | Seção 2 | `npm audit`: 8 | `npm audit`: 0 |
| **INT-02** `"1250.50"` virava 125050 | Normalizador usa o parser único. Valor ou saldo inválido não é importado e vai para `counts.review`, com motivo, e para a atividade da sincronização | **Reproduzido** | "INT-02 …" (3 testes) |
| **INT-03** Vencimento ausente virava hoje | `parseProviderDate`: aceita só `YYYY-MM-DD` válido e preserva o dia informado pelo ERP; o restante vai para revisão | **Reproduzido** | "INT-03 …" (2 testes) |
| **RUN-01** Toda aprovação virava "Cobranças enviadas" | O trigger enfileira um job por tipo: `resume_after_approval`, para aprovações de tarefa, com `action_type` no payload; `execute_integration_approval`, para aprovações do Integration Engine, que executa pelo Action Gateway. O worker despacha por `action_type` ([approval-dispatch.ts](../../src/agents/orchestration/approval-dispatch.ts)). **Nenhum** tipo tem executor real hoje: a tarefa fica `aguardando_ferramenta`, a execução fica `failed/EXECUTOR_UNAVAILABLE` e a atividade diz "Cobranças aprovadas, mas não enviadas" | **Reproduzido** (aprovação de conta a pagar gerava `resume_after_approval`) | `rls-isolation` "RUN-01 …" (2 testes) e `orchestration` "RUN-01 …" (3 testes) |
| **RUN-02** Recusa ou ajuste deixavam job órfão | Recusa: tarefa cancelada, job encerrado com `APPROVAL_REJECTED`, ação de integração `rejected`. Ajuste: job encerrado com `ADJUSTMENT_REQUESTED` e **novo** `execute_task` com a observação do gestor, gerando nova aprovação (chave por job). Nos dois casos o funcionário volta a `disponivel` se não houver outra aprovação pendente | **Reproduzido** | "RUN-02 …" (2 testes de banco e 1 do worker) |
| **RUN-03** Lease expirado ignorava `max_attempts` | Com tentativas esgotadas o job vira `dead`; senão volta à fila com backoff exponencial e `LEASE_EXPIRED` | **Reproduzido** | "RUN-03 …" |
| **RUN-05** Tarefa sem ferramenta era marcada como "concluída" | Fica `aguardando_ferramenta` com o plano no `output_data` e `executed: false`; nunca "Tarefa concluída" | Por leitura | `orchestration` "RUN-05 …" |
| **TD-23** Teste tautológico | Substituído por [orchestration.test.ts](../../tests/orchestration.test.ts), que testa o `ContinuousWorker` real com banco em memória | — | 7 testes |

### Migration adicionada

[`supabase/migrations/202612160001_phase0_security_runtime_hardening.sql`](../../supabase/migrations/202612160001_phase0_security_runtime_hardening.sql) é aditiva: só faz `drop policy` das policies permissivas demais, cria uma policy só de leitura, um trigger e `create or replace` de três funções. Nenhuma tabela ou coluna é removida. **Não foi aplicada em nenhum banco Supabase** (nem produção, nem staging); foi aplicada apenas no Postgres dos testes.

## 4. Testes adicionados

| Arquivo | Tipo | Testes | O que prova |
|---|---|---|---|
| [tests/phase0-regressions.test.ts](../../tests/phase0-regressions.test.ts) | unitário | 21 | SEC-01, SEC-03 (incluindo pelo Gateway), SEC-04, INT-02, INT-03, RUN-01, parser monetário. **13 deles falham contra o código original** (verificado restaurando temporariamente só `policy-engine.ts` e `normalizers.ts`); os outros 8 cobrem módulos que não foram revertidos nesse experimento |
| [tests/orchestration.test.ts](../../tests/orchestration.test.ts) | unitário (worker real + [fake-supabase](../../tests/fixtures/fake-supabase.ts)) | 7 | Parada antes da aprovação, RUN-01, RUN-02 (nova aprovação após ajuste), RUN-05, job desconhecido |
| [tests/db/rls-isolation.test.ts](../../tests/db/rls-isolation.test.ts) | **banco real** (PGlite, todas as migrations) | 15 | Isolamento entre duas organizações em 8 tabelas (leitura e escrita), usuário sem empresa, anônimo, SEC-02/05/06/07, `resolve_task_approval` (permissões, RUN-01, RUN-02), RUN-03, `claim_next_job` exclusivo do `service_role`, seeds, e **reprodução das falhas no schema anterior** |

O shim do Supabase em [tests/db/pglite-supabase.ts](../../tests/db/pglite-supabase.ts) inclui os papéis `anon`, `authenticated` e `service_role`, o `auth.users`, `auth.uid()` lendo o claim do usuário (como o PostgREST faz) e os grants padrão.

## 5. Resultados dos comandos (execução final, 2026-12-16)

| Comando | Resultado |
|---|---|
| `npm run typecheck` | ✅ 0 erros |
| `npm run lint` | ✅ 0 problemas |
| `npm test` | ✅ 86/86 (antes: 60/60, 2 deles tautológicos) |
| `npm run test:db` | ✅ 15/15 (cerca de 38 s) |
| `npm run build` | ✅ (Next 16.5.2) |
| `npm audit` / `npm audit --omit=dev` | ✅ 0 vulnerabilidades (antes: 1 crítica, 6 altas, 1 moderada) |
| CI no GitHub | ⚠️ **Não executado.** O workflow [ci.yml](../../.github/workflows/ci.yml) existe, mas a branch não foi enviada |

Ambiente local: Node 26.13.1, npm 11.20.0, Windows 11. O CI usa Node 22.

Observação: numa execução intermediária, o teste existente "a API pública registra o cadastro e não devolve dados pessoais" (`waitlist.test.ts`) falhou uma vez. Ele passou em todas as execuções seguintes (mais de 6) e a causa não foi identificada. Pode ser instável.

## 6. Mudanças de comportamento (o que comunicar antes do deploy)

1. **Lista de espera:** é preciso definir `CREWOS_PLATFORM_ADMIN_EMAILS` no ambiente. Sem isso, ninguém acessa `/painel/lista-de-espera`.
2. **Mocks:** `INTEGRATION_MODE` ausente agora significa simulação **desligada**. Para usar mocks em desenvolvimento, defina `INTEGRATION_MODE=mock`. Em produção os mocks nunca rodam, então **ações do Integration Engine em produção falham explicitamente** (`PROVIDER_UNAVAILABLE`) até a Fase 1 registrar os adapters reais (INT-01).
3. **Cobranças aprovadas não aparecem mais como enviadas.** A tarefa fica em "aguardando ferramenta" com o motivo. Antes o sistema mostrava "Cobranças enviadas" sem ter enviado nada.
4. **Tarefas de funcionários sem ferramentas** (Carlos, Sofia, Lucas, Júlia, Marta etc.) ficam em "aguardando ferramenta", não "concluída". **Não existe retomada automática:** quando a ferramenta existir, essas tarefas precisarão de um novo job.
5. **Gestão de membros pelo cliente:** não é mais possível. Não existia interface para isso; a gestão futura deve ser feita por RPC com regras explícitas.
6. **Sincronização do Conta Azul:** títulos com valor ou vencimento inválido deixam de ser importados e aparecem como "precisam de revisão" na atividade da sincronização.

## Problemas pendentes

| Item | Situação | Bloqueio ou motivo |
|---|---|---|
| Supabase local (`supabase init/start`) | ❌ Não configurado | **Docker e Supabase CLI indisponíveis** nesta máquina. Substituí por PGlite, que roda Postgres real com as migrations, mas **não é o Supabase**: não tem PostgREST, GoTrue, Storage nem Realtime, e a versão é Postgres 19 (a do projeto Supabase pode ser outra). Os testes de RLS precisam ser repetidos em Supabase local ou staging |
| Aplicar a migration `202612160001` em staging | ❌ Não feito | Sem acesso a banco; a orientação era não aplicar em produção |
| CI executado | ❌ Não feito | Sem push |
| Dados já gravados com o bug INT-02/03 | ⚠️ Não tratado | Registros importados antes da correção (valor inflado 100× ou vencimento igual ao dia da sincronização) **continuam no banco**. A próxima sincronização corrige os que agora são válidos, mas **não remove nem marca** os que passaram a ir para revisão. É preciso auditar `financial_accounts` com `source = 'conta-azul'` em staging e produção |
| Código morto (TD-20) e formatter | ❌ Não feito | Não estava entre as etapas pedidas; ficou para não ampliar o escopo |
| SEC-09 (rate limit em memória), SEC-10, SEC-11 | ❌ Abertos | Fora do escopo pedido (SEC-01 a 07) |
| RUN-04 (roteamento do worker por regex de cargo) | ❌ Aberto (Fase 1) | **Reconfirmado nos testes:** cargo "Analista Financeir**a**" não casa com `/financeiro/i` e cai no fluxo genérico |
| INT-01, INT-05, PRD-01 (severidade A) | ❌ Abertos por desenho | São o escopo da Fase 1 (runtime único, adapters reais, Google por organização) |
| PRD-02/03 (métricas padrão inventadas, agenda fixa) | ❌ Abertos | Exigem mexer na interface; previstos para a Fase 1 |
| Separar o commit `3907176` | ⚠️ | Ele inclui a remoção do teste tautológico; não reescrevi o histórico para não arriscar |

## Riscos remanescentes

1. **Diferença entre PGlite e Supabase:** as policies e funções foram validadas em Postgres real, mas não na pilha Supabase (PostgREST e grants reais do projeto). A migration pode se comportar diferente se o projeto tiver policies ou grants criados fora do repositório.
2. **Atualização de Next e Tailwind sem teste visual:** o build passa, mas nenhuma página foi aberta no navegador depois da atualização.
3. **Tarefas em "aguardando ferramenta" sem saída automática:** o estado é honesto, mas acumula tarefas paradas até a Fase 1 entregar executores.
4. **O Integration Engine continua sem adapter real (INT-01):** em produção, toda ação aprovada falha explicitamente, o que é correto mas não útil.
5. **Testes do worker usam banco em memória:** ele não reproduz triggers nem RLS. O fluxo completo (trigger, job, worker) só foi coberto por partes: banco no PGlite e worker no fake.

## Critérios de conclusão da Fase 0

Critério de saída do roadmap: *"CI verde; nenhum achado A/C aberto; testes de RLS provando isolamento entre tenants."*

| Critério | Situação |
|---|---|
| CI verde | 🟡 Os mesmos comandos passam localmente; o workflow nunca rodou no GitHub |
| Nenhum achado A/C aberto | 🟡 Os achados A de segurança e de runtime programados para a Fase 0 (SEC-01/02/03/04, INT-02, RUN-01/02) estão fechados. Continuam abertos INT-01, INT-05 e PRD-01, que o roadmap atribui à Fase 1 |
| Testes de RLS provando isolamento | 🟡 Executados e verdes em Postgres real (PGlite); pendente repetir em Supabase local ou staging |

**Situação:** a Fase 0 está **concluída localmente**, com **validação pendente em staging**. Para considerá-la encerrada:

1. Enviar a branch e ver o CI verde.
2. Aplicar a migration em staging e rodar os cenários de RLS contra o Supabase real.
3. Definir `CREWOS_PLATFORM_ADMIN_EMAILS` e revisar `INTEGRATION_MODE` nos ambientes.
4. Auditar os dados do Conta Azul importados antes da correção.

O desenvolvimento foi interrompido antes da Fase 1.
