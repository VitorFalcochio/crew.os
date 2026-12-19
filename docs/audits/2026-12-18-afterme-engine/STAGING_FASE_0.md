# Validação da Fase 0 em staging

Estado: **organizada, ainda não executada remotamente**. A aprovação técnica local não encerra a validação remota da Fase 0. Produção não está autorizada para migrations. Atualização expressa do usuário: não existe staging dedicado e a Fase 1 está autorizada para desenvolvimento/testes locais; esta validação permanece obrigatória **antes de produção**, sem bloquear a implementação local. Nenhuma migration ao Supabase remoto está autorizada neste momento.

## Destino e pré-condições

Não há destino de staging identificado nos arquivos consultados. `.env.local` contém somente configuração de acesso local; não foram exibidos valores. O repositório tem `vercel.json` com crons, mas não uma associação verificável a projeto Supabase de staging.

Preencher antes de qualquer conexão administrativa:

| Informação | Situação |
|---|---|
| URL da aplicação de staging | Pendente do usuário |
| Projeto/ref Supabase exclusivo de staging | Pendente do usuário |
| Identificação distinta de produção | Pendente de conferência |
| Credenciais de acesso via canal seguro/ambiente | Pendente; não colocar em documentos, chat ou Git |
| PostgreSQL 15+, migrations instaladas e desvios de schema | Conferir no destino |
| Backup restaurável e responsável pela restauração | Registrar antes da alteração |
| Revisão/commit exato da aplicação e SQL | Fixar após consolidar as alterações locais |

Usar somente tenants e usuários sintéticos. Não copiar conversas, credenciais de integrações ou dados financeiros de produção. Desabilitar crons, workers automáticos e conectores de escrita durante a preparação; liberar somente o worker controlado do cenário. O agendamento do `vercel.json` precisa ser conferido explicitamente no deploy de staging. Nenhum teste enviará e-mails, fará pagamentos ou escreverá em ERP.

## Procedimento em ordem

1. Registrar destino, versão do banco, revisão do código e inventário das migrations aplicadas. Confirmar que host/projeto são os de staging; não usar um vínculo implícito da CLI nem executar `db push` abrangente.
2. Criar backup e verificar a possibilidade de restauração em ambiente descartável. Comparar schema instalado com as migrations do repositório. Se houver divergências ou migrations anteriores ausentes, interromper e apresentar plano específico, sem aplicar o diretório inteiro automaticamente.
3. Executar como administrador o SQL **somente de leitura** `supabase/preflight/202612190001_phase0_tenant_boundaries.sql`. Guardar saída sanitizada e horário. Ele verifica versão e vínculos inconsistentes; não constitui auditoria completa de drift. Se falhar, executar rollback da transação de leitura antes de continuar a investigação.
4. Havendo inconsistência, levantar IDs/propriedade em registro restrito e propor reconciliação. Não excluir, transferir tenant ou alterar mensagens automaticamente. Repetir preflight após reconciliação aprovada.
5. Com preflight aprovado e backup confirmado, aplicar **somente** `202612190001_phase0_tenant_boundaries.sql`, em janela controlada e transação, com limites operacionais de espera por lock definidos para o ambiente. Registrar duração e resultado. Verificar constraints validadas, triggers, RLS e grants das funções. A criação de índices/validação de FKs pode bloquear escrita.
6. Publicar a mesma revisão da aplicação no staging; conferir que URLs/chaves públicas e credenciais administrativas pertencem ao mesmo projeto de staging. Nunca injetar service role em variáveis públicas. Manter conectores externos desabilitados.
7. Criar fixtures A/B com Supabase Auth real e executar a matriz abaixo via aplicação, APIs/PostgREST e conexão administrativa. Asserções administrativas que provocam erros devem usar transações separadas ou savepoints e rollback.
8. Registrar evidências, falhas e decisão de aceite. Remover somente fixtures identificadas pelo manifesto do teste; não executar limpeza geral por tenant calculado. Revalidar ausência de efeitos externos.

## Matriz de aceite

