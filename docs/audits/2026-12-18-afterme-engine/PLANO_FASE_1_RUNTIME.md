# Fase 1 — Afterme Runtime: arquitetura aprovada

**Status atualizado: arquitetura e implementação incremental local aprovadas pelo usuário, mesmo sem staging dedicado.** Staging deixa de bloquear desenvolvimento local e permanece obrigatório antes de produção. Não aplicar migrations ao Supabase remoto. Ver [primeiro incremento implementado](FASE_1_IMPLEMENTACAO_LOCAL.md). Arquitetura: monólito modular, Supabase/PostgreSQL existente. Nenhum serviço novo, framework multiagente, substituição de fila ou redesenho visual. Não avançar à Fase 2 antes de apresentar resultados, evidências, testes e riscos da Fase 1.

## Requisitos adicionais aprovados

1. Propriedade exclusiva da execução por tarefa, compartilhada entre chat e worker e garantida pelo PostgreSQL.
2. Skill, versão e entrada validadas tornam-se imutáveis após o início, na tarefa e no registro da execução.
3. Priorizar skills determinísticas e integrações de leitura; nenhuma nova ação externa irreversível antes de idempotência e recuperação adequadas.
4. Registrar duração, falhas, ferramentas utilizadas e IDs de correlação, sem conteúdo sensível em logs.
5. Preservar e revalidar permissões e aprovações existentes, inclusive nas retomadas e operações administrativas.

Primeiro aceite operacional ponta a ponta: Ana, `consultar_despesas` e `analisar_fluxo_de_caixa`, tanto pelo chat quanto pelo worker.

## Diagnóstico que orienta o recorte

| Base existente | Reutilização e correção planejada |
|---|---|
| `agents/engine/{employee-engine,skill-run,run-tool}.ts` | Preservar modelo/tool streaming e execução real; compartilhar despacho, autorização e validação de resultado com worker. `ToolRun.ok` e término de SSE não bastam para concluir uma tarefa. |
| `features/skills/registry.ts` | Já centraliza sugestões e ferramentas, mas não tem versão/schema de saída e usa `match?: RegExp`. Evoluir a mesma fonte conceitual, separando manifesto público de executor exclusivo do servidor. |
| `features/conversation/{understanding,use-employee-chat}.ts` | Remover fallback que decide execução por palavras, assunto e `matchSkill`; usar seleção explícita ou proposta estruturada da IA. |
| `api/chat/interpret` | Já produz intenção/destinatários; ampliar contrato para skill/version/input, esclarecimento ou indisponibilidade. Equipe e permissões vêm do servidor, sem confiar no catálogo enviado pelo navegador. |
| `orchestration/continuous-worker.ts` | Remover despacho por `/financeiro/i` em cargo e planos fallback genéricos como definição de trabalho. Executar a skill fixada na tarefa. Preservar guards da Fase 0 e estacionamento de tarefas sem executor. |
| `orchestration/orchestrator.ts` | Também escreve conclusão; inventariar consumidores e convergir para a mesma política de conclusão, evitando uma segunda porta de sucesso. |
| `agents/tools/*`, `engine/employee-directory`, `AIProvider` | Reutilizar cálculos, geração de arquivos, diretório, provider, permissões e schemas; adaptar contratos sem duplicar regras de domínio. |
| `integrations/{core,providers,persistence}`, ActionGateway | Reutilizar gateway, políticas e adapters. Skill nunca executa HTTP externo direto nem acessa credenciais no modelo. |
| tasks/jobs/tool_executions/provider_runs/activities/artifacts | Reutilizar persistência, fila e evidências. Acrescentar somente vínculo versionado e registro mínimo de execução necessário ao aceite. |

## Fluxo único

```mermaid
flowchart LR
  C[Chat ou formulário] --> P[Proposta estruturada ou seleção explícita]
  P --> V[Validar identidade, skill, versão, entrada e permissão]
  V --> T[Tarefa vinculada à skill]
  T --> R[Runtime compartilhado]
  T --> J[Fila e worker existentes]
  J --> R
  R --> E[Executor existente autorizado]
  E --> G[ActionGateway se houver integração]
  E --> O[Validar saída e evidência]
  G --> O
  O --> F[Finalização persistida]
  F --> U[Chat, tarefa e atividades consistentes]
```

Conversas informativas podem continuar sem criar tarefa. Qualquer trabalho operacional aceito, inclusive execução imediata no chat, cria ou referencia tarefa e passa pelo mesmo runtime. Resposta textual, plano, aprovação pendente e fim de stream são resultados de interação, não prova de execução operacional.

## Contratos propostos

Os nomes abaixo são decisões de desenho, não APIs já disponíveis.

