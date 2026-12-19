> Identidade visual vigente: [Afterme — continuidade](rebranding/IDENTITY.md). As orientações visuais abaixo sobre retratos individuais e paleta anterior foram substituídas pelo rebranding.

# Site comercial da Afterme (`/`)

> Status: proposta para aprovação do fundador. Branch `afterme/landing-page`, criada a partir de `afterme/chat-first`.

## O que é

A página inicial pública. Ela apresenta a Afterme como uma equipe de funcionários digitais, e não como mais um software. O CTA comercial é o **acesso antecipado** (`/lista-de-espera`). A página não mexe em autenticação, backend, migrations nem runtime, e não interfere na área logada.

Referências estudadas: Sintra (principal), Attio, Linear e Marblism. A página segue a estrutura da Sintra (elenco no hero, problemas ligados a quem resolve, exploração do elenco, etapas fixas na rolagem, FAQ), mas não copia textos, personagens, código nem identidade visual.

## Seções

| # | Seção | Âncora | O que mostra |
|---|---|---|---|
| 1 | Cabeçalho | — | Logo, Funcionários, Como funciona, Integrações, Entrar (`/acesso`), Acesso antecipado. No mobile, menu em painel (fecha com Esc) |
| 2 | Hero | — | "Você pode parar. *O trabalho continua.*" e a fileira com os seis personagens |
| 3 | Problema | — | Seis situações da rotina em abas. Cada uma mostra quem assume e a competência real, com o estágio dela. Gira sozinha até a pessoa interagir |
| 3b | Vitrine da equipe | `#equipe` | Fundo `#080808`. "Toda empresa precisa de uma *grande equipe.*" e um carrossel de imagens 9:16: três inteiras no desktop, as próximas aparecendo nas bordas com fade, botões circulares e gesto nativo no mobile (scroll-snap). Abaixo de cada imagem: nome, área, descrição e o estágio tirado do catálogo |
| 4 | Funcionários | `#funcionarios` | Abas por funcionário: retrato, cor de identidade, especialidade e competências agrupadas em Disponível, Em validação e Planejada |
| 5 | Demonstração | `#demonstracao` | Janela do produto com barra lateral e conversa. Perguntar (gráfico e tabela ordenável), Delegar (progresso) e Aprovar (aprovação e evidências). Marcada como **ilustrativa, com dados fictícios** |
| 6 | Como funciona | `#como-funciona` | Quatro etapas. No desktop, a ilustração fica fixa e troca conforme a rolagem |
| 7 | Memória empresarial | `#memoria` | A visão do recurso, marcada **em desenvolvimento**: o que existe hoje e o que ainda não existe |
| 8 | Integrações | `#integracoes` | Três colunas (disponível, em validação, planejada) e aviso de que não há parceria oficial |
| 9 | Segurança e controle | `#seguranca` | Seis mecanismos, cada um com estágio: Implementado, Em validação ou Planejado |
| 10 | Perguntas | `#perguntas` | `<details>` nativo: funciona sem JavaScript |
| 11 | Convite final | — | "Sua próxima equipe *começa aqui.*", com a equipe |
| 12 | Rodapé | — | Produto, Funcionários (`#funcionario-<id>` abre o funcionário), Suporte e Legal. Só aponta para páginas que existem |

## Fontes da verdade (nada é copiado)

- **Estágio de cada competência:** vem de `src/features/crew/capabilities.ts`, o mesmo catálogo usado pelo produto. Hoje nenhuma competência está "disponível". Ana, Carlos, Sofia e Lucas estão em validação; Júlia e Marta estão planejadas.
- **Personagens, poses e cor de identidade:** vêm de `AFTERME_CHARACTERS` (design system).
- **Textos, integrações, controles e perguntas:** ficam em `src/features/landing/content.ts`.
- **Demonstração:** usa o renderizador real das mensagens (`MessageBlocks`). Roda só no navegador e não chama o backend.

## Honestidade comercial (testada em `tests/landing.test.tsx`)

- Nenhum cliente, depoimento, métrica, preço, certificação ou parceria.
- Integrações e controles aparecem com o estágio real. "Disponível" fica vazio enquanto nada estiver liberado.
- A memória empresarial é apresentada como visão e marcada "em desenvolvimento".
- A demonstração e o cartão de memória levam o selo "ilustrativo".

## Imagens oficiais (entregues pelo fundador)

| Imagem | Onde registrar | Sem o arquivo |
|---|---|---|
| Retratos e poses de cada personagem | `public/characters/<id>/` + `AFTERME_CHARACTERS[id].assets` | Espaço reservado identificado ("Arte oficial em produção"), com a mesma proporção |
| Cor de identidade | `AFTERME_CHARACTERS[id].tone`, amostrada do figurino oficial | Neutros |
| Imagem 9:16 do carrossel | `public/characters/<id>/showcase.webp` + `assets.showcase` | Arte de corpo inteiro na moldura 9:16, ou a inicial se não houver arte, sempre com o aviso "Imagem do carrossel em produção" |
| Foto institucional da equipe (hero) | `public/brand/` + `BRAND_ASSETS.teamGroup` (`src/features/landing/brand-assets.ts`) | Fileira com as artes individuais e aviso "Foto institucional da equipe em produção" |
| Variação para o convite final | `BRAND_ASSETS.teamGroupClosing` | Usa `teamGroup` ou a fileira |
| Logotipo | `Logo`/`AftermeMark` no design system | Monograma provisório |

**Entregue até agora:**

- A foto da equipe (`public/brand/equipe.webp`, convertida de `family.png` com fundo transparente). Ela aparece no hero e no convite final.
- Artes individuais dos seis: retrato, avatar e corpo inteiro (a Ana também acenando).
- A cor de identidade dos seis, tirada do figurino: das artes individuais de Ana, Sofia e Lucas, e da foto da equipe para Carlos, Júlia e Marta.

Nenhum personagem tem a imagem 9:16 do carrossel. Nenhum personagem foi gerado ou alterado: os arquivos foram só convertidos e redimensionados.

A foto da equipe chegou com 1344 px de largura. Uma versão com cerca de 2400 px deixaria o hero nítido em telas de alta densidade.

**Imagem de compartilhamento:** é o arquivo estático `public/brand/og-afterme.png`, gerado por `npx tsx scripts/generate-og-image.tsx`, e não a rota `opengraph-image`. O proxy de sessão redireciona para `/acesso` qualquer rota que não esteja na lista pública da autenticação, mas ignora arquivos `.png`. Assim a imagem funciona sem mexer na autenticação. Em produção, defina `NEXT_PUBLIC_APP_URL` para que a URL da imagem saia absoluta e correta.

## Movimento, acessibilidade e desempenho

- A revelação ao rolar só esconde conteúdo depois que o JavaScript carrega e o que já está na tela não anima. Com `prefers-reduced-motion`, nada se move e nada gira sozinho.
- Abas seguem o padrão ARIA, com setas, Home e End. Há link "Pular para o conteúdo", um único `h1` e uma hierarquia de títulos contínua.
- Imagens via `next/image`, servidas em WebP. Só a arte da Ana no hero tem prioridade; o resto carrega sob demanda. As molduras têm proporção fixa, então não há layout shift quando as artes chegarem.
- A página `/` é estática no build. Não há dependências novas.

## Pendências fora deste escopo

- `/lista-de-espera`, `/termos` e `/privacidade` ainda usam a marca CrewOS, e a lista de espera ainda mostra os retratos do elenco antigo.
- O logotipo definitivo ainda não foi entregue.
