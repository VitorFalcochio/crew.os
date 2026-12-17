# Afterme — Estratégia Chat First

Status: **proposta para aprovação**. Esta etapa entrega só planejamento, auditoria e um protótipo visual isolado. Nenhuma página do produto foi alterada, nenhum runtime foi criado e nada foi removido.

- Branch: `afterme/chat-first` (a partir de `afterme/dashboard-shell`)
- Protótipo: `/design-system/chat-first` (só em desenvolvimento; `?tela=nova|conversa|pendencias`, `?contexto=0|1`)
- Base factual: [docs/v2/ARCHITECTURE.md](../v2/ARCHITECTURE.md), [docs/v2/ROADMAP.md](../v2/ROADMAP.md), [DASHBOARD_SHELL.md](DASHBOARD_SHELL.md)

---

## 1. A mudança em uma frase

O empresário **conversa com funcionários** e delega para eles; telas, tabelas e configurações aparecem **dentro da conversa ou ao lado dela** quando são necessárias. *Chat First, não Chat Only*: o que é denso (Central Financeira, configurações, permissões) continua existindo como painel ou página, mas deixa de ser o ponto de partida.

## 2. Princípios de produto e de engenharia

1. **A conversa é uma interface sobre o runtime único, nunca um segundo runtime.** Pergunta vira resposta; pedido de ação vira **tarefa** (`POST /api/tasks` → `jobs` → worker → Action Gateway). A conversa só exibe o que o runtime produz (tarefa, aprovação, evidência), referenciando os ids.
2. **Nada é simulado.** Competência planejada aparece como planejada (bloco `capability`), com a frase "nada foi feito". Uma ação só é "concluída" com evidência (princípio 4 do roadmap).
3. **Aprovação continua sendo do gestor.** Ações externas geram um bloco de aprovação que chama as mesmas rotas de hoje (`PATCH /api/approvals/:id`, `/api/ana/collections/:id/approve-and-send`).
4. **Escopo do roadmap respeitado.** A Ana é quem evolui; Carlos, Sofia, Lucas, Júlia, Diretor e briefing seguem congelados (código preservado). Na experiência nova eles aparecem, mas só com o que já existe.
5. **Minimalismo.** Sem métricas de vitrine, sem cards decorativos. Números só quando vêm do banco e respondem a uma pergunta.

## 3. Auditoria: o que já existe para a conversa

| Peça | Onde | Estado real | Uso no Chat First |
|---|---|---|---|
| Chat por funcionário | `src/components/crew/employee-chat.tsx` + `POST /api/employees/[id]/chat` | Funciona. Usa OpenAI com o cérebro do funcionário; sem chave, cai nas respostas locais de `features/crew/employee-chat.ts`. Contexto montado no navegador a partir do `DemoState`. Prompt proíbe alegar ações executadas. | Motor de **perguntas e respostas** da conversa. Mantido. |
| Histórico de conversa | `localStorage` (`crewos-employee-chats-v1`) | Só no navegador, uma conversa por funcionário, sem sincronizar entre dispositivos. | Provisório. Não criar outro armazenamento local. |
| Tabelas `conversations` / `messages` | migration `202608060001` (+ insert policy em `202608060002`) | Existem com RLS por organização; **não usadas** pela app. `messages.metadata jsonb` livre; sem policy de update/delete. | Persistência alvo (Fase 1+). `metadata.blocks` guarda os blocos. |
| Delegação | `POST /api/tasks`, `delegateTask` no `DemoProvider` | Funciona (Supabase e local). Escolha do funcionário por regex de texto na visão geral. | "Pedir algo" na conversa cria tarefa pela mesma rota. |
| Aprovações | `PATCH /api/approvals/:id`, rotas de Ana/Carlos/Sofia/Lucas para e-mails | Funcionam; estados ainda duplicados (TD-18, Fase 1). | Bloco `approval` na conversa + Central de pendências. |
| Atividades / evidências | `activities`, `audit_logs`, `integration_actions` | Registradas pelo runtime. | Bloco `evidence` e painel "Em andamento". |
| Anexos | `POST /api/financial/documents` | Processa PDF/imagem/TXT/CSV **sem guardar o arquivo** (em validação). Sem Storage. | Anexo na conversa da Ana chama essa rota; guardar arquivo depende da Fase 2. |
| Competências | `features/crew/capabilities.ts` | Catálogo com estágio (`validation`/`planned`); nenhuma da Ana está `available`. | Painel contextual "Competências", com o estágio real. |
| Tempo real | — | Não há (atualização por `refreshBackend`). | Atualização por polling/refresh até existir canal. |

