# Afterme — O trabalho continua.

Esta é a direção vigente da marca e substitui a orientação anterior de retratos humanos/cartoon. As referências primárias são os dois brandboards aprovados pelo fundador. A pesquisa complementar e o plano estão em [PLAN.md](PLAN.md).

## Conceito

Duas faixas curvas deslocadas representam a continuidade: o contexto passa para quem executa, e a decisão retorna à pessoa responsável. A interface torna esse fluxo legível sem transformar tarefas ou estados simulados em atividade real.

O símbolo vetorial está em `public/brand/afterme-symbol.svg`. As versões horizontal, inversa, monocromática e de aplicativo ficam no mesmo diretório. `AftermeMark` e `Logo` são as aplicações de interface. O favicon é `src/app/icon.svg`; o ícone PNG de aplicativo tem 512 × 512 pixels. O wordmark usa Manrope com peso forte e espaçamento compacto. Os dois SVGs horizontais têm letras convertidas em curvas e não dependem de fontes instaladas.

## Paleta e tokens

| Primitivo | Valor | Uso |
|---|---|---|
| Graphite / `--am-graphite` | #171715 | Marca, texto e superfícies escuras |
| Ivory / `--am-ivory` | #F5F3ED | Fundo institucional e do produto claro |
| Flame / `--am-flame` | #EA552E | Detalhes de continuidade, foco e acentos |
| Stone / `--am-stone` | #DAD7CF | Divisões e superfícies secundárias |

`src/design-system/tokens.css` contém a escala tonal e os tokens semânticos de superfícies, ações, foco, sucesso, atenção, erro e informação. Componentes devem consumir os semânticos, preservando a adaptação ao tema escuro. Flame usa texto Graphite nos botões preenchidos; links pequenos usam a tonalidade escura da família. O hover de marca tem uma tonalidade clara para manter contraste com o mesmo texto. Os testes calculam contraste AA nos dois temas.

`src/design-system/rebrand.css` reúne a linguagem visual institucional e a composição por superfície: marketing, autenticação e produto. Não criar uma paleta nova por página. Não usar roxo, azul ou verde como identidade de departamentos; cores semânticas continuam válidas para estados e dados.

## Tipografia e ritmo

- Manrope: wordmark, títulos, comunicação institucional e boas-vindas.
- Geist: controles, conversas, formulários e texto operacional.
- IBM Plex Mono: índices, dados técnicos e pequenas etiquetas.

As fontes são carregadas pelo `next/font`, com hospedagem local pelo Next. A escala de espaçamentos existente usa base de 4 px. Bordas finas e raios de 4–14 px; sombras discretas reservadas a camadas e demonstrações. Composições editoriais usam espaço generoso e títulos com entreletras compactas. Não aplicar esse tamanho tipográfico ao conteúdo operacional.

## Mascote institucional

Um único personagem: corpo de faixas curvas off-white, base Graphite, pequeno detalhe Flame, acabamento fosco, dois olhos mínimos e nenhuma boca. Ele representa a Afterme inteira. Nunca atribuir uma pose à identidade pessoal de Ana ou outro funcionário.

| Asset em `public/brand/mascot/` | Uso |
|---|---|
| `hero.webp` | Cena arquitetônica institucional com tablet |
| `neutral.webp` | Boas-vindas pontuais |
| `tablet.webp` | Trabalhando, para novas composições |
| `complete.webp` | Entrega ou conclusão explicitamente identificada |
| `thinking.webp` | Reflexão e planejamento ilustrativos |
| `documents.webp` | Organização de documentos ilustrativa |
| `avatar.svg` | Versão 2D para espaços pequenos |

As cinco poses isoladas preservam alpha. A cena tem 1536 × 1024; as poses foram otimizadas para 900 px de largura, com proporções reais preservadas. Cada WebP pesa menos de 80 KB. Assets foram produzidos com o `image_gen` integrado; os prompts estão em [PROMPTS.md](PROMPTS.md). Nenhuma parte dos brandboards foi recortada para uso no produto.

## Funcionários digitais

Os seis profissionais mantêm nome, personalidade, chat, permissões e especialidades. Os símbolos em `public/brand/identities/` são identidades individuais abstratas: continuidade para Ana, elos para Carlos, escuta para Sofia, convergência para Júlia, avanço para Lucas e documento protegido para Marta. Usar `CharacterPortrait` ou `characterAsset` para resolver os nomes inclusive quando o backend fornece UUIDs. Funcionários fora do catálogo usam iniciais; não reutilizar retratos antigos.

Os arquivos antigos foram preservados no disco para evitar uma exclusão desnecessária, mas deixaram de ser referenciados pelos registros visuais ativos. As APIs de componentes existentes foram mantidas para compatibilidade.

## Composições e componentes

- `HeroWorkScene`: cena institucional e entrega ilustrativa identificada.
- `ContinuityManifesto`: pausa escura com símbolo e fluxo direção/continuidade/controle.
- `EmployeeShowcase`: diretório responsivo dos seis especialistas com seus estágios reais.
- `UnifiedTeam`: comunicação da assinatura única, sem criar preço comercial novo.
- Shell: superfícies Ivory/Graphite, seleção discreta com linha Flame, identidades geométricas.
- Chat inicial: mascote pontual e sugestões existentes; conversas continuam centradas em texto, partes estruturadas, atividades e aprovações reais.
- Autenticação: formulários e ações existentes com nova moldura institucional.

## Funcionalidades preservadas

Nenhuma alteração a contratos de APIs, autenticação, banco, persistência ou integrações. Permanecem os chats por funcionário e geral, anexos onde suportados, habilidades, evidências e arquivos, revisão/aprovação, seleção de tema, configurações e integrações. O modelo comercial de equipe completa em uma assinatura foi mantido. Recursos planejados e em validação continuam identificados conforme o catálogo.

## Acessibilidade e movimento

Manter rótulos acessíveis e texto de status junto à cor. Foco visível, navegação por teclado, alvos de controles existentes e responsividade. Animações respeitam `prefers-reduced-motion`; sem JavaScript, as seções continuam visíveis. Não usar o mascote como único indicador de erro, progresso ou conclusão.
