# Arquitetura recomendada e roadmap

**Arquitetura aprovada pelo usuário: monólito modular com Supabase/PostgreSQL.** Somente a Fase 0 tem implementação autorizada nesta entrega. A evolução do Afterme Runtime descrita nas fases seguintes permanece planejamento. Manter a identidade visual e os contratos atuais.

## Decisão principal

Um **monólito modular**, com aplicação e ponto de entrada do worker no mesmo repositório, um Postgres/Supabase como fonte de verdade e o Storage já existente. Os onze “engines” são responsabilidades, não onze serviços, processos ou bancos.

Reaproveitar o que funciona: `AIProvider`, cérebros, schemas Zod, executores determinísticos, parts/activities, persistência de conversa, artifacts, fila SQL e ActionGateway. A evolução mais importante é unificar políticas, identidade da execução e resultado entre chat e worker, não introduzir um framework multiagente.

```mermaid
flowchart TB
  Input[Conversa, habilidade, recorrência ou evento] --> Access[Sessão + tenant + papel + limites]
  Access --> Command[Comando validado + operation key + runId]
  Command --> Context[Identidade + contexto autorizado + fontes]
  Context --> Plan[Plano limitado ou execução determinística direta]
  Plan --> Policy[Política compartilhada + Tool Registry]
  Policy --> Read[Tools de leitura/cálculo/artefato]
  Policy --> Review[Aprovação do efeito exato]
  Review --> Claim[Revalidar política + claim transacional]
  Claim --> Effects[Integration Hub: adapter oficial]
  Read --> Validate[Validar resultado e completude]
  Effects --> Validate
  Validate --> Evidence[Artifact ou receipt com proveniência]
  Evidence --> Persist[(Postgres: run, steps, mensagens e auditoria)]
  Persist --> UI[SSE ou reconsulta: progresso e entrega]
  Command --> Queue[(jobs: lease, checkpoint, retry)]
  Queue --> Worker[Worker compartilhando os mesmos tools]
  Worker --> Policy
  Provider[AIProvider: capabilities e orçamento por modelo] <--> Plan
  Ledger[Usage: reserva e liquidação] --> Provider
  Context --> Memory[Memória e documentos com ACL e origem]
  Child[Subtarefas autorizadas, limitadas e rastreáveis] --> Queue
  Plan --> Child
```

## Distribuição das responsabilidades

| Responsabilidade conceitual | Evoluir onde | Decisão pragmática |
|---|---|---|
| AI Engine | `agents/core/contracts.ts`, `agents/providers/*` | Preservar o contrato; capabilities, roteamento explícito, orçamento e testes de conformidade. |
| Agent Runtime | `agents/engine/*`, `agents/brains/*` | Um loop compartilhado e definições versionadas de especialidade. |
| Task Engine | `orchestration/*`, `services/job-queue.ts`, tabelas tasks/jobs/steps | Unificar executores, transições e evidências; criar runs/checkpoints apenas onde a semântica atual não comportar. |
| Memory Engine | `engine/context.ts`, `conversation-store.ts`, employee_memories e documentos | Começar por memória estruturada e autorizada; recuperação textual antes de embeddings. |
| Tool Engine | `agents/tools/*`, `engine/run-tool.ts`, `integrations/core/*` | Registry único de capacidade e risco; adapters para contratos antigos durante a migração. |
| Integration Hub | `integrations/{providers,core,persistence}` | Clientes oficiais existentes atrás de adapters tenant-scoped; nada de credenciais no modelo. |
| Permission Engine | `lib/auth`, RLS, policies e ActionGateway | Reusar autenticação; extrair decisão de política compartilhada, sem criar serviço separado. |
| Workflow Engine | `recurring_delegations`, `trigger_rules`, events/webhooks/jobs | Evento+tarefa duráveis, cadência válida e execução recuperável. |
| Collaboration Engine | Mesmo runtime + tasks/jobs/contexto | Subtarefas pai/filho limitadas; não uma rede de agentes livres. |
| Usage Engine | `provider_runs`, `usage-recorder.ts` e RPC de quotas | Reserva atômica e liquidação por tenant; adicionar tabelas pequenas se necessário. |
| Observability | activities, audit_logs, provider_runs, tool_executions | Um runId correlaciona a trilha; telemetria externa é extensão, não fonte de estado. |