**Conclusão:** a interface de conversa pode ser construída agora sobre peças reais. O que falta é **persistência compartilhada** das mensagens e o **vínculo conversa ↔ tarefa**, e as duas coisas dependem de backend (Fase 1).

## 4. Nova navegação

| Item da sidebar | Conteúdo | Origem |
|---|---|---|
| **Nova conversa** | Campo único "O que precisa ser feito?", seletor "Para: <funcionário>", sugestões e uma linha com o número de pendências | substitui a Visão geral (`/central`) |
| **Minha equipe** | Funcionários contratados (abre a conversa) + "Contratar funcionário" | `/equipe`, `/equipe/[id]`, `/store` |
| **Histórico** | Conversas recentes agrupadas por data | hoje: `localStorage`; alvo: `conversations` |
| **Central de pendências** | Aprovações pendentes + tarefas com falha + integrações que pedem reconexão, de todas as conversas | `/aprovacoes` + estados de tarefa/integração |
| **Configurações** | Empresa, integrações, assinatura, operação e autonomia | `/configuracoes` (inalterado) |
| **Perfil** | Usuário, tema, sair | rodapé atual |

Departamentos saem da navegação: o usuário fala com a **Ana** (não com "Financeiro"). As páginas de departamento viram o **espaço de trabalho do funcionário**, aberto pelo painel contextual.

## 5. Mapeamento de cada página atual

Legenda do destino: **Página** (continua como página), **Painel** (abre ao lado da conversa), **Conversa** (vira bloco/ação dentro da conversa), **Config.** (passa para Configurações), **Futuro** (depende de backend novo).

| Rota atual | O que é hoje | Destino | Como fica | Dependência |
|---|---|---|---|---|
| `/central` | Visão geral (contagens reais, compositor, listas) | **Página** → "Nova conversa" | Compositor vira a tela inicial; contagens viram a linha de pendências | — |
| `/equipe` | Lista de funcionários | **Página** | Lista enxuta de contratados; entrada pela sidebar | — |
| `/equipe/[id]` | Perfil com 9 abas | **Conversa** + **Painel** | Conversa ocupa a tela; abas viram: Visão geral/Funcionalidades/Tarefas/Atividades → painel; Conversa → área principal; Memória/Ferramentas/Permissões → Config. do funcionário; **Desempenho → oculto** (números do seed, não reais) | Persistência de conversa: Fase 1 |
| `/delegacoes` | Delegar e listar tarefas | **Conversa** (+ página secundária) | Delegar = enviar mensagem; cada tarefa vira bloco `task`. A lista completa continua acessível pela Central de pendências | Vínculo tarefa ↔ conversa |
| `/aprovacoes` | Fila de aprovações | **Página** → Central de pendências + **Conversa** | Bloco `approval` na conversa de origem; a Central lista todas | Unificação de estados (TD-18, Fase 1) |
| `/atividades` | Trilha de atividades | **Painel** (+ página secundária) | Atividades do funcionário no painel; trilha global acessível pela Central | — |
| `/workspace` | E-mails e agenda Google | **Painel** | Abre a partir da conversa quando o assunto é e-mail/agenda | Google por organização (TD-03, Fase 1) |
| `/workspace/email/[id]` | Leitura de e-mail | **Página** | Aberta a partir de um bloco `evidence` | — |
| `/financeiro` | Central Financeira da Ana | **Painel** (amplo) | "Abrir Central Financeira" no painel da Ana; tabelas resumidas viram bloco `table` | — |
| `/compras` | Workspace do Carlos | **Painel** | Igual ao financeiro, para o Carlos | Congelado (roadmap) |
| `/atendimento` | Workspace da Sofia | **Painel** | Idem | Congelado |
| `/comercial` | Workspace do Lucas | **Painel** | Idem | Congelado |
| `/rotinas` | Delegações recorrentes | **Config.** (por funcionário) + **Conversa** | Lista em Configurações do funcionário; criar rotina pela conversa é futuro | Interpretação de pedidos recorrentes: futuro |
| `/diretor` | Orquestração da Crew | **Futuro** | Fica acessível por URL; candidato a "Nova conversa sem destinatário" quando houver orquestração real | Congelado |
| `/briefing` | Resumo executivo | **Futuro** → bloco `report` | Só seed hoje (`crew_briefings`); vira relatório na conversa quando gerado de verdade | Geração real de briefing |
| `/store` | Catálogo | **Página** → "Contratar funcionário" | Sem mudança funcional | — |
| `/configuracoes` | Abas de configuração | **Config.** | Sem mudança; ganha seção por funcionário (permissões, autonomia, memória, ferramentas, rotinas) | Policy única de autonomia (TD-10, Fase 1) |
| `/integracoes`, `/assinatura`, `/autonomia` | Redirecionamentos | **Config.** | Já redirecionam; mantidos | — |
| `/painel/lista-de-espera` | Admin da plataforma | **Página** (admin) | Fora da navegação principal; acesso por Configurações para admins | — |

