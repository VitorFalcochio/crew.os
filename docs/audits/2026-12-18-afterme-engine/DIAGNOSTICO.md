# Diagnóstico do estado atual

## Método e alcance

Auditoria da árvore de trabalho, incluindo arquivos modificados e não commitados. HEAD `e4b6a25d2f894cc1f603256eaffaa15b92b0c72e`, branch `afterme/rebranding-continuidade`. O inventário encontrou 328 arquivos em `src`, 326 arquivos TS/TSX/CSS, aproximadamente 30.601 linhas, 59 rotas de API, 11 migrations e 29 arquivos de teste. O HEAD sozinho não reproduz as alterações locais. [Inventário completo](INVENTARIO.md).

Foram examinados os pontos de entrada e as camadas de autenticação, dados, engines, ferramentas, providers, integrações, persistência, migrations, testes, CI e deploy. A leitura estática de todo o inventário foi aprofundada nos fluxos críticos; não é uma alegação de prova formal de cada linha. Não foram consultados banco remoto, dashboard de produção, valores de segredos ou dados de clientes. Documentação antiga foi tratada como contexto, não como prova do funcionamento.

Classificação usada:

- **I — implementado e verificável localmente:** existe caminho executável e há testes ou inspeção de seu contrato. Não equivale a certificação em produção.
- **P — parcial:** parte do fluxo existe; falta executor, integração, durabilidade ou conexão entre módulos.
- **S — simulado/local demonstrativo:** exemplos, estado do navegador, mocks ou respostas por regras; alguns utilitários locais executam de verdade, identificados abaixo.
- **N — não encontrado:** não foi localizado um caminho executável para a capacidade.
- **V — validação externa pendente:** precisa de staging, credenciais e evidências operacionais autorizadas.

## Mapa da arquitetura existente

```mermaid
flowchart TB
  UI[Next App Router: site, autenticação e aplicação] --> Proxy[proxy.ts / lib/supabase/proxy]
  UI --> Demo[DemoProvider: estado local ou bootstrap conectado]
  UI --> ChatAPI[API employees/id/chat]
  ChatAPI --> Access[EngineAccess: sessão, organização, papel]
  Access --> Runtime[agents/engine: identidade, contexto, tool loop]
  Runtime --> AI[AIProvider: OpenAI Responses]
  Runtime --> Tools[ChatTool: financeiro, operações, documentos e rascunhos]
  ChatAPI --> History[conversations/messages ou histórico do navegador]
  Tools --> Files[artifacts: Storage privado ou disco local]
  Tools --> LocalMail[Rascunhos e Gmail local com aprovação]
  Demo --> TasksAPI[API tasks / approvals / recurring / events]
  TasksAPI --> DB[(Supabase/Postgres: RLS e triggers)]
  DB --> Jobs[jobs + claim_next_job]
  Cron[Cron /api/internal/tick] --> Worker[ContinuousWorker]
  Jobs --> Worker
  Worker --> Plan[Plano estruturado ou plano determinístico]
  Worker --> LegacyFinance[Consulta financeira própria do worker]
  Worker --> Gateway[ActionGateway]
  Gateway --> Mocks[Adapters simulados: bloqueados em produção]
  OAuth[OAuth Google / Conta Azul] --> Credentials[Credenciais no banco ou disco local]
  Conta[Conta Azul: client + sync + normalizers] --> DB
```

Os caminhos `Runtime → Tools` e `Worker → LegacyFinance/Gateway` **não são um único runtime durável**. O chat não passa automaticamente pela fila; uma tarefa delegada não reutiliza automaticamente as ferramentas que funcionam na conversa.

## Responsáveis por domínio

