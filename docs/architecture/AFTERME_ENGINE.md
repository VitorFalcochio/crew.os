# Afterme Engine

Camada de execução dos funcionários digitais. Com o modelo configurado, todos conversam pelo motor. Habilidades com ferramentas determinísticas também funcionam sem IA; a interface informa quando falta configuração ou integração.

## Caminho de uma mensagem

No **Geral**, a entrada passa primeiro pelo [Afterme Coordinator](AFTERME_COORDINATOR.md): resposta única, plano integrado ou encaminhamento explícito. Só uma menção individual chama diretamente o especialista. O fluxo abaixo permanece o da conversa individual e das skills explícitas, com o mesmo Runtime e autorização.

```
navegador  use-employee-chat / ask-employee ── POST /api/employees/[id]/chat
                                                      │
servidor   access.ts               sessão, empresa, papel, limite por minuto
           employee-directory.ts   identidade, instruções e permissões do funcionário
           conversation-store.ts   histórico (modo conectado)
           context.ts              janela de mensagens
           identity.ts             prompt do sistema
           employee-engine.ts      laço: modelo → ferramenta → modelo
              ├─ tools/finance-tools.ts      cálculos e consultas exatas, só leitura
              ├─ providers/                  contrato AIProvider → OpenAI Responses API
              └─ usage-recorder.ts           tokens, duração e erro por chamada
           responses.ts            text/event-stream: delta, activity, part, approval, done, error
```

O motor só conhece o contrato `AIProvider` (`src/agents/core/contracts.ts`). Nada específico da OpenAI sai de `openai-responses-provider.ts`.

## Regras

- **Sem resposta pronta.** Se o modelo falhar, o chat da Ana mostra o motivo como aviso do sistema. A saudação que abre uma conversa vazia é texto fixo da interface.
- **Números vêm de ferramentas.** O modelo recebe valores já somados e formatados. Falta de dado volta como "desconhecido", nunca como zero.
- **Execução confirmada.** Ferramentas consultam, calculam, geram arquivos e preparam rascunhos. E-mails dependem de conexão, revisão e aprovação humana; pagamentos, publicação e transmissão fiscal não estão implementados.
- **Chave só no servidor.** Os módulos que leem a chave não são importados pelo navegador, e o texto de erro do provedor fica no log do servidor.

## Dois modos

| | Local (sem Supabase) | Conectado |
|---|---|---|
| Acesso | cookie de `/acesso` (`AFTERME_ACCESS_PASSWORD`) | sessão Supabase; `viewer` não conversa |
| Dados financeiros | retrato enviado pelo navegador e validado com zod | banco, filtrado pela empresa da sessão; o retrato é ignorado |
| Histórico | `localStorage` | `conversations` / `messages`, visível só para quem conversou |
| Consumo | `.crewos-data/ai-usage.jsonl` | `provider_runs`, lido por managers ou acima |
| Arquivos | `.crewos-data/artifacts/`, com dono no registro | bucket privado `artifacts` e tabela com RLS por empresa e solicitante |

O registro de consumo não guarda o conteúdo da conversa. Em produção, sem Supabase e sem senha de acesso, a rota recusa o pedido para que uma demo aberta não gaste a chave.

No modo conectado, uma linha em `employee_permissions` com `allowed = false` tira a área das ferramentas e dos totais. As capacidades são `finance.accountsPayable.list`, `finance.accountsReceivable.list`, `finance.cashFlow.read` e `finance.balance.read`.

## Variáveis de ambiente

| Variável | Obrigatória | Uso |
|---|---|---|
| `OPENAI_API_KEY` | para a IA | Chave da OpenAI. Nunca use o prefixo `NEXT_PUBLIC_`. Ferramentas determinísticas não precisam dela. |
| `OPENAI_MODEL_CHAT` | não | Modelo do chat. Vazio usa `OPENAI_MODEL_STANDARD`. |
| `OPENAI_MODEL_IMAGE` | para imagens | Habilita a geração de imagem da Júlia; exige também a chave da IA. |
| `OPENAI_MODEL_FAST` | não | Entende se a mensagem é pergunta ou tarefa. Padrão `gpt-5.6-luna`. |
| `OPENAI_MODEL_STANDARD` | não | Padrão `gpt-5.6-terra`. |
| `OPENAI_MODEL_COMPLEX` | não | Tarefas complexas do worker. Padrão `gpt-5.6-sol`. |
| `AI_PROVIDER` | não | Padrão `openai`, o único implementado. |
| `OPENAI_BASE_URL` | não | Proxy ou servidor de teste. Vazio usa a API oficial. |
| `SUPABASE_SERVICE_ROLE_KEY` | no modo conectado | Grava a resposta do funcionário e o consumo. |

## Ativar

- **Local:** preencha `OPENAI_API_KEY` no `.env.local` e reinicie o servidor.
- **Conectado:** aplique `supabase/migrations/202612180001_afterme_engine.sql` primeiro em staging. O rollback está em `supabase/rollback/202612180001_afterme_engine.down.sql`.
- **Arquivos no conectado:** aplique também `supabase/migrations/202612180003_chat_artifacts.sql`. O rollback remove os registros, mas preserva o bucket e os arquivos; consulte as instruções no arquivo de rollback. Os testes locais não aplicam migrations ao Supabase real.