Nenhuma rota é removida em nenhuma etapa deste plano; páginas que deixam a navegação continuam acessíveis por link contextual e por URL.

## 6. Mensagens com resultados estruturados

Contrato em `src/features/conversation/blocks.ts`; renderização em `src/components/conversation/message-blocks.tsx` (+ `conversation.css`).

| Bloco | Mostra | Fonte real prevista |
|---|---|---|
| `text` | Texto da mensagem | chat atual / worker |
| `attachment` | Arquivos enviados | upload (hoje sem Storage) |
| `table` | Resultado tabular resumido (ex.: contas vencidas) | `financial_accounts`, consultas do Gateway |
| `task` | Tarefa e passos com estado | `tasks` + `task_steps` |
| `approval` | Pedido de aprovação com impacto, risco e valor; botões Aprovar / Pedir ajuste / Recusar | `approvals` (+ `integration_actions`) |
| `evidence` | Fonte verificável (sistema, horário, link) | `activities`, `audit_logs`, `integration_actions.external_id` |
| `report` | Relatório/resumo com link | futuro (briefings reais) |
| `capability` | Pedido que depende de competência não disponível, com estágio real | `features/crew/capabilities.ts` |

Regras do contrato:

- **Extensível com segurança:** o registro de renderizadores é tipado de forma exaustiva; um tipo novo de bloco não compila até ganhar o seu renderizador.
- **Referência, não cópia:** blocos de tarefa e aprovação levam o id; ao persistir, a UI deve reler o estado atual da entidade (o bloco não é fonte da verdade).
- **Persistência sem migration nova:** `toMessageRow` grava `content` (texto legível, usado em busca e leitores de tela) e `metadata.blocks` na tabela `messages` existente.
- **Ações só por rotas existentes:** os botões recebem callbacks (`MessageBlockActions`); sem callback, o bloco é só leitura.

## 7. Protótipo

`src/app/design-system/chat-first/` — `page.tsx` (404 em produção, `noindex`), `prototype.tsx`, `prototype.css`, `fixtures.ts`.