| Contrato | Campos e regra |
|---|---|
| `SkillDefinition<I,O>` | `id`, versão exata, especialidades habilitadas, schemas Zod de entrada/saída, capabilities exigidas, requisitos, categoria de efeito, executor registrado e validador de evidência. |
| `ActionProposal` | União discriminada: `conversation`, `clarification`, `executeSkill` ou `unavailable`. Proposta executável informa skill/version/input e destinatário; não contém role, organização confiável, SQL, código ou URL executável. |
| `ExecutionContext` | Principal autenticado, organizationId, employeeId, taskId, executionId, origem chat/worker, correlação, deadline/AbortSignal e interfaces autorizadas de acesso a dados/tools/gateway. Credenciais não são serializadas no contexto público. |
| `ExecutionResult<O>` | União: `succeeded` com saída validada/evidências; `waiting_approval` com referência existente; `blocked` com requisito ausente; `failed` com erro tipado. Somente o primeiro pode candidatar a tarefa à conclusão. |
| `ExecutionError` | Código estável, mensagem segura, classificação e indicação de transitoriedade; exemplos: entrada inválida, saída inválida, permissão negada, versão inexistente, executor ausente, dependência indisponível, execução falhou, persistência falhou. Não introduzir retry automático de efeitos externos nesta fase. |
| `ExecutionEvidence` | Identidade da execução e referências a tool_executions/artifacts/ações existentes, categoria real/simulada, versão e validação. Estrutura varia por skill; não aceitar simplesmente `executed: true` enviado pelo cliente/modelo. |

`SkillDefinition` executável fica no servidor; a UI recebe projeção sem funções/segredos. Versões publicadas são imutáveis, resolução de versão acontece antes do enqueue, e worker nunca substitui versão fixada por “latest”. Catálogo recusa duplicidade id+versão. Alteração de schema ou comportamento relevante publica nova versão; execuções existentes continuam vinculadas à anterior.

Sem IA disponível, seleção explícita de habilidade/formulário continua funcionando onde houver executor determinístico. Texto livre exige esclarecimento/seleção quando não puder ser interpretado; não haverá fallback de execução por regex. Regex de validação de formato e sintaxe de menção pode permanecer, mas não escolher skill, capacidade, efeito, permissão ou sucesso. Menção explícita apenas informa destinatário, revalidado pelo servidor.

## Persistência mínima e conclusão

Proposta: acrescentar à tarefa `skill_id`, `skill_version` e `skill_input` validado. Criar **uma tabela mínima de execuções**, se o inventário confirmar que `tool_executions` não comporta a semântica de uma skill com várias ferramentas: execução por tentativa com tenant, task, skill/version, ator, origem, estado, horários, saída validada e referências de evidência. `provider_runs` continua medindo IA; não vira registro de execução de skill.

Na implementação, fechar uma única modelagem antes de escrever SQL: preferir `skill_executions` para não confundir execução operacional com chamada de ferramenta. Vínculos task/execution/employee usam chaves compostas de tenant e RLS seguindo a Fase 0. O catálogo de definições começa versionado no código; não criar editor ou marketplace de skills no banco.

Regras de conclusão:

1. Resolver task/tenant/principal, validar associação atual e permissões antes do executor, inclusive em service role.
2. Registrar execução iniciada com a mesma skill/version da tarefa. Não confiar em retorno do modelo ou metadado do navegador como recibo.
3. Executar implementação registrada e validar schema de saída **e critério de domínio**. Saída vazia só é válida quando o contrato admitir e explicitar ausência de dados; nunca inventar saldo zero.
4. Validar existência/propriedade dos arquivos ou evidências exigidas. Relatório sem arquivo persistido não conclui; rascunho de e-mail pode concluir a skill “preparar rascunho”, mas nunca a skill “enviar e-mail”. Aprovação pendente permanece em espera.
5. Persistir resultado validado e concluir tarefa por uma operação transacional central, condicionada à execução correta e ao estado esperado. Trigger/RPC impede conclusão sem registro elegível por vias legadas; restringir acesso à finalização e validar todos os argumentos no servidor/banco.
6. Modelo, UI e executor não atualizam livremente `tasks.status` para concluída. Migrar todas as portas de conclusão, incluindo modo local e retornos de integração; servidor é autoridade no modo conectado.
7. Falha de persistência não pode gerar “concluída” na UI. Tarefa cancelada ou execução concorrente que perdeu a transição não pode ser finalizada por resposta atrasada. O estado esperado deve ser conferido atomicamente; isso não promete idempotência externa completa.

O banco consegue exigir vínculo/estado/evidência registrada; a prova de chamada do executor continua dependendo do servidor confiável. Um administrador que desabilita triggers não está contido por essa política. Testes devem verificar a cadeia real de chamadas e persistência, não apenas fabricar uma linha `succeeded`.