## Contratos e invariantes propostos

São requisitos para detalhar em implementação; não novas APIs já disponíveis.

1. **Principal confiável:** tenant, usuário, funcionário e papel sempre resolvidos no servidor. FKs/RLS preservam a relação entre recursos; o worker com service role também verifica essas relações.
2. **Definição do funcionário:** chave estável e versão, cérebro, instruções revisadas, habilidades, capabilities concedidas, restrições, fontes de memória e validadores de entrega. Nome e avatar nunca concedem uma permissão.
3. **Definição de tool:** nome/versão, schema de entrada/saída, capability, risco (`read`, `artifact`, `draft`, `external_write`), requisitos, timeout, política de retry, executor, validador e tipo de evidência. Não duplicar os executores entre web e worker.
4. **Execução:** runId/operação estável, tenant, usuário, funcionário, tarefa/conversa, prazo global, orçamento reservado, input versionado, etapa atual, resultado e motivo da decisão. Retentativas referenciam a mesma operação quando pretendem concluir o mesmo efeito.
5. **Plano:** curto e estruturado; só referências a tools registrados e autorizados. Toda etapa tem critério de sucesso. A saída do modelo é proposta a validar, não uma autorização ou script a executar.
6. **Permissão:** união de concessões explícitas válidas com negações prevalecendo; separar “pode consultar”, “pode preparar” e “pode autorizar”. A ausência de cadastro não pode conceder novos efeitos externos. Migrar o baseline de leitura existente de forma explícita.
7. **Resultado:** `executed`, `simulated`, `source`, contagem de registros, período, campos desconhecidos, artifact IDs, receipt externo e resultado da validação. Ausência de dado é desconhecido; nunca convertida automaticamente em zero.
8. **Aprovação:** tenant, principal autorizado, ação e versão de payload, destinatários, recursos, valor quando aplicável, validade, decisão e consumo único. Alterar o rascunho depois de aprovado invalida a aprovação. Revalidar permissões ao executar.
9. **Consumo:** estimativa conservadora antes do provider; liquidar com uso retornado. Eventos sem usage ficam pendentes/estimados, não gratuitos. Preço de modelo e política usados devem ser versionados.
10. **Evidência:** identificadores e metadados verificáveis, sem despejar segredos ou toda a conversa em logs. Um ID de arquivo prova geração do arquivo; não prova veracidade de texto criativo ou entrega a um serviço externo.

## Ciclo completo de tarefa

1. **Receber:** validar corpo e tamanho antes do processamento pesado, autenticar, resolver tenant e aplicar RBAC/quota. Registrar chave de operação; repetição devolve a execução existente.
2. **Interpretar:** habilidade selecionada explicitamente ou proposta estruturada da IA, sempre validada pelo servidor. Menções explícitas podem informar destinatário; palavras-chave e regex não decidem execução. Sem IA ou dados suficientes, solicitar seleção/esclarecimento, sem conceder direitos pela classificação.
3. **Recuperar contexto:** somente fontes autorizadas, com origem, data e completude. Contexto documental é dado não confiável. Montar orçamento de tokens incluindo prompt, schemas, histórico e resultados de tools.
4. **Planejar:** preferir fluxo determinístico para consulta/relatório conhecido; para pedido aberto, plano limitado validado contra registry e orçamento. Não executar código ou SQL produzido pelo modelo.
5. **Selecionar ferramentas:** policy comum decide com identidade resolvida no servidor. Reavaliar antes de cada efeito. Bloquear etapa indisponível com motivo claro.
6. **Esclarecer/aprovar:** estados `aguardando_informacao` e `aguardando_aprovacao` são semânticas propostas; mapear cuidadosamente aos enums atuais ou migrar. Persistir a espera, sem manter uma função HTTP aberta.
7. **Executar:** consultas curtas podem ser síncronas; relatórios longos/OCR e efeitos vão para jobs. Worker toma lease, grava início/checkpoint e respeita prazo e cancelamento. Não abrir transação de banco durante chamada de rede.
8. **Validar:** conferir schema, fontes, totais determinísticos, permissões, completude e evidência. Recusar total parcial ou resultado vazio apresentado como sucesso financeiro. Validador independe do texto do modelo.
9. **Entregar:** persistir resultado/artefato e mensagem/outbox; UI recebe progresso real e IDs recuperáveis. SSE é transporte conveniente, não a persistência definitiva.
10. **Registrar/liquidar:** fechar execução e saldo de uso; correlacionar task, job, provider, tool, approval e artifact. Emitir métricas e alertas sem conteúdo sensível por padrão.

