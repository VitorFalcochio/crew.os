# Afterme Coordinator — chat Geral

O Geral é a central de coordenação da equipe: uma solicitação recebe uma resposta principal. A identidade visual, o composer, as menções, o histórico isolado e os blocos existentes foram preservados.

## Comportamento

| Entrada | Comportamento |
|---|---|
| Pedido genérico, saudação, objetivo indefinido | Uma resposta curta ou uma pergunta consolidada do Coordinator. Não chamar automaticamente nenhum funcionário. |
| Pedido de uma especialidade sem menção | Indicar o especialista com botão explícito **Continuar com…**, levando o pedido para a conversa individual. O Coordinator não executa a atividade ao indicar alguém. |
| Pedido que precisa de várias especialidades | Um plano compacto com objetivo, pessoas relevantes e suas responsabilidades, informações faltantes e aprovações previstas. Zero disparos a especialistas e zero tarefas criadas nessa etapa. |
| `@Ana` com pedido | Uma chamada à Ana pelo fluxo já existente, com autorização e Runtime aplicados. Não consultar todos nem chamar o Coordinator antes. |
| Várias menções ou `@todos` | Voltar à coordenação, sem broadcast de respostas individuais. Menções específicas limitam os candidatos; `@todos` não exige que todos participem. |
| Menção sem pedido | Pedir o objetivo em uma única mensagem. Não enviar mensagem vazia nem repetir uma tarefa antiga automaticamente. |
| IA indisponível, resposta inválida ou falha de rede | Orientação única para configuração/esclarecimento ou menção explícita. Nunca recorrer ao antigo envio para todos. |

Planejamento e execução são separados. Estados das responsabilidades no plano são **Proposta**; a aplicação não aceita `executando`/`concluída` vindos do modelo. O card informa que nada foi iniciado. Aprovações a confirmar não são registros de aprovação e não concedem autorização. Atividades/aprovações que já existem continuam acessíveis em uma seção recolhida, com os estados reais dos componentes anteriores. Não são associadas a um plano por semelhança de texto, evitando inventar vínculo ou progresso.

## Fluxo técnico

1. `dispatchGeneralMessage`, em `features/conversation/coordinator.ts`, é a fronteira de despacho usada por `useTeamChat`: somente uma menção explícita individual pode chamar um especialista; todo o restante vai ao Coordinator.
2. `POST /api/chat/coordinator` exige `requireEngineAccess({write:true})`, rate limit, limite de corpo e schema estrito. Browser envia IDs, não cargos/capabilities confiáveis. `loadEmployee` resolve identidades dentro da organização autenticada; ID estrangeiro recusa o pedido antes da chamada ao modelo.
3. `agents/coordination/coordinator.ts` faz no máximo uma chamada estruturada pelo `AIProvider`/roteador existentes, com uso registrado por `recorderFor` (`operation: interpret`, `route: coordinator`). Nenhuma tool de especialista é oferecida ou executada nesta chamada.
4. Diretório e contexto reusam `skillsOf` e `runtimeSkills`, incluindo ID/versão das skills já integradas. Registro disponível não concede permissão nem comprova execução. Skills planejadas permanecem indicadas como planejadas nos metadados.
5. Schema limita texto a 600 caracteres, sete responsabilidades de até 180 caracteres e três perguntas/aprovações de cada tipo. IDs de participantes precisam pertencer ao diretório autorizado; duplicações são consolidadas. Plano com uma especialidade vira encaminhamento; plano vazio vira esclarecimento. Texto que anunciaria execução em plan/route é substituído pela aplicação.
6. `CoordinatorPlan` renderiza dados tipados, sem HTML do modelo. O encaminhamento depende de clique e usa a fila de mensagem já isolada por sessão, com destino verificado no catálogo atual. O especialista continua usando o engine/Runtime e as proteções existentes.
7. Streaming de especialista explícito e mensagem final passam pelo mesmo controle de geração de sessão. Resposta do Coordinator que chega após logout/troca de sessão é descartada; não repovoa cache.

`Promise.all` na API carrega somente metadados das identidades; não solicita respostas nem executa funcionários. O fan-out de `answerFrom` foi removido do hook do Geral, assim como a criação automática de uma tarefa por destinatário. O classificador individual anterior continua na conversa individual, sem decidir o despacho do Geral.

## Visual e persistência

O autor principal aparece como **Afterme Coordinator**, com o símbolo oficial. O plano utiliza os mesmos tokens tipográficos, superfícies, bordas e botões da Afterme. Detalhes dos especialistas não são expandidos automaticamente; para uma especialidade, o botão abre sua conversa. Histórico antigo é preservado, sem apagar respostas anteriores para simular a nova experiência.

O histórico do Geral permanece no cache já existente, por usuário/organização/geração de sessão. Esta entrega não cria armazenamento compartilhado de planos nem sincronização de conversa entre dispositivos. Não há tabela nova ou migration remota.

## Testes e evidências

- Unidades do dispatcher: solicitação genérica, saudação, `@todos` e múltiplas menções chamam o Coordinator uma vez e **zero especialistas**; `@Ana` chama apenas Ana uma vez; menção isolada não executa nada.
- Serviço: no máximo uma chamada estruturada, registry versionado no contexto, consumo registrado, fallback sem IA e recusa de participante fora do tenant. Modelo não define progresso nem transforma plano em execução.
- API: viewer recusado antes de parsing/modelo; funcionário de outro tenant recusado antes do provider.
- Renderização: objetivo, responsabilidades, perguntas e aprovações com estado proposto; nenhum botão de executar plano coletivo.
- E2E: entrada por Nova conversa, uma resposta principal por mensagem, planejamento sem chamadas aos funcionários/tarefas, menção única, `@todos`, falha/reply inválido sem fan-out, encaminhamento por clique e resposta tardia descartada depois da revogação da sessão. Provider/modelo são substituídos por respostas sintéticas; não consome credenciais reais.

Comandos: `npm test`, `npm run test:db`, `npm run test:e2e:coordinator`, `npm run test:e2e`, `npm run typecheck`, `npm run lint`, `npm run build`.

Resultados locais: **277 testes de aplicação, 35 de banco e dois cenários E2E aprovados**. `npm run test:e2e` inclui agora Coordinator e regressões da Fase 0/skills da Ana; também há comando focado `test:e2e:coordinator`. Capturas desktop/mobile em `.tmp/coordinator-browser/`; logs em `.tmp/coordinator-*.log`. Typecheck e build aprovados (79 páginas geradas); lint sem erros, com aviso preexistente no reset local. E2E final executado contra build de produção local, sem deploy remoto.

## Limites

Nenhuma execução multiagente, colaboração por eventos, outbox, checkpoints ou execução durável foi antecipada. O Coordinator propõe; não agenda, não autoriza nem envia efeitos externos. Planos e relevância semântica ainda dependem da qualidade do modelo configurado; testes de contrato/UI com provider falso não comprovam qualidade real do Nemotron/OpenAI. Staging com Auth/PostgREST reais permanece obrigatório antes de produção. Fase 2 não iniciada.