Legado: não inferir skill por título, cargo ou regex, nem preencher versões fictícias. Tarefas concluídas históricas permanecem históricas, sem inventar evidência retroativa. Pendentes sem skill ficam bloqueadas/aguardando seleção explícita ou proposta validada; preservar payload e aprovações existentes. Não reexecutar automaticamente tarefas antigas. A migration e os guards devem distinguir histórico de novas transições de conclusão.

## Implementação em entregas revisáveis

### Exclusividade, imutabilidade e rastreabilidade obrigatórias

**Aquisição:** chat e worker chamam a mesma operação transacional de aquisição no banco, antes de qualquer ferramenta. Bloquear a linha da tarefa por curto período, conferir tenant/permissões/estado e criar um único proprietário ativo, com executionId e token de propriedade gerado pelo servidor. Constraint/índice único impede mais de uma execução ativa por tarefa. O lease de `jobs` existente não basta, pois chat não adquire esse job. Não usar mutex em memória nem manter transação aberta durante cálculo ou rede.

**Contenção:** quem não adquirir a propriedade não chama ferramenta, não conclui tarefa e não cria uma segunda tentativa ativa; recebe referência autorizada à execução já em andamento ou conflito explícito. Identificadores são sempre consultados dentro do tenant. A exclusividade vale para a mesma tarefa; não promete deduplicar duas tarefas distintas criadas por pedidos semelhantes.

**Finalização:** conferir atomicamente executionId/token proprietário, task/tenant, estado esperado, cancelamento, autorização atual e resultado validado. Só o proprietário pode persistir sucesso/falha terminal e liberar a tarefa. Escritas de progresso/ferramentas também referenciam a execução proprietária. Mensagem atrasada de proprietário revogado não altera a tarefa nem finaliza outra execução.

**Abandono:** timeout de rede ou expiração do lease do job não transfere automaticamente a propriedade da tarefa. Nesta fase, uma execução abandonada fica bloqueada para revisão; não repetir efeitos sob incerteza. Só liberar/reabrir tentativa por procedimento controlado após confirmar encerramento do executor anterior. Token impede gravações de proprietário antigo, mas não interrompe por si só uma chamada externa já iniciada. Recuperação automática por checkpoints e replay permanece na Fase 2.

**Snapshot imutável:** no início, persistir skill_id, skill_version e entrada validada normalizada; proteger campos contra alteração via API, SQL e service role com triggers/regras do banco. Retentativas da mesma tarefa usam esse snapshot. Mudança de parâmetros exige nova solicitação/tarefa vinculada à original; não editar execução em andamento, nem substituir versão por latest. Proteger também o vínculo da execução à tarefa/funcionário e a autoria contextual contra reatribuição durante a execução. Não revalidar uma v1 usando schema de v2.

**Auditoria:** executionId, correlationId, tenant, taskId, employeeId, origem, ator, versão, início/fim/duração, desfecho, erro tipado e tool_executions com nome/versão/horários/resultado seguro. Correlacionar jobId, provider run, approval e artifact quando existirem. Persistir trilha operacional no banco; logs de aplicação são complemento. Não registrar tokens, credenciais, documento completo ou conversa integral. Falha ao registrar execução inicial impede ferramenta; falha ao persistir resultado impede conclusão. Não afirmar sucesso com base somente em toast ou SSE.

**Permissões e aprovações:** revalidar no aceite, aquisição, retomada, antes de chamar cada ferramenta autorizada e na finalização. Quando aplicável, verificar aprovação válida, tenant, payload correspondente e concessões atuais pelo gateway existente. Revogação impede novas chamadas; um resultado de leitura já obtido não deve ser entregue a principal sem acesso. Não converter aprovação antiga em autorização para payload/versão alterados. Preservar ações externas já existentes sem ampliar privilégios ou introduzir novos envios; a vertical inicial é determinística e de leitura.

| Etapa | Trabalho | Critério de saída |
|---|---|---|
| 0 — preparação local | Manter baseline da Fase 0, inventário de conclusão/efeitos/decisões textuais; registrar staging antes de produção | Desenvolvimento local autorizado; testes de Fase 0 preservados; staging pendente sem deploy remoto |
| 1 — contratos/registry | Evoluir registry com versões/schemas e projeção pública; publicar adapters para tools existentes; definir bindings explícitos dos funcionários | Registry rejeita duplicatas; skills sem executor não se anunciam executáveis; nenhum caminho depende de nome de cargo |
| 2 — execução/conclusão | Runtime comum, registro mínimo, migration e finalização transacional com guards | Executor+saída+evidência são necessários para concluir; inexistência/erro/espera não conclui |
| 3 — Ana vertical | Integrar primeiro `consultar_despesas` e `analisar_fluxo_de_caixa` aos dois caminhos | Chat e worker usam a mesma definição/executor/validador e persistem skill/version; resultados determinísticos iguais |
| 4 — entrada estruturada | Ampliar interpretação via AIProvider, validar propostas e substituir matchSkill/roteamento textual | IA só propõe; input/tenant/skill não autorizados são recusados; formulário explícito funciona sem IA |
| 5 — convergência | Migrar demais skills realmente implementadas, orquestrador, retomadas e gateway para os contratos; ajustar modo local preservando aparência | Matriz por funcionário/skill; nenhum caminho alternativo conclui sem execução validada; indisponíveis seguem visíveis com motivo |
| 6 — aceite | Regressões completas, staging incremental, typecheck/lint/build e documentação | Evidências apresentadas antes de promover ou ampliar escopo |