- Dados **ilustrativos** e marcados na tela ("Protótipo isolado · dados ilustrativos · nenhuma ação é executada"). Empresas e valores fictícios.
- Sem `DemoProvider`, sem `fetch`, sem Supabase (garantido por teste). Enviar uma mensagem mostra um aviso de que respostas não são geradas no protótipo.
- O painel de competências lê o **catálogo real** (`getEmployeeCapabilities`): a Ana aparece com 23 competências em validação e 1 planejada, nenhuma disponível.
- Telas: Nova conversa, Conversa com a Ana (com painel contextual), Central de pendências; drawer no mobile; tema claro e escuro.
- Retratos: `CharacterPortrait` com espaço reservado identificado, à espera dos personagens 3D oficiais.

## 8. Plano incremental

Cada etapa é uma PR própria, em draft, com aprovação antes do merge.

| Etapa | Entrega | Backend? | Pré-requisito |
|---|---|---|---|
| **0. Esta** | Estratégia, auditoria, contrato de blocos, protótipo isolado | Não | — |
| **A. Navegação Chat First** | Sidebar nova (Nova conversa, Minha equipe, Histórico, Central de pendências, Configurações, Perfil). `/central` vira "Nova conversa". Departamentos saem do menu (rotas mantidas, acessíveis pelo painel). Teste de rotas atualizado para "todas acessíveis por menu **ou** painel". | Não | Aprovação deste documento |
| **B. Conversa do funcionário** | `/equipe/[id]` abre na conversa (layout do protótipo) usando o chat existente; painel contextual com competências reais, tarefas e atividades do funcionário; aprovações e tarefas **reais** desse funcionário aparecem como blocos na linha do tempo (lidas do estado atual, não gravadas). Abas antigas continuam acessíveis pelo painel. | Não | A |
| **C. Central de pendências** | Página única: aprovações pendentes, tarefas com falha e integrações a reconectar, com "abrir conversa". `/aprovacoes` permanece e aponta para ela. | Não | A |
| **D. Persistência** | API de conversas sobre `conversations`/`messages`; histórico compartilhado entre dispositivos; migração única do `localStorage` para o banco. | **Sim** (rotas; possível migration para vínculo tarefa ↔ conversa e policies de update) | Fase 1 do roadmap (runtime único, modo Supabase) |
| **E. Delegar pela conversa** | Pedido de ação cria tarefa pela rota existente, ligada à conversa; o worker publica blocos `task`/`approval`/`evidence`. | **Sim** | D + skills da Fase 1 |
| **F. Anexos e relatórios** | Anexo guardado em Storage por organização; blocos `report` gerados de verdade. | **Sim** | Fase 2 (documentos) |
| **G. Limpeza** | Só depois de paridade medida: páginas de departamento deixam de ter link próprio (rotas e redirecionamentos mantidos). | Não | B–E em produção |

Critérios para avançar de etapa: todas as rotas acessíveis (teste), zero violações de acessibilidade (axe) desktop e mobile nos dois temas, nenhuma métrica ou competência apresentada sem fonte real (teste de conteúdo), e o roteiro da etapa validado em staging.

## 9. Decisões para aprovação

1. **Nova navegação** da seção 4, removendo departamentos do menu (rotas mantidas).
2. **Destino de cada página** da seção 5, em especial: `Desempenho` oculto até haver métricas reais; `Diretor` e `Briefing` fora do menu até existirem de verdade.
3. **Contrato de blocos** da seção 6 como base única para resultados na conversa, persistido em `messages.metadata`.
4. **Ordem das etapas**: A, B e C sem backend agora; D em diante só junto com a Fase 1.

## 10. Riscos e limitações conhecidos

- **Histórico local até a etapa D:** as conversas continuam no navegador; trocar de dispositivo perde o histórico. Não será criado outro armazenamento local.
- **CSS legado:** páginas antigas abertas como painel ainda usam o visual anterior (ver DASHBOARD_SHELL.md §9).
- **Escolha automática do funcionário** por texto (regex atual) pode errar; por isso o protótipo usa "Para: <funcionário>" explícito.
- **Tempo real:** sem canal de eventos, o estado de tarefas na conversa depende de atualização periódica.
- **Retratos 3D:** ainda não entregues; o layout já reserva o espaço.