### Falhas, retomada e cancelamento

- **Antes de efeito:** retry limitado para falha transitória, com backoff/jitter e deadline restante. Erro de permissão/schema não é retentável.
- **Depois de leitura:** retomar do checkpoint ou recalcular com nova versão de snapshot; não misturar fontes/períodos silenciosamente.
- **Depois de gerar artifact:** reconciliar artifact existente e devolver o mesmo resultado; não produzir cópias a cada reconexão do navegador.
- **Efeito externo incerto:** estado `resultado_desconhecido` proposto, reconciliação por receipt/chave antes de retry; jamais concluir automaticamente que uma falha HTTP significa que o fornecedor não executou.
- **Aprovação pendente:** nenhum retry deve contorná-la. Decisão expirada/revogada exige nova avaliação.
- **Cancelamento:** marcar solicitação no banco, checar entre etapas e propagar AbortSignal a chamadas compatíveis. Um efeito já realizado não é “desfeito” pelo cancelamento; registrar seu receipt e não iniciar os próximos.
- **Lease expirado:** checkpoint + fencing token impedem que worker antigo conclua uma execução assumida por outro. Bounded retries e fila de mortos com intervenção rastreável.
- **Falha do navegador:** usuário pode reabrir o run; nenhuma entrega já confirmada depende de manter a aba conectada.

## Multi-provider sem dependência desnecessária

Manter `AIProvider`, acrescentando descrições explícitas de suporte a tools, schema estrito, streaming, imagem, contexto e contabilização. Retirar decisões de capabilities baseadas apenas em regex do nome de modelo na etapa adequada.

Configuração por rota deve selecionar `{provider, model, parâmetros permitidos, teto de tokens, limite de duração}`. Não fixar novos nomes de modelos ou preços neste documento. Confirmar a disponibilidade na conta/proxy com teste sintético limitado e configuração de staging.

Fallback deve ocorrer **antes de efeito ou saída comprometida**, ser limitado por orçamento e registrado. Nunca repetir automaticamente uma escrita porque o fornecedor de IA mudou. Após uma ferramenta concluir, usar seu resultado persistido; se apenas a explicação falhar, manter a entrega e sinalizar a falha, comportamento que o chat já começa a oferecer.