## Limites atuais

| Limite | Valor | Onde |
|---|---|---|
| Janela de histórico | 24.000 caracteres ou 40 mensagens | `context.ts` |
| Rodadas de consulta por resposta | 4 | `employee-engine.ts` |
| Tentativas antes de começar a resposta | 3 | `openai-responses-provider.ts` |
| Mensagens por usuário e funcionário | 30 por minuto, em memória de cada instância | rota do chat |

## Habilidades na conversa

O registro `src/features/skills/registry.ts` reúne habilidades, formulários, ferramentas e requisitos. Ele alimenta as sugestões abaixo do campo e os grupos do painel de contexto. `GET /api/chat/capabilities` devolve somente os booleanos de disponibilidade, sem chaves ou nomes de contas. Disponibilidade não substitui as permissões verificadas no servidor.

`POST /api/employees/[id]/chat` aceita uma mensagem ou `{ skill: { id, values } }`. O servidor confere a habilidade do funcionário, os campos e os requisitos. Quando faltam dados, o chat mostra um formulário; quando falta uma conexão, explica ali o que precisa ser conectado. A ferramenta escolhida pode executar sem IA; com IA, o modelo comenta o resultado confirmado.

| Funcionário | Execução implementada | Requisito adicional |
|---|---|---|
| Ana | Fluxo de caixa, despesas, relatório PDF e Excel | Dados financeiros cadastrados; não exige IA |
| Carlos | Comparar cotações e gerar planilha | Propostas informadas no formulário; não exige IA |
| Lucas | Organizar oportunidades e gerar planilha | Oportunidades informadas; não exige IA |
| Marta | Organizar documentos processados e obrigações, gerar planilhas | Documentos cadastrados ou obrigações informadas; não exige IA |
| Sofia | Preparar resposta e organizar solicitações | IA; envio de resposta exige Gmail e aprovação |
| Júlia | Campanha em PDF e calendário em Excel | IA; imagem exige também `OPENAI_MODEL_IMAGE` |
| Lucas e Rafael | Qualificar contatos e preparar atendimento ao comprador | IA |
| Ana, Carlos e Lucas | Preparar cobranças, pedido de cotação e follow-up | Gmail local conectado; follow-up exige IA; envios exigem aprovação e allowlist |

Pagamentos, emissão de pedidos de compra, leitura da caixa de atendimento, publicação nas redes, sincronização com CRM, transmissão fiscal, busca de imóveis e agendamento de visitas permanecem planejados. O registro informa a integração que falta em cada caso. O envio de e-mails pela conversa ainda não está disponível no modo conectado nem em produção.

## Atividades e arquivos

`executeTool` emite atividades quando a execução realmente começa e atualiza seu resultado. A trilha fica recolhida após a execução, com etapas e duração. Nenhum temporizador simula progresso. As atividades, partes e arquivos são preservados no histórico. Se o modelo falhar depois de uma entrega, o arquivo permanece disponível e a mensagem explica a interrupção.

As ferramentas geram PDF com `pdf-lib` e Excel com o gerador de XLSX em `features/artifacts/xlsx.ts`. Textos de terceiros são células de texto, nunca fórmulas. Blocos de arquivo têm nome, tipo, visualização e download. `GET /api/artifacts/[id]` verifica a sessão e o dono a cada leitura; `?preview=1` entrega a prévia da planilha e `?download=1` baixa o arquivo. O bucket conectado não pode ser acessado diretamente pelo navegador.

## Acrescentar uma habilidade

1. Crie as ferramentas dele em `src/agents/tools/`, seguindo `finance-tools.ts`.
2. Entregue essas ferramentas em `toolsFor` (`employee-directory.ts`).
3. Cadastre a habilidade, seus campos e requisitos em `features/skills/registry.ts`. Use `planned` enquanto a execução não existir.
4. Cubra a ferramenta, os requisitos e o fluxo com testes. Sem IA, a Ana mostra a falta de configuração para perguntas livres; os demais ainda usam o fallback por regras de `employee-chat.ts`.

## Outro provedor

Implemente `AIProvider` e registre-o em `provider-registry.ts`. Os nomes dos modelos por rota ficam em `model-router.ts` e hoje vêm de variáveis `OPENAI_MODEL_*`.

## Testes

`tests/afterme-engine.test.ts` cobre provedor, motor, ferramentas, permissões e leitura do streaming. `tests/chat-skills.test.ts` cobre registro, cálculos, atividades, falhas após entrega, rascunhos e validade/isolamento dos arquivos. `tests/chat-activities.test.tsx` cobre a renderização da trilha, cartões, formulários e sugestões. `tests/db/rls-isolation.test.ts` cobre o isolamento no banco e os rollbacks. Provedores falsos verificam os contratos; não comprovam uma chamada real à OpenAI ou o envio pelo Gmail.
