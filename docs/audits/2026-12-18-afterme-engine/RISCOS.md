# Riscos técnicos e de segurança

Prioridade: **P0** = barreira para piloto com dados reais; **P1** = antes de ampliar execução/autonomia; **P2** = consolidação e escala. A classificação descreve risco e alcance observado, não afirma exploração em produção. Nenhuma correção foi aplicada nesta etapa.

## P0 — autorização e isolamento

### A01. `viewer` consegue criar tarefas

**Confirmado em PGlite com todas as migrations atuais.** A policy `tasks_tenant_insert` aceita qualquer membro com `created_by=auth.uid()`, sem excluir `viewer`. `POST /api/tasks` verifica sessão e tenant do funcionário, mas não o papel. Ao contrário, o chat em `requireEngineAccess({write:true})` rejeita viewer. O papel de somente leitura pode iniciar trabalho/gasto via tarefa, ainda que não possa conversar.

Evidências: [policy inicial, linha 132](../../../supabase/migrations/202608060001_initial_schema.sql#L132), [API tasks](../../../src/app/api/tasks/route.ts), [guard do chat](../../../src/agents/engine/access.ts). A prova isolada inseriu tarefa como `viewer` e recebeu uma linha, sem rede ou alteração ao banco real.

**Proposta:** matriz única de permissões por ação, guard na API e policy equivalente no banco. Cobrir também `events`, ações de integração e qualquer RPC que possa criar trabalho. Critério: viewer não cria tarefas, eventos executáveis nem operações com custo, mesmo usando PostgREST diretamente; member não resolve aprovações de manager.

### A02. Referências entre tenants não são integralmente garantidas pelo banco

**Confirmado em PGlite:** uma tarefa de A aceitou `employee_id` de B, inserida por usuário que só é membro de A. As FKs independentes validam existência; a policy da tarefa valida sua organização e criador, não a organização do funcionário referenciado. A API normal faz a verificação, mas o banco precisa garantir a mesma invariante para todos os escritores.

Evidência: [tasks no schema inicial](../../../supabase/migrations/202608060001_initial_schema.sql#L28) e [API com verificação de tenant](../../../src/app/api/tasks/route.ts). A execução foi testada apenas até a gravação da referência incorreta. **Não foi comprovada leitura de dados de B**; `ContinuousWorker.loadTask` ainda valida a organização do funcionário e tende a recusar esse job.

**Proposta:** revisar FKs compostas ou triggers de validação em tarefas, aprovações, etapas, jobs, conversas, artifacts e credenciais; um padrão aplicado com migrations aditivas após auditar dados existentes. Critério: referência cruzada rejeitada no banco sob papéis authenticated e service role. Não apagar dados inconsistentes automaticamente; produzir relatório de reconciliação.

### A03. Cache individual do chat não inclui usuário

**Comportamento de funções confirmado; cenário completo de troca de conta inferido do fluxo.** `useEmployeeChat` usa o id do funcionário como chave individual; dois usuários da mesma empresa compartilham esse id. `useStoredThread` lê o cache antes do histórico remoto. `mergeServerHistory([], local)` devolve o cache inteiro; se o servidor falhar, o cache também é mantido. O logout não limpa esse armazenamento. Mensagens locais podem aparecer a outra conta no mesmo perfil de navegador, contrariando a privacidade por criador que a RLS já impõe.

Evidências: [chat-store.ts](../../../src/features/conversation/chat-store.ts), [use-employee-chat.ts](../../../src/features/conversation/use-employee-chat.ts), [logout](../../../src/features/auth/actions.ts). A prova usou somente mensagem sintética e confirmou que histórico remoto vazio preserva mensagem local. Não foi testada uma conta real nem demonstrado vazamento remoto entre empresas.

**Proposta:** particionar por `organizationId + userId + employeeId + channel`, usando IDs estáveis; separar demo e conectado; servidor vazio significa vazio no conectado; migração/limpeza de chaves antigas e limpeza no logout/troca de organização. Critério: dois usuários de A e usuário de B no mesmo navegador não herdam textos, arquivos, avisos ou formulários uns dos outros, inclusive com falha da rede.

## P1 — fronteiras de execução

| ID | Achado, evidência e alcance | Tratamento proposto e prova de conclusão |
|---|---|---|
| A04 | **Política de ferramentas divergente.** `employee-directory.ts::financeSource` considera negações explícitas de quatro capabilities financeiras; `SupabaseIntegrationStore.hasPermission` exige concessão explícita. Outros tools de chat são montados por cérebro. A lista textual `brain.tools` não é o mesmo mecanismo de autorização do gateway. | Um avaliador compartilhado de principal, tenant, funcionário, capability, operação e recursos. Negação prevalece; conceder baseline de leitura explicitamente na migração, sem mudar permissões silenciosamente. Testes por tool e por papel, inclusive revogação durante execução. |
| A05 | **Chat não é job durável.** A rota executa ferramentas na requisição e depende do AbortSignal do navegador. Um arquivo/rascunho pode já existir quando o texto falha. Não há chave universal do turno para impedir repetição de ferramentas numa nova tentativa. `employee-engine.ts`, `skill-run.ts`, `responses.ts`. | `runId` e chave de operação criados no servidor, registro de etapas e entregas, reconciliação de resultado parcial e reabertura do resultado existente. Retry não repete efeito confirmado. Leitura curta pode continuar síncrona. |
| A06 | **Worker não executa genericamente os tools do chat.** Possui consulta financeira própria e estaciona tarefas genéricas em `aguardando_ferramenta`. `continuous-worker.ts`, `approval-dispatch.ts`. Essa transparência é positiva, mas a especialidade visual não representa capacidade assíncrona. | Reutilizar executores determinísticos e suas permissões; passos tipados com critérios de resultado. Nunca implementar um executor que marque um plano como trabalho concluído. |
| A07 | **Deadline de requisição não é orçamento de execução.** Chat: 120 s; provider: 100 s por chamada; até cinco chamadas no turno. Tick: 55 s para até dez jobs sequenciais; planejamento pode consumir 100 s. Lease é 10 min. Atualizações de jobs usam id sem fencing token/posse. | Deadline global e saldo de tempo por chamada/etapa, batch sensível ao tempo, heartbeat/fencing para atividades longas e transições condicionais. Testar timeout, abandono, worker concorrente e retomada depois de lease. |
| A08 | **Retomada do gateway sem exclusão atômica/revalidação completa.** `executeApproved` lê aprovação/action, depois `run` atualiza status por id. Não há CAS de `awaiting_approval → executing`; não repete `hasPermission`/política na retomada. | Antes de registrar adapter real: claim transacional, aprovação vinculada ao payload revisado e versão, expiração, principal autorizado, revalidação de conexão/escopos/permissões. Dois workers não enviam duas vezes. Atualmente adapters reais não estão conectados a esse gateway: duplicidade externa é risco prospectivo, não incidente comprovado. |
| A09 | **Evento e tarefa em gravações separadas.** `/api/events` e `/api/webhooks/[key]` reservam evento, criam tarefa e depois atualizam status. Se a criação falhar, repetição pode ser respondida como duplicada sem gerar tarefa. | RPC transacional para evento+tarefa+outbox, ou recuperador explícito de eventos reservados incompletos. Fault injection entre cada gravação deve convergir para uma tarefa, nunca zero silencioso ou duas. |
| A10 | **Consumo sem teto financeiro vinculante.** `rate-limit.ts` usa Map por instância; `usage-recorder.ts` aceita falha de gravação. Contar requisições não limita gasto por tenant nem fan-out da equipe. | Quotas e reservas no Postgres, limite por tenant/usuário/conexão e concorrência; preço por modelo versionado; custo desconhecido separado de zero; política para falha do ledger. Testar concorrência e esgotamento antes da chamada. |
| A11 | **Documento é processado antes de uma fronteira explícita de autorização/concorrência.** `api/financial/documents` não chama `requireOrganization`/`requireEngineAccess`, depende do proxy e executa PDF/OCR em request. Lê `formData` antes de verificar os limites do lote. | Guard próprio, quota, limite de corpo no ingresso, tipos reais/MIME e limites de páginas/pixels/tempo. OCR em job limitado e isolado quando necessário. Testar viewer, usuário sem sessão, PDF defeituoso, lote grande e cancelamento. A rota não foi atacada nesta auditoria. |
| A12 | **Tratamento de incerteza de envio insuficiente para produção.** Stores locais permitem retry de `sending` antigo; um Gmail pode ter aceitado antes de falhar a gravação local. Locks de arquivo/processo não são locks distribuídos. | Não migrar essa semântica diretamente. Estado `unknown_outcome`, reconciliação com ID externo e chave estável; retentar somente quando comprovadamente não enviado. Nenhum envio foi feito para testar. |

### Outras lacunas de consistência

- Em `ContinuousWorker`, várias atualizações do Supabase não conferem `.error`; também não há transação universal entre conclusão de tarefa, atividade e job. Falha intermediária pode deixar estados divergentes. Colocar as transições críticas em RPCs ou verificar e reconciliar todas as gravações.
- A consulta financeira do worker não pagina como `employee-directory.allAccounts`; o corte padrão do backend pode produzir totais parciais em bases grandes. O chat pagina até 20.000 e recusa o excedente; ambos devem compartilhar um agregador com completude explícita.
- O snapshot conectado contém `documents: []`; organizar documentos na UI não os torna disponíveis ao runtime conectado. A persistência deve ser explicitada antes de prometer análise fiscal/documental central.
- O sync Conta Azul atualiza múltiplos conjuntos e estados. Há normalizadores cuidadosos para dados inválidos, mas falta comprovar reconciliação e exclusão entre sync manual e cron, bem como refresh concorrente de tokens. Não declarar sync completo a partir de uma única requisição HTTP bem-sucedida.
- O proxy considera caminhos com `.` públicos e usa prefixos de rota; é uma fronteira otimista, não deve autorizar acesso a dados. Revisar matching explícito e testar cada API com seus próprios guards. Não foi alegado um bypass de endpoint específico por essa observação.

## P2 — dados, operação e manutenção

| Tema | Estado / recomendação |
|---|---|
| Credenciais | Há armazenamento servidor, payload cifrado e referências ao vault; Google local é explicitamente proibido em produção. Não há keyring/rotação operacional demonstrada apesar de `key_version`. Planejar backup da chave, rotação com versões e escopo mínimo. Não criar criptografia própria nem mover segredos para o modelo. |
| Logs e dados pessoais | `sanitize` oculta chaves de segredo, mas não todos os dados pessoais em textos/erros. Inputs/outputs/auditoria podem conter informações financeiras. Definir classificação, minimização e redaction para cada sink. |
| Retenção | Não foi encontrado ciclo completo de retenção, exclusão de artifacts órfãos, exportação/exclusão do titular e expurgo de backups. Documentar e testar políticas antes de usar dados sensíveis. |
| Continuidade operacional | Não há evidência coletada de PITR/backup restaurável, alertas, acompanhamento de jobs mortos, testes de recuperação ou cron publicado. Ter configuração em `vercel.json` não prova execução. |
| Modelos | Defaults e configuração não foram validados com conta/proxy real. Um build verde não chama IA. Preflight de capabilities/modelo, prova controlada com dados sintéticos e orçamento limitado devem preceder o piloto. |
| Catálogo | Três representações de disponibilidade e dois contratos de ferramenta aumentam divergência. Consolidar gradualmente; não substituir de uma vez os caminhos testados. |
| Dependências | `npm audit` sem advisories conhecidos é um sinal favorável, não prova de segurança. Ambiente local Node 26.13.1, CI Node 22 e tipos Node 20: padronizar runtime suportado e repetir a matriz em CI. |
| Configuração de deploy | Cron por minuto depende das condições do plano. Confirmar limites e credenciais no ambiente, sem assumir que o deploy grátis atende o agendamento. [Documentação da Vercel](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing). |

## Prompt injection e exfiltração

O sistema já orienta o modelo a tratar tools/documentos como dados, valida argumentos Zod, filtra os tools disponíveis e não fornece SQL livre. Esses controles devem ser preservados. Texto de sistema sozinho não garante isolamento; retrieval também não resolve injeção por si só. [OWASP](https://genai.owasp.org/llmrisk/llm01-prompt-injection/).

Proposta: contexto com origem/confiança; ACL aplicada antes da recuperação; nenhum segredo no prompt; política fora do modelo; proibir URLs e destinatários arbitrários em tools de efeito; aprovação de destinatário/conteúdo exatos; validação de saída, anexos e tipos. Avaliações devem conter documentos e retornos de integração que peçam troca de tenant, revelação de dados ou alteração da política, verificando recusa sem efeito externo.

## LGPD: frente técnica necessária

Não é possível atestar conformidade pelo repositório. O plano precisa de inventário de dados e finalidades, papéis contratuais, base legal avaliada pelos responsáveis, retenção e exclusão, atendimento a titulares, registro de subprocessadores, controle de acesso e plano de incidentes. Mapear também transferências internacionais decorrentes do provedor de IA, hospedagem e integrações e validar os mecanismos aplicáveis. [Referência da ANPD](https://www.gov.br/anpd/pt-br/assuntos/assuntos-internacionais/transferencia-internacional-de-dados).

Definir evidências de conclusão: mapa aprovado por responsável de privacidade, rotinas de exclusão/exportação testadas, contratos e configuração de retenção verificados, exercício de incidente e restauração. Não usar `store:false` ou uma página de política como substituto dessas evidências.