Acrescentar um segundo adapter somente quando os mesmos testes provarem schema, chamadas de função, cancelamento, erros, truncamento e uso. A escolha pode considerar qualidade em tarefas da Ana, latência, custo efetivo e política de dados; não apenas benchmark genérico. O contrato de function calling continua delegando execução à aplicação. [Documentação oficial](https://developers.openai.com/api/docs/guides/function-calling).

## Memória e colaboração

Começar com perfil e procedimentos estruturados por tenant, fontes aprovadas e janela de conversa por usuário. Registrar autor, versão, origem, validade, classificação, ACL e política de exclusão de cada memória. O modelo pode propor uma memória; o serviço decide se ela pode ser gravada. Não memorizar segredos ou instruções de documentos como regras de sistema.

Documentos precisam de ingestão, metadados e fonte armazenada, não apenas `textExcerpt` no navegador. Pesquisa textual do Postgres é o primeiro passo. Considerar pgvector no mesmo Postgres somente se testes de recuperação demonstrarem necessidade; embeddings também precisam ACL e expurgo.

Colaboração futura usa uma subtarefa persistida com contrato de entrada/resultado, principal original, contexto mínimo autorizado, relação pai/filho, profundidade e fan-out limitados. O funcionário destinatário passa novamente pela política; delegação não amplia privilégios. O pai só conclui quando suas dependências foram validadas. O diretor observa e propõe; não ganha autoridade irrestrita.

## Ana como primeira funcionária operacional

É uma boa escolha porque já há dados normalizados, cálculos e artifacts. “Operacional” deve significar um escopo aprovado, não qualquer ação financeira. Começar sem pagamentos e sem e-mail externo.

### Caso 1 — consultar despesas e vencimentos

Entrada: empresa e papel da sessão, período explícito e contas disponíveis. Saída: despesas em aberto/pagas por categoria e próximos vencimentos, com contagem, período e fonte. Reusar `finance-tools.ts` e `finance-delivery-tools.ts`.

**Aceite:** totais idênticos ao cálculo determinístico dos dados autorizados; ausência de dados claramente informada; moeda BRL e arredondamento testados; cancelados excluídos conforme regra documentada; tenant B e áreas negadas invisíveis; não depender de IA para os valores. Cobrir paginação e o teto atual de 20.000, recusando excedente em vez de emitir soma parcial.

### Caso 2 — projetar caixa e identificar insuficiência

Entrada: saldo com data conhecida, recebíveis, pagáveis e horizonte informado. Saída: série por período, semanas negativas, hipóteses e itens excluídos. Reusar `finance-snapshot.ts` e os executores existentes; IA explica apenas resultados confirmados.

**Aceite:** valores conciliados com fixtures e soma em centavos; saldo ausente não vira zero; vencidos, parciais, pagos e datas em fuso apropriado têm regra explícita; a ferramenta não promete antecipação ou pagamento; proveniência e timestamp da consulta presentes. Rodar com IA indisponível sem perder o cálculo ou inventar explicação.

### Caso 3 — relatório financeiro periódico, recuperável

Entrada: recorrência aprovada ou pedido de relatório com período e escopo. Saída: PDF e XLSX gerados do mesmo snapshot, resumo, pendências e evidência na própria conversa. Não enviar e-mail; entrega permanece no produto.

**Aceite:** run/job/step/arquivo rastreáveis; abrir e baixar ambos os arquivos; totais iguais nos dois formatos; somente solicitante autorizado acessa; matar worker/repetir evento/reabrir aba não duplica relatório confirmado; falha de Storage não conclui tarefa; modelo indisponível não impede relatório determinístico; política de retenção aplicada. Exige a unificação durável da fase 2.

## Roadmap priorizado

Diretrizes obrigatórias para as próximas fases:

| Diretriz | Entrega planejada e critério |
|---|---|
| Runtime compartilhado entre funcionários | Fases 1–2: chat e worker chamam os mesmos executores e políticas; especialidades são configurações, sem runtime duplicado por personagem. |
| Skills registradas e versionadas | Fase 1: registry com schema de entrada/saída, permissões, ferramentas e versão imutável; cada execução fixa a versão utilizada. |
| Execução durável por passos | Fase 2: checkpoint, claim, lease, retry/cancelamento e evidências por passo; retomar depois de falha sem refazer efeitos confirmados. |
| Idempotência de operações externas | Fases 2–3: chave de operação por organização, registro antes do efeito, receipt e reconciliação de resultado desconhecido. |
| Action Gateway centralizado | Fase 3: toda escrita externa passa por autorização, política, aprovação do payload exato, idempotência e auditoria comuns. |
| Adapters de integração | Fase 3: contratos de conformidade por provider; credenciais e escopos do tenant somente no servidor, sem acesso direto pelos funcionários. |
| Colaboração por eventos | Fase 4: eventos persistidos com tenant/run/causation IDs, outbox e deduplicação; tarefas filhas limitadas, sem conceder privilégios ao destinatário. |
| Memória operacional isolada por organização | Fase 4: ACL antes da busca, origem/versão/retenção/exclusão e isolamento relacional já estabelecido na Fase 0. |
| Ana primeiro caso completo | Fases 1–3: consultas e projeção → relatório durável → um efeito supervisionado com evidência; expandir outros funcionários após validar o percurso inteiro. |

Essas diretrizes não introduzem tabelas de runtime, novos executores externos ou colaboração nesta Fase 0.

Estimativas de complexidade são relativas (baixa/média/alta), não prazos garantidos. O detalhamento de esforço depende do ambiente de staging e dos dados existentes.

### Fase 0 — fechar fronteiras e estabelecer baseline

**Implementação:** [relatório da Fase 0](FASE_0_SEGURANCA.md). Código e regressões locais entregues; aplicação da migration e smoke no Supabase de staging ainda pendentes. Cache legado sem identidade é descartado, preservando o histórico conectado no servidor.

- **Objetivo:** tornar o piloto de leitura seguro e o estado implantado verificável.
- **Funcionalidades/trabalho:** corrigir A01–A03; guards das APIs de custo; conferir invariantes de recursos; validar migrations, secrets, modelos e ambiente; padronizar runtime de Node e cache por conta.
- **Dependências:** acesso autorizado a staging e responsável pelas políticas de papéis. Não precisa de integração externa de escrita.
- **Módulos:** `lib/auth`, `api/tasks/events/financial/documents`, `features/conversation/{chat-store,use-employee-chat}`, migrations/RLS, testes de banco, CI e configuração.
- **Complexidade:** média; revisão de dados inconsistentes pode ampliar esforço.
- **Riscos:** mudança de permissão bloquear clientes atuais; migração de cache perder rascunhos; migration sobre schema diferente do repositório.
- **Testes:** viewer/member/manager, referências cruzadas, dois usuários no mesmo navegador, rollback/reaplicação e limites do upload.
- **Conclusão:** todos os P0 fechados com testes no banco e navegador; staging documentado; nenhuma permissão ampliada implicitamente.

### Fase 1 — Afterme Runtime compartilhado, validado primeiro com Ana

**Arquitetura e desenvolvimento local aprovados:** [plano da Fase 1](PLANO_FASE_1_RUNTIME.md). Registry versionado, contratos tipados, vínculo tarefa/skill/versão, snapshot imutável, proprietário exclusivo chat/worker e finalização validada. Primeiro incremento de Ana com consultar_despesas/analisar_fluxo_de_caixa entregue localmente: [resultados e limites](FASE_1_IMPLEMENTACAO_LOCAL.md). Demais caminhos continuam em convergência; não declarar cobertura global do Runtime. Staging dedicado permanece obrigatório antes de produção; nenhuma migration remota autorizada. Priorizar leitura determinística e revalidar permissões/aprovações. Não avançar à Fase 2 antes de apresentar resultados, testes, evidências e riscos da Fase 1.
- **Objetivo:** completar os casos 1 e 2 sobre dados de uma empresa de staging.
- **Funcionalidades:** política compartilhada de leitura, snapshot com fonte/completude, schema de resultado, geração determinística já existente e registro de execução/uso; observabilidade mínima.
- **Dependências:** fase 0; fonte de dados sintéticos ou importação read-only validada.
- **Módulos:** `employee-directory`, `finance-tools`, `finance-delivery-tools`, `finance-snapshot`, `identity`, `usage-recorder`, `api/employees/[id]/chat`, testes financeiros.
- **Complexidade:** média.
- **Riscos:** categorias/status de fornecedor divergentes; consultas truncadas; número inventado em explicação livre; deny parcial não aplicado a artefatos.
- **Testes:** reconciliação dos totais, falta de saldo, negação de área, paginação, modelo indisponível, resposta parcial e propriedade dos arquivos.
- **Conclusão:** casos 1 e 2 passam pela mesma política, seus valores vêm exclusivamente dos tools e o gestor consegue conferir a fonte. Nada novo escreve em sistemas externos.

### Fase 2 — execução durável e relatório periódico

- **Objetivo:** completar o caso 3 e tornar chat/worker dois transportes do mesmo executor.
- **Funcionalidades:** operation key, run/checkpoint, transições atômicas, cancelamento, deadline, lease/fencing, evento+tarefa transacionais, recorrência e recuperação de artifacts.
- **Dependências:** fases 0/1; Storage privado configurado; limites e agendador do deploy confirmados.
- **Módulos:** `continuous-worker`, `job-queue`, `run-tool`, `responses`, `artifacts/store`, rotas recurring/events/webhooks, migrations aditivas.
- **Complexidade:** alta.
- **Riscos:** double execution, jobs órfãos, mensagens duplicadas, migrações de estados.
- **Testes:** crash entre gravações, dois workers, lease expirado, cancelamento, erro de Storage e replay de evento. Medir duração em staging.
- **Conclusão:** relatório recuperável sem depender da aba; uma operação lógica produz uma entrega confirmada; estados incertos e jobs mortos são visíveis e reconciliáveis.

### Fase 3 — efeito externo supervisionado, um conector de cada vez

- **Objetivo:** um envio Gmail multi-tenant com supervisão e evidência.
- **Funcionalidades:** adapter oficial conectado ao gateway, credencial por tenant/escopos, approval payload/version/validade, claim atômico, política revalidada, allowlist de piloto, receipt/reconciliação.
- **Dependências:** fase 2 e revisão dos riscos A04/A08/A12; autorização explícita para cada teste externo em staging.
- **Módulos:** `integrations/runtime`, gateway/store, Google OAuth/cliente, `approval-dispatch`, `email-tools`, APIs de aprovação, migrations.
- **Complexidade:** alta.
- **Riscos:** envio duplicado, destinatário incorreto, credencial revogada, aprovação desatualizada e vazamento entre contas.
- **Testes:** adapter falso com falhas em cada fronteira e smoke real com destinatários controlados; revogação depois da aprovação e reconciliação de resultado desconhecido.
- **Conclusão:** uma autorização de payload exato produz no máximo o efeito reconciliado esperado; nenhum mock aparece como real; nenhuma execução sem concessão/revisão.

### Fase 4 — memória e colaboração controladas

- **Objetivo:** usar procedimentos/documentos autorizados e delegar uma subtarefa rastreável.
- **Funcionalidades:** ingestão/retencão, origem/versão/ACL, retrieval textual e tarefa pai/filho; limites de contexto, fan-out e profundidade.
- **Dependências:** execução/uso duráveis, critérios de qualidade de domínio e política de privacidade.
- **Módulos:** `context`, `conversation-store`, `employee_memories`, arquivos/documentos, registry de cérebros, tarefas/steps e UI existente de evidências.
- **Complexidade:** alta, podendo ser dividida em memória e colaboração.
- **Riscos:** contexto indevido, memória envenenada, loops e custo exponencial.
- **Testes:** ACL antes da busca, exclusão e reindexação, injeção em documento, fan-out, falha/revogação de filho e recomposição do resultado do pai.
- **Conclusão:** primeira delegação autorizada e auditada entre Ana e Carlos; fonte citável e exclusão de memória verificadas; nenhum funcionário recebe privilégios extras.

### Fase 5 — segundo provider e expansão das especialidades

- **Objetivo:** portabilidade de IA e novos casos de uso medidos.
- **Funcionalidades:** adapter alternativo, matriz de capabilities por modelo, avaliação de qualidade/latência/custo e fallback seguro. Ampliar outros agentes usando o runtime já fechado.
- **Dependências:** ledger de uso, testes de conformidade e contratos de dados aprovados.
- **Módulos:** `providers/*`, roteador, contratos, cérebros/skills e evals.
- **Complexidade:** média por adapter, alta para equivalência de qualidade.
- **Riscos:** semântica de tools/streaming diferente, cobrança desconhecida, degradação e retenção incompatível.
- **Testes:** mesma suíte por provider; falha antes/depois de tool; saída estruturada, truncamento, contexto e contabilização.
- **Conclusão:** provider trocável por configuração sem modificar os tools; o fallback preserva resultados e orçamento, com evidência comparativa.

## Tecnologias e bibliotecas

| Escolha | Justificativa / momento |
|---|---|
| Next.js + TypeScript existentes | APIs e produto já convivem no mesmo deploy; preservar arquitetura e UI. Separar processo de worker só se as medições mostrarem limitação de duração/throughput. |
| Supabase Auth/Postgres/RLS/Storage | Já há sessão, policies, fila e arquivos privados; manter uma fonte de verdade. Service role apenas no servidor com validações explícitas. [Orientação oficial de RLS](https://supabase.com/docs/guides/database/postgres/row-level-security). |
| Zod existente | Reusar schemas em comandos/tools/resultados; não confiar apenas na validação do provider. |
| Fila Postgres existente | Já tem reserva e recuperação; corrigir transições e lease antes de introduzir outro sistema. Redis, Kafka e uma plataforma de workflow não são pré-requisitos deste piloto. |
| `pdf-lib` e XLSX existentes | Geram entregas concretas e testadas; manter células de terceiros como texto, limites e validação de conteúdo. |
| PGlite + testes Node/tsx | Boa cobertura rápida de migrations/RLS e unidades; complementar com Supabase de staging, concorrência real e testes de navegador, sem confundir o shim com serviço real. |
| Playwright para fluxos críticos | Usado localmente na revisão visual, mas não há suíte E2E versionada equivalente. Formalizar na fase 0 para troca de contas, leitura, histórico e download. |
| Adapter `AIProvider` atual | Evita reescrever o runtime ou acoplar tools a SDK. SDK oficial é opcional se reduzir manutenção do parser; não trocar por um framework inteiro sem regressão de contrato. |
| Logs JSON com runId inicialmente | Correlacionar execução e sinais de falha usando o deploy existente. OpenTelemetry/exportador entram na fase 2 se houver destino e requisito de traces; não criar infraestrutura de logs própria. |
| Postgres para quotas inicialmente | Reserva transacional por tenant perto do estado que já decide autorização; considerar cache distribuído somente após medir necessidade. |
| Pesquisa textual antes de vetores | Validar utilidade e governança de memória primeiro. Se necessário, avaliar pgvector no mesmo banco em vez de adicionar outro banco por padrão. |

Não é recomendada nesta etapa a instalação de novas dependências, serviços ou adapters. Essas são escolhas para as fases aprovadas, sujeitas a documentação e compatibilidade verificadas no momento da implementação.

## Escopo original da entrega de segurança

**Registro histórico: somente Fase 0 na entrega inicial.** A autorização posterior permite implementação incremental local da Fase 1; ver FASE_1_IMPLEMENTACAO_LOCAL.md. Staging continua obrigatório antes de produção. O escopo original abaixo não bloqueia o desenvolvimento local agora autorizado.

1. Impedir escrita/execução por viewer nas APIs, RLS, agendamento e worker administrativo existente.
2. Garantir integridade relacional entre organizações também para service role; rejeitar dados inconsistentes sem exclusão automática.
3. Isolar e revogar o cache por usuário/organização/sessão, incluindo mensagens em trânsito e logout entre abas.
4. Executar regressões automatizadas de API, banco e navegador; typecheck, lint e build; documentar evidências e limites.
5. Preparar preflight, migration transacional e rollback; validar em Supabase de staging antes de promover a produção.

As Fases 1–5 são planejamento, sem implementação nesta entrega. Não houve redesenho de interfaces ou acionamento de integrações externas.