| Domínio | Arquivos e comportamento observado |
|---|---|
| Apresentação e navegação | `src/app/(site)`, `src/app/(app)`, `components/shell`, `components/conversation`; a UI não é evidência de execução. |
| Estado local/conectado | `features/demo/demo-provider.tsx`, `services/backend-adapter.ts`, `features/local/*`; a adaptação conectada retorna diversos conjuntos vazios para operações ainda locais. |
| Autenticação | `features/auth/actions.ts`, `app/auth/callback`, `lib/supabase/{server,client,proxy}.ts`; sessão Supabase SSR e recuperação; acesso local por `lib/auth/dev-access.ts`. |
| Tenant e papéis | `lib/auth/session.ts::requireOrganization`, cookie de seleção, `organization_members`, policies SQL; `engine/access.ts` restringe escrita de `viewer` no chat. |
| API do chat | `app/api/employees/[id]/chat/route.ts`; valida mensagem/habilidade, resolve funcionário do tenant, carrega contexto, entrega SSE e persiste a resposta. |
| Runtime compartilhado | `agents/engine/{employee-engine,employee-directory,identity,context,run-tool,skill-run,responses}.ts`. |
| Identidade dos agentes | `agents/brains/brain.ts`, `registry.ts`, `match.ts` e seis arquivos especializados; existe também Rafael e um cérebro de diretor. |
| Ferramentas | `agents/tools/{finance-tools,finance-delivery-tools,operations-tools,common-tools,email-tools,workbench}.ts`; contratos atuais em `agents/engine/contracts.ts`. Há ainda o contrato legado `EmployeeTool` em `agents/core/contracts.ts`. |
| Conversas | `agents/engine/conversation-store.ts`, `features/conversation/{chat-store,use-employee-chat,ask-employee}.ts`; canais por usuário no banco, cache local e fluxo geral coordenado pelo navegador. |
| Arquivos | `agents/artifacts/store.ts`, `features/artifacts/{pdf,xlsx}.ts`, `app/api/artifacts/[id]/route.ts`; tabela `artifacts` e bucket privado. |
| Tarefas e aprovação | `api/tasks`, `api/approvals/[id]`, `orchestration/{continuous-worker,approval-dispatch}.ts`; RPC `resolve_task_approval` e triggers de fila. |
| Assíncrono | `services/job-queue.ts`, `api/internal/tick`, migrations de operações contínuas e hardening. |
| Integrações | `integrations/core/*`, `runtime.ts`, `persistence/supabase-store.ts`, `providers/google/*`, `providers/conta-azul/*`; adapters genéricos reais ainda não registrados. |
| Eventos | `api/events`, `api/webhooks/[key]`, `integrations/{events,webhooks}`; endpoints e bus interno têm caminhos distintos. |
| Documentos financeiros | `api/financial/documents`, `features/finance/document-intelligence.ts`, `financial-operations.ts`; PDF/OCR real e classificação heurística, resultados organizados no estado local. |
| Consumo | `agents/engine/usage-recorder.ts`, `provider_runs`; tokens/duração por chamada, sem orçamento financeiro vinculante. |
| CI/deploy | `.github/workflows/ci.yml`, `vercel.json`, `next.config.ts`, `.env.example`, `docs/operations.md`. |

## Matriz funcional

| Capacidade | Estado | O que efetivamente existe / pendência |
|---|---|---|
| Cadastro, sessão, recuperação, logout | I + V | Actions e cookies Supabase; falta atestar fluxo real no ambiente publicado. |
| Organização e equipe inicial | I + V | RPC transacional e migration `default_team`; preserva assinatura com equipe completa. |
| Isolamento de consultas por empresa | I, com ressalvas | RLS testada em PGlite; integridade de referências e cache têm lacunas descritas nos riscos. |
| Papéis e aprovação humana | P | Resolução de aprovação restrita e transacional; `viewer` ainda cria tarefas. |
| Conversa livre com IA | I + V | OpenAI via contrato próprio; sem chamada real nesta auditoria. |
| Ferramentas determinísticas por habilidade | I | Executam sem depender da escolha do modelo; valores e parâmetros validados. |
| Streaming e atividades | I | SSE `delta/activity/part/approval/done/error`; atividades derivam da execução, não de temporizador. |
| Histórico individual no banco | I | Dono + tenant na RLS; uma conversa por funcionário/usuário/canal, sem árvore de múltiplos threads. |
| Cache do chat no navegador | P | Persiste até 60 mensagens; chave individual não inclui usuário; merge não trata servidor vazio como fonte autoritativa. |
| Conversa geral | P | Fan-out pelo navegador para agentes; não é colaboração durável entre agentes. Histórico geral ainda depende do cache do navegador. |
| Pergunta versus tarefa | I/P | `api/chat/interpret` usa IA estruturada; menções e fallback por regras; resultado do cliente não concede permissões de execução. |
| Fluxo de caixa/despesas | I | Tools calculam sobre snapshot local validado ou `financial_accounts`/`financial_balances` do tenant. |
| Relatórios PDF e XLSX | I + V | Arquivos reais, preview e download com ownership. Genéricos escritos pelo modelo exigem revisão; não equivalem a relatórios financeiros determinísticos. |
| OCR e extração PDF | I/P | Tesseract/PDF.js e heurísticas; confiança calculada por sinais, sem avaliação estatística de acurácia nem ingestão documental durável conectada. |
| Memória da empresa | P | Tabela `employee_memories`, perfil e instruções; sem recuperação sistemática de documentos/memória no runtime atual. |
| Base de conhecimento / RAG | N | Não foi encontrado índice, ingestão e recuperação com proveniência e ACL por documento. |
| Criar tarefa e enfileirar | I | API + triggers + jobs; política de `viewer` precisa correção. |
| Planejar tarefa | I | Plano Zod via modelo, ou fallback determinístico. Plano não executa seus passos por si só. |
| Executar tarefa genérica do worker | P | Fica `aguardando_ferramenta`, explicitamente sem falsa conclusão; falta conexão aos tools do chat. |
| Executar análise financeira no worker | P | Caminho próprio de recebíveis de 7 dias; não cobre genericamente os pedidos da Ana nem reaproveita todos os cálculos do chat. |
| Retomar após aprovação de tarefa | P | Registra decisão; `approval-dispatch` não possui executor real multi-tenant. |
| Cancelamento, pausa e retomada universal | P/N | Status e recuperação de lease existem; não há API/protocolo completo de cancelamento cooperativo e checkpoints por etapa do chat. |
| Recorrências | I/P | Tabelas/RPC/cadência/cron; faltam execução unificada, validação de fuso/agenda e confirmação operacional em staging. |
| Eventos e webhooks próprios | I/P | Segredo e deduplicação; evento → tarefa sem transação única, podendo deixar evento órfão. |
| OAuth Google | I + V | State, PKCE, scopes e credenciais; conexão não significa adapter real disponível no gateway. |
| Ler Gmail/Calendar e enviar Gmail local | I + V | Cliente real fora da produção, com allowlist e revisão; sem envio externo executado nesta auditoria. |
| Gmail multi-tenant na conversa | N/P | `engine/capabilities.ts` bloqueia em modo conectado e produção; não há executor oficial integrado nesse caminho. |
| Conta Azul | I/P + V | OAuth, refresh, consultas, normalização e sync por tenant; falta evidência com conta real e reconciliação de falhas concorrentes. |
| ActionGateway | P | Permissão, política, reserva e auditoria existem; adapters registrados são mocks e há lacunas de exclusão/revalidação na retomada. |
| WhatsApp/Drive/Omie/Asaas/HubSpot/n8n | S/N | Catálogo, mocks e/ou apresentação visual; não foram encontrados conectores oficiais operacionais no runtime. |
| Handoffs | S/P | Registros no estado local e briefing; não há delegação durável filho/pai com contexto autorizado. |
| Tokens, duração e request ID | I/P | Registro por chamada; falha de registro não interrompe resposta e custo não é liquidado. |
| Limites e orçamento por empresa | P/N | Rate limit em memória; sem reserva de quota ou preço versionado por modelo. |
| Pagamentos, compras, posts e transmissão fiscal | N | Não permitir acesso por inferência da UI, dos prompts ou do catálogo. |
| Cobrança da assinatura | P/N | Tabela/modelo/preço existentes; não foi encontrado checkout e ciclo de billing operacional. |
| Observabilidade operacional | P | Atividades, audit logs, provider runs e erros de console; sem correlação universal, alertas e SLO demonstrados. |

