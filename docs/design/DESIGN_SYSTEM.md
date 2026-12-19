> Identidade visual vigente: [Afterme — continuidade](rebranding/IDENTITY.md). As orientações visuais abaixo sobre retratos individuais e paleta anterior foram substituídas pelo rebranding.

# Afterme — Design System

> **Afterme** · *O trabalho continua.*
> Plataforma SaaS de funcionários digitais com inteligência artificial.

**Status:** v0.1. Inclui tokens, componentes fundamentais e a vitrine em `/design-system` (só em desenvolvimento). As seis decisões foram aprovadas em 16/12/2026. A etapa 1 do plano de adoção, a base global, está feita; as demais seguem a [seção 9](#9-plano-de-adoção).

---

## 1. Diagnóstico do frontend atual

Medições feitas no código em 16/12/2026 (15 arquivos CSS, 55 componentes TSX):

| Problema | Medida | Efeito |
|---|---|---|
| Sem tokens de cor | **531** cores hexadecimais distintas e **151** `rgb/rgba` soltos; só **12** variáveis de cor (`--bg`, `--accent`...) | Cada tela tem sua própria paleta; mudar a marca exige editar centenas de linhas |
| Texto pequeno demais | **710 de 893** `font-size` em px estão **abaixo de 12px**; mínimo de **5px**. São **63** tamanhos diferentes | Leitura difícil, falha de acessibilidade, hierarquia confusa |
| Raios, sombras e pesos | **27** raios, **69** sombras e **15** pesos de fonte distintos (inclui 540, 650, 680, 750, 850) | Aparência inconsistente entre telas |
| CSS global compilado no repositório | `globals.css` tem 116 KB de saída minificada do Tailwind (sem `@import "tailwindcss"`) | Impossível manter; o Tailwind instalado praticamente não é usado no código-fonte |
| Sobrescritas | **37** `!important`; tema claro feito por sobrescrita (`html[data-theme="light"] ...`), com a barra lateral continuando escura | O "tema claro" não é claro de fato |
| Poucos componentes | `src/components/ui` tem só `Button`, `StatusPill`, `Avatar` e `EmptyState`. O resto é classe global repetida (`field` 69×, `input` 53×, `card` 40×, `data-table` 12×) e **45** `style={{…}}` inline | Sem uma API comum, cada tela reimplementa |
| `StatusPill` adivinha o tom | Usa `status.includes("conclu")` etc.; status desconhecido vira "info" | Risco de exibir estado errado |
| Retratos dos funcionários | 7 PNG fotorrealistas, fundo escuro com luz roxa e amarela, **13 MB** no total (≈1,8 MB cada) | Não combinam com interface clara nem com o estilo 3D pedido; pesados |
| Efeito global | `MotionSystem` desenha um brilho amarelo seguindo o cursor sobre todas as páginas | Conflita com a nova direção (sem neon) |

**O que reaproveitar:**

- Os padrões de uso, que viraram componentes: campo com rótulo, card, tabela de dados, pílula de status, avatar com status e estado vazio.
- A estrutura de navegação, com grupos Empresa, Equipe e Operação.
- O catálogo de funcionários: Ana, Carlos, Sofia, Júlia e Lucas.
- `lucide-react` para ícones.
- `clsx` e `class-variance-authority`, já instalados.

## 2. Direção visual

**Personalidade:**

- Competente, calma e humana.
- Um time de confiança que continua o trabalho quando você sai, e não um "robô de IA".

| Princípio | Na prática |
|---|---|
| **Minimalismo premium** | Poucos elementos, muito espaço, bordas finas, sombras quase imperceptíveis |
| **Clara por padrão** | Papel quente (`#F7F7F5`) e tinta (`#1A1A18`). O tema escuro é uma alternativa, não a identidade |
| **Tinta conduz, marca pontua** | A ação principal é preta. A cor Ember aparece em menos de 5% da tela: foco, destaque de marca, CTA do site |
| **Hierarquia por tipografia** | Tamanho, peso e cor do texto organizam a tela, não caixas coloridas |
| **Honestidade** | Sem números inventados. Estados vazios dizem o que fazer. Simulação é identificada como tal |
| **Humano** | Funcionários apresentados como pessoas de um time, com nome, papel e rosto |

**Evitar:**

- Gradientes roxo e azul.
- Neon, inclusive o amarelo-ácido atual (`#EFFF3D`).
- Glow e glassmorphism.
- Robôs, cérebros e circuitos.
- Ícones de "brilho mágico" como identidade.
- Texto abaixo de 12px.

### Referências (conceituais, sem copiar interfaces)

| Referência | O que tomamos |
|---|---|
| Attio | Sofisticação: tipografia precisa, contraste contido, superfícies brancas |
| Linear | Navegação lateral agrupada, densidade organizada, atalhos, item ativo discreto |
| Marblism | Funcionários apresentados como um time, com nome, função e personagem |
| Sintra AI | Humanização: personagens com personalidade, tom acolhedor |
| Ramp | Clareza operacional e financeira: tabelas legíveis, números alinhados, status inequívocos |

## 3. Arquitetura

```
src/design-system/
  tokens.css        fonte única dos tokens (primitivos + semânticos claro/escuro)
  components.css    estilos dos componentes (prefixo am-, só tokens semânticos)
  tokens.ts         catálogo de nomes/usos para a vitrine (sem valores)
  fonts.ts          Geist, Geist Mono, Instrument Serif (next/font)
  theme-root.tsx    <ThemeRoot>: ativa tokens, fontes e tema na subárvore
  components/       button, field, card, table, badge, modal, tabs, navigation, identity
  index.ts          exportações públicas
src/app/design-system/   vitrine, somente em desenvolvimento (404 em produção)
tests/design-system.test.tsx
```

**Regras:**

1. **Três camadas:**
   - Primitivos (`--am-color-ember-600`).
   - Semânticos (`--am-brand`).
   - Componentes, que **só usam semânticos**.

   Trocar o tema ou ajustar a marca mexe só nos semânticos.
2. **Escopo isolado:**
   - Tudo vive sob `.am-theme`, com classes `am-`. Fora de um `<ThemeRoot>`, nada muda.
   - Um teste falha se algum seletor sair desse escopo.
   - As fontes são definidas no `<html>` pelo layout raiz; o `<body>` usa Geist.
3. **Tema:** o `ThemeRoot` segue, por padrão (`theme="app"`), o seletor claro/escuro do produto: o mesmo atributo `<html data-theme>` gravado pelo script inicial e pelo `ThemeToggle`. `theme="light"` ou `theme="dark"` fixam o tema, como na vitrine.
4. **CSS puro com custom properties:** sem dependência nova. Combina com o código atual, que usa classes globais e CSS Modules. Os tokens ficam acessíveis a qualquer abordagem futura, inclusive Tailwind via `@theme`.
5. **Acessibilidade embutida:** a API impede os erros comuns.
   - `IconButton` exige `label`.
   - `Field` liga rótulo, ajuda e erro.
   - `Modal` usa o `<dialog>` nativo.
   - `Tabs` segue o padrão WAI-ARIA.

**Uso:**

```tsx
import { ThemeRoot, Button, Field, Input } from "@/design-system";

<ThemeRoot>
  <Field label="Nome da empresa" required hint="Aparece nos documentos.">
    <Input />
  </Field>
  <Button>Salvar</Button>
</ThemeRoot>
```

## 4. Tokens

Os valores vivem em [`tokens.css`](../../src/design-system/tokens.css); veja a vitrine para a lista completa com os valores reais.

### Cor

| Papel | Claro | Escuro | Uso |
|---|---|---|---|
| `--am-bg` | `#F7F7F5` | `#111110` | Fundo do painel |
| `--am-bg-marketing` | `#FFFFFF` | `#111110` | Fundo do site |
| `--am-surface` | `#FFFFFF` | `#181817` | Cards, tabelas, modais |
| `--am-text` | `#1A1A18` | `#F2F2EF` | Texto principal (16:1) |
| `--am-text-secondary` | `#5A5A55` | `#B3B3AC` | Descrições (≥ 6:1) |
| `--am-text-tertiary` | `#6E6E68` | `#929289` | Rótulos discretos e placeholders (≥ 4,7:1) |
| `--am-border` | `#E0E0DB` | `#2B2B28` | Contorno de cards |
| `--am-border-control` | `#8F8F89` | `#6A6A64` | Contorno de campos (≥ 3:1, WCAG 1.4.11) |
| `--am-primary` | `#1A1A18` | `#F2F2EF` | Ação principal |
| `--am-brand` | `#C2461A` | `#F27A47` | **Ember**, a cor da marca |
| `--am-focus-ring` | `#E25A22` | `#F27A47` | Anel de foco (≥ 3:1) |
| Status | verde `#1B6B44`, âmbar `#87500A`, vermelho `#A32A22`, azul `#2550B5` | tons claros correspondentes | Texto sobre fundo suave (≥ 5,9:1) |

**Por que Ember:**

- É quente, como um fim de tarde: o "depois" de *after*, o trabalho que continua quando você sai.
- Destaca-se sem neon e se afasta do roxo e azul genéricos de produtos de IA.
- O tom 600 tem 5:1 com texto branco.

### Tipografia

| Família | Uso |
|---|---|
| **Geist** | Toda a interface. Neutra e precisa, boa em tamanhos pequenos |
| **Instrument Serif** | Só em títulos de destaque do site comercial e no slogan. É o toque humano e editorial |
| **Geist Mono** | IDs, códigos, valores técnicos |

**Escala, com tamanho mínimo de 12px:**

| Token | Tamanho / altura de linha | Uso |
|---|---|---|
| `xs` | 12/16 | Legendas |
| `sm` | 13/20 | Botões, rótulos, navegação |
| `base` | 14/22 | Corpo do painel |
| `md` | 16/24 | Corpo do site |
| `lg` | 18/28 | Títulos de card e modal |
| `xl` | 20/28 | — |
| `2xl` | 24/32 | — |
| `3xl` | 30/38 | — |
| `4xl` | 38/44 | H1 do painel |
| `5xl` | 48/54 | — |
| `6xl` | 60/64 | — |
| `7xl` | 76/78 | Display do site |

**Pesos:** apenas 400, 500 e 600.

**Tracking:** negativo nos tamanhos grandes (−0,022em a −0,032em).

### Espaço, bordas, sombras, movimento

- **Espaço:** base de 4px. Passos: 2, 4, 6, 8, 10, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96 e 128px.
- **Raio:**

  | Token | Valor | Uso |
  |---|---|---|
  | `xs` | 4 | Checkbox |
  | `sm` | 6 | Botão pequeno |
  | `md` | 8 | Controles |
  | `lg` | 12 | Cards e tabelas |
  | `xl` | 16 | Modais |
  | `2xl` | 24 | — |
  | `full` | — | Badges e avatares |

- **Sombras:** `xs`, `sm`, `md`, `lg` e `overlay`. São quentes e de baixa opacidade. No tema escuro, a separação vem de um anel de 1px.
- **Controles:** alturas de 32, 36 e 44px. 44px é o alvo de toque no mobile e no site.
- **Movimento:** 120, 200 e 320ms, com `cubic-bezier(.2,0,0,1)`. Com `prefers-reduced-motion`, a duração vai a 0.

## 5. Componentes

| Componente | Variantes e API | Regras |
|---|---|---|
| `Button` | `primary` (tinta), `brand`, `secondary`, `ghost`, `danger`; tamanhos `sm`, `md`, `lg`; `loading`, `leadingIcon`, `trailingIcon`, `block` | Um primário por área. `brand` só no site e em momentos de marca. `type="button"` por padrão. Para links, use `buttonClassName()` |
| `IconButton` | `label` obrigatório | O nome acessível também vira tooltip |
| `Field` | `label`, `hint`, `error`, `required`, `optional` | Gera `id`, `htmlFor`, `aria-describedby` e `aria-invalid`. O erro usa `role="alert"` e diz como resolver |
| `Input`, `Select`, `Textarea`, `Checkbox` | `controlSize`, `invalid`, `leadingIcon` | Contorno de 3:1. Foco com anel de 3px |
| `Card` (+ `CardHeader`, `CardBody`, `CardFooter`) | `default`, `flat`, `sunken`; `interactive` | Título em `h3` por padrão (configurável) |
| `Table` (+ `TableHeaderCell`, `TableCell`, `TableEmpty`) | `caption`, `hover`, `compact`, `maxHeight`; célula `numeric`; cabeçalho `sort` + `onSort` | `scope="col"`, `aria-sort`, cabeçalho fixo, números tabulares à direita. Vazia, a tabela orienta e nunca mostra números fictícios |
| `Badge` / `StatusBadge` | Tons `neutral`, `brand`, `success`, `warning`, `danger`, `info`; `outline`, `dot`, `icon` | `StatusBadge` mapeia **exatamente** os enums do banco (`task_status`, `approval_status`, `employee_status`). Status desconhecido fica neutro, nunca verde |
| `Modal` | `sm`, `md`, `lg`; `footer`, `dismissible` | Usa `<dialog>` nativo: foco preso, `Esc` e retorno do foco. `dismissible={false}` em formulários com dados não salvos |
| `Tabs` | Controlado ou não; `count` | Setas, Home e End; `tabindex` móvel |
| `SideNav` | Seções com rótulo; `count` só com dado real | Item ativo com `aria-current="page"`, marcado por superfície e não por cor forte |
| `Breadcrumbs`, `SiteHeader` | — | `SiteHeader` é o cabeçalho do site comercial: fixo, translúcido, links ocultos no mobile |
| `Avatar` | `xs` a `xl`; `circle` ou `square`; `status` | O status é anunciado no `aria-label`. Sem retrato, mostra as iniciais |
| `EmptyState`, `Logo`, `AftermeMark` | — | A marca é **provisória** |

## 6. Marca

- **Logotipo provisório:** palavra "afterme" em Geist semibold, com tracking negativo, mais um monograma.
- **Monograma:** quadrado arredondado em tinta, com um "a" cujo arco segue além do círculo e termina num ponto Ember. A ideia é continuidade.
- **Logotipo definitivo:** deve ser desenhado por um designer de marca. O monograma atual serve para validar a direção.

**Slogan:** *O trabalho continua.* Em Instrument Serif, com "continua." em itálico Ember no site.

**Tom de voz:**

- Segunda pessoa e frases curtas.
- Verbos de ação ("Delegar tarefa", "Pedir cotação").
- Nunca promete o que o produto ainda não faz.

## 7. Personagens: direção de arte (a produzir)

### Como entregar as imagens oficiais

O elenco fica em `src/design-system/components/character.tsx` (`AFTERME_CHARACTERS`): Ana (Financeiro), Lucas (Comercial), Sofia (Atendimento), Carlos (Compras), Júlia (Marketing) e Marta (Fiscal e tributário). Cada personagem aceita quatro poses:

| Pose | Arquivo | Onde aparece |
|---|---|---|
| `avatar` | `public/characters/<id>/avatar.webp` (1:1) | sidebar, topo da conversa, listas |
| `portrait` | `public/characters/<id>/portrait.webp` (1:1) | painel de contexto, perfil |
| `fullBody` | `public/characters/<id>/full-body.webp` | contratação |
| `waving` | `public/characters/<id>/waving.webp` | reservado (a Nova conversa fica sem figura, por decisão de design) |

Para ativar: copie o arquivo e registre o caminho em `assets` (por exemplo `assets: { avatar: characterAssetPath("ana", "avatar") }`). Sem arquivo, avatar e retrato mostram um espaço reservado identificado e as figuras simplesmente não aparecem. Nenhuma imagem deve ser gerada ou alterada pelo código.

**Entregues:** Ana, nas quatro poses. Os arquivos vieram das três imagens oficiais (retrato, corpo inteiro e acenando), só convertidos para WebP e redimensionados (retrato 512×512, corpo inteiro e aceno com 960 px de altura). O `avatar` é um recorte do rosto do próprio retrato (192×192), para ficar legível em tamanhos pequenos. Sofia e Lucas chegaram depois (retrato, avatar e corpo inteiro, com o mesmo tratamento). Carlos, Júlia e Marta completaram o elenco com as mesmas três poses. A pose `showcase` (9:16, `showcase.webp`) é a imagem do carrossel do site e ainda não foi entregue para ninguém.

**Cor de identidade (`tone`).** Cada personagem pode ter uma cor tirada do figurino oficial: `solid` (a roupa), `soft` (fundo claro) e `text` (legível sobre fundo claro). Ela só é registrada quando a arte chega, por amostragem da própria imagem. A da Ana vem do suéter verde (`#266F44`). Sem `tone`, as telas usam neutros: a cor nunca é inventada. O site comercial usa a cor no explorador de funcionários (ver `docs/design/LANDING_PAGE.md`).

**Os retratos atuais não atendem à direção** e devem ser substituídos. Eles são fotorrealistas, com fundo preto e luz roxa e amarela. **Nenhuma imagem nova foi gerada nesta etapa.** A vitrine mostra espaços reservados, marcados como "a produzir".

**Briefing para ilustração:**

- **Estilo:** personagens humanos em animação 3D cinematográfica, na linha de longas de animação contemporâneos: proporções levemente estilizadas, pele com subsurface, olhar expressivo. Não fotorrealista, nem cartoon infantil.
- **Elenco:** um personagem por funcionário do catálogo (Ana/Financeiro, Carlos/Compras, Sofia/Atendimento, Júlia/Marketing, Lucas/Comercial, e os que vierem). O elenco deve ter diversidade real de idade, etnia e tipo físico.
- **Figurino:** roupa de trabalho contemporânea e casual-profissional, coerente com a área, numa paleta de neutros quentes. Ember só como detalhe.
- **Luz e fundo:** luz suave de janela, quente, com fundo claro neutro (`#EFEFEC`) ou recortado (PNG/WebP com transparência). **Sem fundo preto, roxo ou neon.**
- **Enquadramentos:**
  1. Busto 4:5, para cards e o site.
  2. Rosto 1:1, para avatar, legível a partir de 24px.
  3. Corpo inteiro em situação de trabalho, para seções do site.
- **Entrega:** WebP/AVIF de até 200 KB cada (os atuais têm ≈1,8 MB), em 2 resoluções, mais o arquivo-fonte.
- **Consistência:** a mesma câmera, lente e luz para todo o elenco, para que eles se reconheçam como um time.

## 8. Acessibilidade e qualidade (verificadas)

| Garantia | Como é verificada |
|---|---|
| Texto ≥ 4,5:1 e elementos de interface ≥ 3:1, nos dois temas | `tests/design-system.test.tsx` calcula o contraste WCAG a partir do `tokens.css`, compondo as cores translúcidas |
| Tema escuro completo | O teste exige que cada token semântico de cor do tema claro exista no escuro |
| Nenhum texto abaixo de 12px | Teste sobre a escala e o CSS, mais uma varredura com Playwright na vitrine (0 ocorrências) |
| Escopo isolado | Teste falha se algum seletor sair de `.am-*` |
| Marcação acessível | Testes de `Field`, `IconButton`, `Table`, `Button` e `StatusBadge` |
| Teclado | Verificado na vitrine com Playwright: o foco entra no modal, o `Esc` fecha e devolve o foco, as setas trocam de aba |
| Nenhuma tela existente mudou | Comparação pixel a pixel `main` × branch: 22 telas × 2 viewports, 0 px de diferença |
| Vitrine fora de produção | `next start` em `/design-system` responde 404 |

**Mutações conferidas:** piorar `--am-text-tertiary` ou incluir um seletor global faz os testes falharem.

## 9. Plano de adoção

Cada passo é uma PR separada, com comparação visual antes e depois.

1. **Base global (feita, branch `afterme/base-global`):**
   - `globals.css` voltou a ser fonte legível: a fonte do commit `870a4fc` (a última antes da troca pela saída compilada), formatada, com as duas remoções que o `9a218fc` tinha feito. Comparação com a versão anterior: 44 telas por tema, claro e escuro, idênticas, salvo ruído de suavização de até 18 px.
   - Sora trocada por Geist em todo o produto.
   - Brilho de cursor removido do `MotionSystem`; as animações de entrada ficaram.
   - `ThemeRoot` passou a seguir o toggle claro/escuro existente (`theme="app"`).
   - **Ajustes em relação ao plano:**
     - O `ThemeRoot` não envolve o layout raiz. A classe `.am-theme` pinta fundo e cor de texto e cobriria as telas antigas; cada área recebe o seu `ThemeRoot` ao ser migrada.
     - O tema padrão continua escuro. O tema claro atual tem defeitos visíveis (faixa de métricas escura sobre fundo claro, data quase ilegível na Central); a troca do padrão para claro vai junto com a etapa 2.
2. **Painel, casca:** barra lateral (`SideNav`), topo e `PageHeader`, e o tema claro como padrão. Mudança visual grande; validar primeiro com usuários internos.
3. **Primitivos:** trocar `button`, `field`/`input`, `card`, `data-table` e `status-pill` pelos componentes, tela por tela, começando por Aprovações, Financeiro e Equipe.
4. **Site comercial e autenticação:** landing, lista de espera, login e cadastro com a nova marca.
5. **Retratos:** substituir pelos personagens 3D quando forem produzidos.
6. **Limpeza:** remover CSS legado, `!important` e estilos inline; adicionar um lint que proíba cor literal fora de `tokens.css`.

**Decisões aprovadas em 16/12/2026:**

1. A cor Ember (`#C2461A`) como cor da marca.
2. Geist + Instrument Serif como tipografia.
3. Tinta como ação principal, e não a cor da marca.
4. O monograma provisório, ou a contratação do logotipo definitivo.
5. O tema escuro mantido como opção do usuário.
6. A produção dos personagens 3D.
