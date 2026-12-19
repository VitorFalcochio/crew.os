# Afterme — Estratégia Chat First

Status: **etapas A, B e C implementadas** (aprovadas; PR #10 em rascunho). Chat First é a entrada autenticada do produto. Nenhum runtime novo, nenhuma alteração de backend, migration ou autenticação, nenhuma rota removida. Detalhes da implementação na [seção 11](#11-implementação-etapas-a-b-e-c).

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
| **Minha equipe** | Geral e todos os funcionários (abre a conversa) | `/equipe`, `/equipe/[id]`, `/store` |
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

Nenhuma rota é removida em nenhuma etapa deste plano; páginas que deixam a navegação continuam acessíveis por link contextual e por URL. **Atualizado em 2026-12-17:** a limpeza aprovada pelo gestor removeu ou redirecionou parte delas; ver a [seção 12](#12-limpeza-de-páginas-e-nova-configurações-2026-12-17).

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

## 11. Implementação (etapas A, B e C)

Três commits separados, sobre o commit dos personagens (`feat(characters)`).

### Rotas

| Rota | O que é |
|---|---|
| `/chat` | Nova conversa: "O que precisa ser feito?", Perguntar/Delegar e "Para: <funcionário>". Entrada após login, cadastro e onboarding. |
| `/chat/<funcionário>` | Conversa individual (`/chat/ana`, `/chat/carlos`…). Slug = identidade oficial do personagem; aceita também o id. Slug desconhecido → "não encontrado"; não contratado → link para o catálogo. |
| `/pendencias` | Central de pendências: aprovações pendentes, tarefas com falha, integrações expiradas/com erro/que pedem reconexão. Cada item abre a conversa. |
| `/catalogo`, `/store` | Redirecionam para `/chat`: a contratação acabou em 2026-12-18 e todos os funcionários já estão na equipe. |
| `/configuracoes` | Inalterada. |
| `/central` | Redireciona para `/chat` (no proxy e na página). Por isso todos os fluxos de autenticação, que terminam em `/central`, chegam ao Chat First sem mudança no código de autenticação. |

`/chat/<funcionário>/<conversationId>` **não foi criada**: só faz sentido com persistência real (etapa D, Fase 1).

Todas as demais rotas continuam acessíveis: departamentos pelo painel de contexto da conversa (`Abrir → Financeiro`), e Equipe, Workspace, Aprovações, Atividades, Delegações, Rotinas e Lista de espera pelo menu **Mais**. `/diretor` e `/briefing` continuam fora do menu. Garantido por teste (`tests/dashboard-shell.test.tsx`).

### Decisões

- **Um único runtime:** a conversa usa `POST /api/employees/[id]/chat` e o fallback local já existentes, extraídos para `useEmployeeChat` (o `EmployeeChat` antigo usa o mesmo hook). Histórico continua em `crewos-employee-chats-v1`.
- **Delegar** chama `delegateTask` (a mesma rota de Delegações). **Anexos** só onde há processamento real: Financeiro no modo local (`processFinancialDocuments`), com o resultado real anunciado na conversa; nos demais casos o botão explica por que está indisponível.
- **Trabalho na conversa:** aprovações e tarefas reais do funcionário aparecem como blocos lidos do estado atual, não gravados no histórico. E-mails externos (`externalActionId`) mandam para a revisão completa em `/aprovacoes`.
- **Painel de contexto fechado por padrão**; coluna de conversa de 760px; layout imersivo (sem cabeçalho de página) em `/chat*` e `/pendencias`.
- **Histórico** na barra lateral filtrado pelos funcionários da organização atual; conversas de outros funcionários ou de outra empresa no mesmo navegador não aparecem.
- **Personagens:** `AFTERME_CHARACTERS` tem os seis oficiais (Ana, Lucas, Sofia, Carlos, Júlia, Marta) com quatro poses (`avatar`, `portrait`, `fullBody`, `waving`) em `public/characters/<id>/`. Sem arquivo, o retrato mostra o espaço reservado e as figuras de corpo inteiro não aparecem.
- **Mensagens:** sem retrato, nome ou horário visíveis; o autor fica só para leitores de tela e o horário aparece ao passar o mouse sobre a mensagem. A Nova conversa não mostra figura de personagem.
- **Desempenho** saiu das abas do perfil do funcionário (sem métricas reais).

### Validação

- `tsc`, ESLint, `npm test` (86 + 40) e `next build` passando.
- Playwright (34 verificações, modo local): cadastro → `/chat`; `/central` → `/chat`; `/store` → `/catalogo`; nova conversa com resposta; seleção pela barra lateral; histórico reabre a conversa; recarregar; voltar/avançar; URL direta (válida, desconhecida, não contratada, rota legada); isolamento (conversas injetadas de fora da equipe não aparecem; outra empresa começa sem histórico); central com contagem real, aprovar e abrir conversa; mobile sem rolagem horizontal e com gaveta; axe sem violações em `/chat`, `/chat/ana` e `/pendencias` nos temas claro e escuro.
- O isolamento real entre organizações no banco continua garantido pelas policies de RLS existentes; nada no backend foi alterado.

### Limitações conhecidas

- **Modo local:** tarefas delegadas ficam em "Planejando"; não há worker local (comportamento anterior). A conversa mostra o selo "Modo local · simulado".
- **Histórico só no navegador** até a etapa D.
- **Páginas legadas** abertas pelo painel ou por "Mais" ainda têm o visual anterior; a aba "Visão geral" do perfil ainda mostra números de demonstração e Configurações ainda cita "CrewOS".
- **Imagens oficiais:** só a Ana está ligada (avatar, retrato, corpo inteiro e aceno). Os outros cinco personagens seguem com espaço reservado até a entrega.


## 12. Limpeza de páginas e nova Configurações (2026-12-17)

Decisão do gestor, que substitui a regra "nenhuma rota é removida" das seções 5 e 11 e antecipa a etapa G. Branch `afterme/limpeza-paginas`.

### Removidas de vez (404)

| Rota | Para onde foi o que ela fazia |
|---|---|
| `/aprovacoes` | Decidir: Central de pendências e conversa. A **revisão de e-mail externo** (destinatário, assunto e mensagem editáveis, "Aprovar e enviar", nova tentativa, comprovante do Gmail) virou `ExternalEmailReview`, aberta dentro do item da Central; `?revisar=<id>` já abre a certa. E-mails aprovados que falharam ou estão sendo enviados também aparecem na Central. O histórico de aprovações resolvidas deixou de ter tela. |
| `/atividades` | Atividades de cada funcionário no painel de contexto da conversa. A trilha global deixou de ter tela. |
| `/delegacoes` | Delegar pela conversa (modo "Delegar"). "Nova delegação" do cabeçalho abre `/chat?delegar=1`. A lista completa de tarefas deixou de ter tela; tarefas ativas aparecem na conversa e no painel, falhas na Central. |

### Viraram redirecionamentos

| Rota | Destino |
|---|---|
| `/diretor`, `/briefing` | `/chat` (só dados de exemplo; voltam quando forem reais) |
| `/compras`, `/atendimento`, `/comercial` | `/chat/carlos`, `/chat/sofia`, `/chat/lucas` |
| `/rotinas` | `/configuracoes?tab=rotinas` |
| `/equipe` | `/chat` (a equipe está na barra lateral; `/equipe/[id]` continua) |
| `/autonomia` | `/configuracoes?tab=operacao` (antes ia para `/equipe`) |

O menu "Mais" ficou com Workspace e Lista de espera (admin). A lógica testada que só as páginas usavam (`features/crew/director.ts`, `features/crew/intelligence.ts`, `features/customer-operations`, `features/procurement`) e as APIs continuam; só a interface saiu. CSS morto das páginas removidas foi apagado de `globals.css` e `product-theme.css`.

### Configurações

Uma coluna, seções separadas por linha, layout imersivo como a Central. Só o que funciona de verdade:

- **Empresa:** nome e segmento reais (`updateOrganization`; o segmento vem da organização, não mais "Construção civil" fixo). "Salvar" e "Descartar" só aparecem quando algo mudou.
- **Sua conta:** nome, e-mail e permissão.
- **Segurança e autonomia:** as regras que valem hoje, como texto. Saíram o seletor de autonomia, a política e as notificações, que só eram guardados no navegador e não mudavam nada; autonomia ajustável chega com a política única (TD-10, Fase 1).
- **Integrações:** estado real e conectar/desconectar/reconectar. No modo local, as que não têm conexão real aparecem como "Simulada". Saiu o aviso "Credenciais criptografadas".
- **Rotinas:** a antiga página, ligada a `/api/recurring` no modo conectado. No modo local diz que nada é agendado (antes mostrava três rotinas de exemplo, de funcionários não contratados).
- **Assinatura:** plano e composição calculados da equipe contratada. Saíram o cartão "Visa 4242", a fatura "Paga" e a próxima cobrança, que eram inventados: a cobrança ainda não está ativa.
- **Ambiente local:** apagar os dados do navegador (só no modo local).

`?tab=` dos links antigos rola até a seção. Correção no design system: o botão `danger` no tema escuro do produto tinha contraste insuficiente.
# Atualização — coordenação do Geral

O Geral passa a usar o [Afterme Coordinator](../architecture/AFTERME_COORDINATOR.md): uma resposta principal, indicação de especialidade ou plano integrado compacto. Não transmite pedidos automaticamente à equipe inteira. Menção individual direciona a uma pessoa; múltiplas menções e `@todos` passam pela coordenação. Plano é proposta, sem tarefas/execução simuladas. Trabalho já registrado fica recolhido e pode ser consultado. Esta atualização prevalece sobre descrições históricas de conversa coletiva abaixo.