## Infraestrutura de IA

### O que funciona no código

`AIProvider` expõe `generateText`, `generateStructured`, `streamTurn` e `generateImage`. Só **OpenAI** é registrado em `provider-registry.ts`. Variáveis Anthropic/Gemini no exemplo de ambiente não constituem implementações.

`model-router.ts` define rotas `fast`, `standard`, `complex`, `chat`; o worker escolhe por prioridade, descrição e especialidade. O chat escolhe sua rota própria. Os defaults são identificadores `gpt-5.6-luna/terra/sol`; não foi demonstrada sua disponibilidade na conta/proxy do projeto. Devem ser configurações validadas, não uma premissa de operação. `OPENAI_BASE_URL` permite proxy/testes; sua origem deve ser controlada pelo operador.

O prompt combina método e limites do cérebro, cargo, instruções cadastradas, empresa, habilidades e regras. Conteúdo externo é declarado como dado não confiável. Isso ajuda o modelo, mas não substitui autorização de ferramentas no servidor.

O contexto usa até 40 mensagens e 24.000 caracteres; a mensagem atual entra inteira. Não há contagem exata de tokens, resumo persistido ou retrieval. Prompts, schemas e resultados dos tools também consomem contexto: o limite de caracteres do histórico não limita o total da chamada.

O loop aceita até quatro rodadas de ferramentas e uma chamada final sem tools. Cada chamada pode pedir até 10.000 tokens de saída. Nomes e parâmetros dos tools são validados contra uma lista montada pelo servidor e Zod. `executeTool` limita a serialização do resultado para o modelo a 30.000 caracteres, mas essa limitação ocorre depois da execução.

O provider usa Responses, schema estrito, streaming, `store:false`, estado opaco de raciocínio, timeout de 100 s e até três tentativas para abertura de chamada antes de conteúdo ser entregue. **Retry no mesmo modelo não é fallback entre modelos/provedores.** O worker pode cair para plano determinístico se a IA falhar; os demais chats podem usar respostas locais por regras quando o servidor sinaliza fallback. São comportamentos diferentes e precisam continuar identificados.

