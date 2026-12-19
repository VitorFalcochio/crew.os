# Validação do rebranding

Branch: `afterme/rebranding-continuidade`. As alterações preexistentes da área de trabalho foram preservadas; não houve commit nem publicação.

## Verificações técnicas

| Comando | Resultado |
|---|---|
| `npm.cmd run typecheck` | Aprovado |
| `npm.cmd run lint` | Aprovado, sem erros; um aviso preexistente de navegação por `window.location.assign` em `demo-provider.tsx` |
| `npm.cmd test` | 219 testes aprovados: 137 de comportamento e 82 de interface, navegação e design |
| `npm.cmd run build` | Aprovado, incluindo TypeScript e geração estática de 77 páginas |

As verificações de imagens e identidades dos testes existentes foram atualizadas para os novos SVGs e o mascote institucional. Foram preservadas as verificações funcionais, comerciais e de contraste. Uma combinação de contraste entre texto e hover de marca foi corrigida sem reduzir o limiar AA dos testes.

## Navegador

Referências externas foram abertas no Chromium antes de implementar. Landing, tela inicial de conversa, chat individual da Ana e integrações foram inspecionados no build de produção a **1440, 768 e 390 px**. Não houve erros de JavaScript, imagens quebradas ou rolagem horizontal nessas capturas. Temas claro e escuro foram inspecionados em Configurações. A navegação por conversa e os estados disponíveis continuam usando o backend e os componentes existentes.

A autenticação foi examinada no servidor de desenvolvimento. A revisão autenticada utilizou o mecanismo local de sessão já configurado, sem modificar credenciais, desativar controles ou acionar integrações externas.

O servidor de desenvolvimento apresentou uma falha de worker de caminhos estáticos do Next nas rotas individuais. Por isso, a revisão foi repetida com o build de produção em outra porta; as mesmas rotas renderizaram normalmente, sem erros. Uma tentativa de prévia isolada com junctions também não respondeu e foi encerrada. Nenhuma dessas tentativas alterou a configuração de produção do projeto.

## Capturas

- [Landing desktop](review/home-1440.webp)
- [Nova conversa](review/chat-1440.webp)
- [Chat individual](review/ana-1440.webp)
- [Integrações](review/settings-1440.webp)
- [Tema escuro](review/settings-dark.webp)
- [Landing mobile](review/home-390.webp)
- [Conversa mobile](review/chat-390.webp)

As capturas usam dados locais de teste, com recursos simulados identificados. Elas não provam funcionamento de serviços externos. Não foram realizados pagamentos, envios, publicações, modificações de integrações ou testes destrutivos.

## Continuidade

A fonte normativa da identidade é [IDENTITY.md](IDENTITY.md). [PLAN.md](PLAN.md) documenta referências e [PROMPTS.md](PROMPTS.md) registra a produção dos novos assets. Arquivos antigos de personagens permanecem no disco, mas os registros ativos usam as novas identidades. A falha do worker de desenvolvimento é a única limitação de ambiente observada; o build de produção e a suíte completa passaram.