| Caso | Cenário real em staging | Resultado exigido |
|---|---|---|
| S01 | Owner/member A cria tarefa de skill/fluxo já existente para funcionário A | Comportamento autorizado preservado; atividade/job coerentes |
| S02 | Viewer A tenta POST tasks, events, integration actions e OCR | 403; nenhum task/job/tool/provider run/efeito novo |
| S03 | Viewer A tenta INSERT diretamente via PostgREST/JWT | Tarefa, evento e memória de escrita recusados; leitura própria preservada |
| S04 | Usuário exclusivo de A seleciona organização B | Sem acesso a B; cookie/payload não concede associação |
| S05 | A referencia funcionário/tarefa/pai de B; repetir invertendo A/B | Recusa por RLS/constraint; nenhuma linha inválida persistida |
| S06 | Repetir vínculos cruzados com service role | FK/trigger recusa apesar do bypass de RLS |
| S07 | Filhos herdados: task_steps, briefing_items, employee_tools e remetentes de messages | Referência ou transferência cruzada recusada; remetente não forjado |
| S08 | Criador perde papel ou associação antes de worker/recorrência | Sem execução; job recusado e scheduler não cria novas tarefas |
| S09 | Conta A abre conversa; logout; conta B no mesmo navegador, mesmo tenant e funcionário | Histórico A ausente de DOM/cache/B; acesso remoto privado continua negado |
| S10 | Usuário pertence a A e B; muda organização via sessão real | Conversas e respostas em trânsito de A não entram em B |
| S11 | Outra aba faz logout/troca de conta; SSE pendente é liberado depois | Dados privados ocultados, cache revogado, resposta antiga descartada |
| S12 | Servidor retorna histórico vazio/erro; botão Voltar após logout | Não recupera conversa privada do cache nem permite operação da sessão antiga |
| S13 | Arquivo de conversa A consultado por outro autor/tenant | Acesso negado; autor autorizado mantém download |
| S14 | Exclusão autorizada com referências SET NULL/cascade | Sem apagar organization_id ou quebrar operação legítima |
| S15 | Clonar staging descartável, executar rollback e reaplicar | Dados preservados; proteção restaurada e preflight aprovado |

Para S10, usar o mecanismo de seleção de organização já suportado. Se não houver seletor na UI, usar sessão/cookie de teste controlado, validado pelo servidor; não adicionar interface como parte da validação.

Os testes locais existentes continuam obrigatórios: 239 de aplicação, 32 de banco e E2E local são o baseline da entrega anterior. `tests/browser/phase0-session.test.mjs` **não serve como teste Supabase remoto**: exige modo local e deve permanecer assim. Os cenários Auth/PostgREST precisam de fixtures e execução específicas de staging; não apresentar a simulação local como validação remota.

## Reversão e decisão

Falha no preflight: nenhuma alteração. Falha durante migration: rollback da transação e conferência do catálogo. Falha após deploy: suspender escrita/workers, preservar logs e priorizar correção. Usar `supabase/rollback/202612190001_phase0_tenant_boundaries.down.sql` somente se necessário: ele reabre as vulnerabilidades anteriores, portanto não reativar escrita até restaurar as proteções. Ensaiar reversão em clone descartável, sem enfraquecer o staging usado nos demais testes.

Relatório final deve conter: ambiente/ref sem segredo, revisão/SQL hash, horário, versão/schema, backup, preflight, migration, catálogo, S01–S15 com esperado/observado e evidência sanitizada, limpeza das fixtures, desvios e decisão. Falhas de isolamento, autorização, cache ou preservação de dados impedem encerramento. Produção exige autorização separada, mesmo após staging aprovado.

## Registro atual

- Implementação local aprovada tecnicamente pelo usuário.
- Destino e acesso de staging aguardando identificação.
- Preflight remoto: não executado.
- Migration remota: não aplicada.
- Matriz remota: não executada.
- Encerramento da Fase 0: pendente.
- Arquitetura e desenvolvimento local da Fase 1 aprovados, incluindo propriedade exclusiva, snapshot imutável e rastreabilidade. Primeiro incremento local de Ana implementado; ver FASE_1_IMPLEMENTACAO_LOCAL.md. Este gate é obrigatório antes de produção, não antes de desenvolvimento local. Fase 2 depende da apresentação dos resultados e riscos da Fase 1.