Tokens de entrada/saída/cache/raciocínio, duração e ID são registrados onde disponíveis. Não há preço versionado, reserva de saldo, teto financeiro por empresa ou limitação transacional de concorrência. Em stream interrompido, uso pode permanecer desconhecido; registrar `null` não significa custo zero. `store:false` não deve ser apresentado como garantia de ausência de retenção pelo fornecedor; há controles e políticas distintos. [Referência oficial](https://developers.openai.com/api/docs/guides/your-data).

## Funcionários: uma infraestrutura, especialidades distintas

| Funcionário | Execução atual | Limitações e critério de conclusão necessário |
|---|---|---|
| Ana | Consultas financeiras, despesas, projeção, relatórios PDF/XLSX e rascunhos locais de cobrança | Priorizar leitura; verificar fonte, período, completude, saldo conhecido e total determinístico. Não considerar cobrança enviada por ter sido aprovada. |
| Carlos | Comparação de propostas informadas, planilha e pedido local de cotação | Distinguir orçamento informado de catálogo integrado; compra e acompanhamento de pedido ainda não operacionais. |
| Sofia | Texto e rascunho de atendimento, organização via IA | Não lê automaticamente uma caixa de atendimento conectada; envio local exige integração e aprovação. Entrega é rascunho, não atendimento concluído externamente. |
| Júlia | Documento de campanha, calendário e imagem se modelo configurado | Conteúdo criativo revisável, com artefatos reais; sem publicação social. Considerar entregue apenas quando os arquivos estão legíveis e acessíveis ao dono. |
| Lucas | Organizar oportunidades informadas, qualificação e follow-up local | Não há CRM oficial sincronizado no runtime; texto enviado depende de executor e evidência externa. |
| Marta | Organização de documentos presentes no snapshot e obrigações informadas | Snapshot conectado entrega `documents: []`; não há motor tributário, calendário fiscal validado, emissão ou transmissão. Nunca certificar documento apenas por heurística. |

O cérebro contém identidade, responsabilidades, método, critérios de qualidade, escalonamento, memória permitida e ferramentas/autonomia. Contudo, capacidades estão distribuídas entre `brains`, `features/skills/registry.ts`, `features/crew/capabilities.ts`, `employee-directory.ts` e policies de integração. A divergência entre catálogo, permissão e executor é um risco real.

Adicionar um funcionário deve exigir uma definição de especialidade, habilidades e conjunto autorizado de tools; não um novo loop, nova fila ou sistema de memória. Rafael permanece no código e em dados legados; o diretor contém regras/briefings e cérebro, mas não representa um supervisor durável de colaboração.

## Maturidade por módulo

Escala: 0 = ausente; 1–2 = conceito/schema/local; 3–4 = partes desconectadas; 5–6 = caminho executável com testes, ainda incompleto; 7–8 = fronteiras consistentes e validação integrada; 9–10 = operação sustentada por evidências e SLO. Notas são julgamento arquitetural sobre este snapshot, não métricas de produção.

| Módulo conceitual | Nota /10 | Evidência / principal lacuna |
|---|---:|---|
| AI Engine | 6 | Contrato, OpenAI, streaming, schemas, retries e testes; só um provider, sem smoke/custo vinculante. |
| Agent Runtime | 6 | Cérebros + loop compartilhado; políticas e catálogo ainda divergentes, execução centrada na requisição. |
| Task Engine | 4 | Jobs, triggers, statuses, steps; worker e chat separados, sem checkpoint/cancelamento geral. |
| Memory Engine | 2 | Tabelas, perfil e janela curta; sem recuperação gerida ou ciclo de retenção/documentos. |
| Tool Engine | 5 | Zod, allowlist por identidade, entregas estruturadas; autorização heterogênea e contratos duplicados. |
| Integration Hub | 4 | OAuth/clientes reais separados, Conta Azul sync; gateway usa mocks e Gmail conectado não executa. |
| Permission Engine | 4 | RLS/RPC e guards fortes em parte do sistema; viewer, referências e cache com falhas confirmadas. |
| Workflow Engine | 4 | Cadência, cron, eventos e lease; sem unificação com tools e entrega durável ponta a ponta. |
| Collaboration Engine | 2 | Fan-out, menções e handoffs locais; sem subtarefa durável e validação de resultado delegado. |
| Usage Engine | 3 | Métricas por chamada; sem reserva, orçamento, pricing e quotas consistentes entre instâncias. |
| Observability | 4 | Auditoria, atividades e provider runs; sem trace global, alertas, reconciliação e SLO comprovados. |
| Dados e migrations | 6 | 11 migrations e 25 testes de banco; referências multi-tenant precisam fechamento e staging real. |
| Qualidade e deploy | 6 | CI, build e testes; sem evidência de migrações/cron/backup restaurável no ambiente publicado. |

Os achados prioritários estão em [RISCOS.md](RISCOS.md); a proposta evita criar um serviço separado para cada linha desta tabela.