Etapas 1–5 podem exigir pequenas migrations coordenadas. Estimar esforço após inventário das skills e legado; não prometer duração com base apenas no número de funcionários. Toda skill ativa precisa ser classificada: implementada determinística, implementada com IA e validação, depende de integração/aprovação, ou planejada. Texto gerado pode ser uma entrega válida para skill de redação, sem implicar publicação/envio.

## Testes de aceitação planejados

| Teste | Evidência obrigatória |
|---|---|
| Executor real | Spy no adapter envolve ferramenta verdadeira com fixtures; tarefa não conclui antes de resolver executor; saída válida e evidência persistida permitem conclusão |
| Não implementado | Skill planejada, versão desconhecida ou executor ausente: zero ferramentas/efeitos e tarefa não concluída |
| Contrato inválido | Entrada inválida impede chamada; saída inválida ou promessa rejeitada marca falha, sem conclusão |
| Persistência/evidência | Falha no registro/arquivo/validação de receipt impede conclusão; cliente não consegue injetar `executed` ou status |
| Semântica de entrega | Rascunho/aprovação/simulação não prova envio real; texto “concluído” do modelo não altera status |
| Consistência | Mesmo input/contexto autorizado no chat e worker usa mesma skill/version e produz o mesmo resultado de domínio |
| Versão fixada | Publicar v2 depois de enqueue de v1 não altera execução; ausência de v1 bloqueia explicitamente |
| Isolamento | Tenant A/B, viewer, revogação e FKs compostas continuam recusando acesso, inclusive com worker administrativo |
| Concorrência | Cancelamento/segunda finalização e resposta tardia não produzem conclusão indevida; transição condicional testada no banco |
| Chat contra worker | Duas conexões concorrentes tentam a mesma tarefa; apenas uma adquire propriedade e chama executor; repetir chat/chat e worker/worker |
| Propriedade expirada/revogada | Resposta do proprietário antigo não grava progresso nem finaliza nova tentativa; lease do job não causa execução simultânea; abandono bloqueia repetição automática |
| Snapshot imutável | Depois do início, tentativas de alterar skill/version/input ou vínculo da execução por API, SQL e service role são recusadas; retentativa mantém entrada e versão |
| Rastreabilidade | Sucesso, bloqueio e falha têm correlação e trilha consistente de ferramentas/duração; não expõem conteúdo privado; persistência falha não gera conclusão |
| Revalidação | Revogar permissão entre enqueue/claim/tool/finalização impede próxima ação/entrega; aprovação inválida ou de outro payload não é reutilizada |
| Legado | Tarefa antiga sem skill não executa via regex nem recebe versão inventada; histórico preservado |
| Interpretação | Parafrasear texto não muda executor de comando explícito; proposta adulterada ou prompt injection não concede autorização; indisponibilidade de IA pede seleção |
| Regressão | Rodar suites atuais, novas unidades/runtime, integração SQL, E2E e staging; typecheck, lint e build |

Criar testes junto à implementação local aprovada. O primeiro incremento tem evidências em FASE_1_IMPLEMENTACAO_LOCAL.md; os casos da convergência dos demais fluxos permanecem nas entregas seguintes. Concorrência deve ser validada também com conexões PostgreSQL independentes em staging, além de unidades/PGlite; mocks sequenciais não comprovam exclusividade em múltiplas conexões.

## Preparação para próximas fases sem implementá-las

Contexto e resultado terão executionId/correlationId, referências de approval/artifact e classificação de efeitos. Manter jobs/task_steps/gateway existentes com adaptadores internos simples. Não implementar agora checkpoints/replay durável, novo scheduler, outbox/event bus, delegação entre agentes, ledger distribuído, novas políticas de aprovação, claim externo ou garantia exactly-once. Aprovações e mecanismos de idempotência já existentes continuam obrigatórios e preservados.

A skill que aciona integração usará exclusivamente o ActionGateway existente. Onde faltar adapter real, permanece bloqueada; não criar mock que se apresente como execução real. Ana valida o percurso completo primeiro; a infraestrutura é comum a todos os funcionários desde o início.
