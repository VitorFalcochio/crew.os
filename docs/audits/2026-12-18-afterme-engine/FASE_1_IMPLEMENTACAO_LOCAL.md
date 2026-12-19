# Fase 1 — primeiro incremento local do Runtime

Implementação autorizada localmente pelo usuário, dispensando staging como condição para desenvolvimento. **Staging permanece obrigatório antes de produção. Nenhuma migration foi aplicada ao Supabase remoto.** Branch: `afterme/phase1-runtime`.

## Entrega deste incremento

- Registry executável versionado em `src/agents/runtime/registry.ts`, com schemas de entrada/saída e validação de consistência financeira para `consultar_despesas@1.0.0` e `analisar_fluxo_de_caixa@1.0.0`.
- Runtime comum em `execute.ts`, reutilizando as ferramentas determinísticas de `finance-delivery-tools.ts`, sem duplicar cálculos. Seleção explícita e chamadas estruturadas de ferramentas pelo modelo passam pelo mesmo adapter no chat. Worker resolve o vínculo persistido, sem trocar por latest.
- Migration local `202612200001_skill_runtime.sql`: vínculo da tarefa, tabela `skill_executions`, proprietário exclusivo por tarefa, aquisição/finalização transacionais e congelamento de skill/version/input/funcionário/autor após início. Tabela não recebe escrita direta de authenticated/service role; somente as funções administrativas restritas gravam execução.
- Chat e worker disputam a mesma aquisição. Segundo solicitante não chama ferramenta. A finalização exige token proprietário, estado esperado, resultado validado e permissão atual. Expiração do job não transfere propriedade; execução abandonada exige revisão, sem recuperação automática nesta fase.
- API de criação de tarefas aceita vínculo explícito `{ skill: { id, version, input } }`; `POST /api/tasks/[id]/execute` permite a origem chat disputar a mesma tarefa do worker, sempre pelo autor e tenant corretos. Sem vínculo, a rota recusa execução.
- Rastreamento persistido por executionId/correlationId, origem, ator, horários/duração, ferramentas, versão, saída e erro seguro; atividade correlacionada na tarefa. Credenciais e conversa integral não são gravadas nos logs.
- Revalidação de associação e permissões de dados antes de claim/ferramenta/finalização; funções SQL conferem novamente associação, capability e aprovações pendentes. O novo caminho não envia e-mails, não paga nem escreve em sistemas externos.
- Retirado reconhecimento textual de skill do hook de chat. Falha da IA não cria tarefas por regex; mantém conversa e seleção explícita. Classificação de equipe carrega identidades do servidor. O worker não despacha mais pelo texto do cargo; compatibilidade antiga de cobranças exige configuração explícita `legacyWorkflow`, sem cadastrá-la automaticamente em funcionários existentes.

O modo conectado usa PostgreSQL como autoridade. `LocalExecutionStore` serve ao modo de desenvolvimento sem Supabase e aos testes unitários; não promete exclusividade entre processos nem persistência após reinício. Tarefas locais da interface não são convertidas silenciosamente em tarefas conectadas. A garantia entre chat e worker conectados depende de ambos usarem as funções SQL.

## Evidências automatizadas

`tests/skill-runtime.test.ts` executa ferramentas financeiras reais com dados sintéticos e prova: mesma saída para chat/worker; um executor na disputa; ausência/erro/saída inválida/espera por aprovação não concluem; versão/entrada inválidas não adquirem propriedade; revogação e falha ao persistir sucesso não concluem.

`tests/db/skill-runtime.test.ts` aplica todas as migrations no PostgreSQL/PGlite e cobre proprietário único, token incorreto, snapshot imutável, escrita direta recusada, finalização repetida recusada, tenant B, viewer, revogação e aprovação pendente. O cenário integrado executa as duas ferramentas reais por chat e worker, grava via funções SQL e confere estado final, duração, origem e correlação. Ele testa quatro execuções completas; não substitui duas conexões independentes em PostgreSQL remoto.

O E2E em `tests/browser/phase0-session.test.mjs` agora também seleciona as duas skills na interface real, com fixture financeira e resposta real da API, verificando tabela de despesas e gráfico de projeção. Mantém os cenários de logout, duas contas/organizações, abas e SSE atrasado da Fase 0. Não usa modelo ou integração externa real.

O shim de testes passou a aplicar privilégios padrão **antes** das migrations, por `ALTER DEFAULT PRIVILEGES`, preservando seus REVOKEs explícitos. Regressões da Fase 0 rodam contra o schema mais recente; somente ensaios de rollback de release anterior fixam a versão anterior às dependências.

Resultados executados neste incremento:

| Verificação | Resultado |
|---|---|
| `npm test` | **248 aprovados** (158 servidor/domínio/runtime e 90 UI/cache), zero falhas |
| `npm run test:db` | **35 aprovados**, incluindo regressões da Fase 0 no schema novo e três cenários SQL do Runtime |
| SQL focado após ampliar casos de revogação/aprovação | **3 aprovados**, zero falhas |
| `npm run test:e2e` | **1 cenário completo aprovado**, com as duas skills pela UI/API real e segurança de sessão |
| `npm run typecheck` | Aprovado, zero erros |
| `npm run lint` | Zero erros; permanece somente aviso anterior do reset local com `window.location.assign` |
| `npm run build` | Aprovado, incluindo TypeScript e geração das páginas |

Evidências locais: `.tmp/phase1-{tests,db,runtime-db,browser,typecheck,lint,build}.log`; capturas do chat em `.tmp/phase0-browser/`. As quatro execuções SQL integradas utilizam ferramentas reais com fixtures, sem chamadas externas. E2E foi executado contra o build de produção **local**, não um deploy remoto.

## Operação local e migração

Incremento posterior: [processamento de documentos e Markdown seguro](../../architecture/DOCUMENT_PROCESSING.md). Acrescenta `processar_documento@1.0.0` para PDF/imagens de boletos, OCR compartilhado, conferência e aprovação explícita de lançamento interno. A migration `202612210001_document_processing.sql` estende o Runtime sem alterar a Fase 0; permanece exclusivamente local até staging autorizado. O importador anterior também deixa de lançar contas ou marcar pagamentos automaticamente.

Atualização para testes de IA: [Provedor por API nas Configurações](../../architecture/LOCAL_API_PROVIDER.md), somente no desenvolvimento local autenticado, sem Supabase. Suporta o adapter OpenAI existente e, por solicitação posterior do usuário, NVIDIA/Nemotron via adapter Chat Completions com testes de conformidade. Não amplia permissões de execução nem inicia a Fase 2. Chaves ficam criptografadas no servidor e não são persistidas no navegador; credencial de um provedor não é reutilizada no outro.

Executar `npm test`, `npm run test:db`, `npm run typecheck`, `npm run lint`, `npm run build` e `npm run test:e2e` com servidor local. E2E exige Chromium instalado (`npx playwright install chromium`). Migrations são aplicadas automaticamente apenas nos bancos efêmeros dos testes; nenhum comando remoto foi executado.

Para ambiente de desenvolvimento conectado a banco **exclusivamente local**, aplicar migrations na ordem normal, validar configuração explícita `brainKey: ana-financeiro` e criar contas sintéticas. Não preencher versões de tarefas antigas por título/cargo. Retorno de aplicação deve preservar tabela e registros de auditoria; não remover dados de execução para simular rollback. Ensaiar backup/restauração e reversão coordenada de schema em staging antes de publicar. A migration da Fase 0 não pode ser revertida isoladamente sob as FKs dependentes do Runtime.

## Limites e próximas entregas da Fase 1

Atualização posterior: [Afterme Coordinator no Geral](../../architecture/AFTERME_COORDINATOR.md) implementa interpretação, organização e encaminhamento sem fan-out. Planejamento não cria tarefas nem simula colaboração; encaminhamento/menção individual continua pelo Runtime existente. Nenhuma infraestrutura de eventos da Fase 2 foi antecipada.

Este é o primeiro incremento operacional, **não o encerramento da Fase 1**. As duas skills da Ana têm execução versionada compartilhada. Os demais funcionários, relatórios e fluxos de envio existentes mantêm os executores e proteções anteriores; ainda precisam da convergência versionada por skill antes de declarar cobertura global. Os guards de conclusão novos são deliberadamente limitados a tarefas vinculadas a skills, preservando o legado durante a migração. Não afirmar que todo caminho legado de conclusão já passou pelo Runtime.

Funções puras históricas de classificação por texto ainda existem por compatibilidade/testes, mas o hook não as usa para selecionar uma ferramenta nem como fallback de criação de tarefa. O classificador de intenção existente ainda distingue pergunta/delegação; o modelo executa ferramentas através de chamadas estruturadas validadas. O contrato unificado de proposta de ação de todos os funcionários permanece na entrega de convergência.

Próximas entregas: ampliar registry/contratos de erros e evidências para demais skills reais; convergir orquestrador e retomadas de aprovação/gateway; fechar todas as portas legadas de conclusão; fixar vínculos nas entradas de eventos/recorrências; testar PostgreSQL com conexões concorrentes independentes. Não implementar passos duráveis, replay, outbox ou efeitos externos irreversíveis novos nesta fase.

Riscos: processo encerrado deixa execução bloqueada para revisão; PGlite não valida PostgREST/Auth real nem concorrência de conexões remotas; o estado local sem Supabase é efêmero; service role segue uma credencial confiável de servidor; dados de entrada/saída seguem a política de acesso e retenção do banco, não devem ser logados integralmente. Aprovações e idempotência existentes continuam ativas; não há promessa de exactly-once de efeitos externos.

Gate obrigatório antes de produção: staging dedicado, preflight/migrations e matriz da Fase 0, cenários do Runtime com Auth/PostgREST reais, revisão de grants/RLS, exclusividade entre conexões, backup/restauração e relatório de riscos. **Fase 2 não iniciada.**
