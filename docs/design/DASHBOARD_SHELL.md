# Afterme · Estrutura do painel (etapa 2)

> **Atualizado em 2026-12-17:** Aprovações, Atividades e Delegações foram removidas e outras páginas viraram redirecionamentos. A navegação atual está em [CHAT_FIRST_STRATEGY.md, seção 12](CHAT_FIRST_STRATEGY.md#12-limpeza-de-páginas-e-nova-configurações-2026-12-17).

**Branch:** `afterme/dashboard-shell`, empilhada sobre `afterme/base-global`.
**Escopo:** barra lateral, cabeçalho, cabeçalho de página (`PageHeader`), visão geral (`/central`), tema claro como padrão e preparação para os personagens 3D.
**Fora do escopo:** o conteúdo das demais páginas internas, a landing, o backend, as migrations e a autenticação. Nenhum deles foi alterado.

## 1. O que mudou

| Área | Antes | Agora |
|---|---|---|
| Barra lateral | 16 itens numa lista única, logotipo CrewOS, amarelo neon | Logotipo Afterme, seletor da empresa, 4 grupos por contexto, ícones Lucide, estado ativo discreto, recolhível, perfil e tema no rodapé |
| Celular | Barra inferior com 6 atalhos; os outros 10 destinos só eram alcançáveis por links dentro das páginas | Menu lateral com **todos** os destinos, aberto pelo botão do cabeçalho |
| Cabeçalho | Logotipo no celular, busca, notificações, botão amarelo | Trilha (empresa › página › detalhe), busca, notificações, "Nova delegação" em preto, aviso de modo local |
| Título de página | `PageHeader` com o estilo antigo | Mesma API, novo estilo (todas as 15 páginas que o usam herdam a mudança, sem edição) |
| Visão geral | Métricas estimadas ou fixas no código | Só contagens reais (ver seção 4) |
| Tema | Escuro para todos | Claro para novos usuários; quem já usava continua no escuro |

## 2. Navegação

Os grupos estão em `src/features/shell/navigation.ts`, a única fonte usada pela barra lateral, pela trilha e pelo título da aba.

| Grupo | Itens | Rota |
|---|---|---|
| Geral | Visão geral | `/central` |
| | Workspace | `/workspace` |
| | Aprovações (com a contagem de pendentes) | `/aprovacoes` |
| | Atividades | `/atividades` |
| Equipe | Minha equipe (com cada funcionário contratado logo abaixo) | `/equipe`, `/equipe/[id]` |
| | Delegações | `/delegacoes` |
| | Rotinas | `/rotinas` |
| | Diretor | `/diretor` |
| | Briefing | `/briefing` |
| Departamentos | Financeiro | `/financeiro` |
| | Compras | `/compras` |
| | Atendimento | `/atendimento` |
| | Comercial | `/comercial` |
| Empresa | Catálogo | `/store` |
| | Configurações | `/configuracoes` |
| | Lista de espera | `/painel/lista-de-espera` |

- **Nenhuma rota foi removida.** Os 16 destinos do menu anterior continuam. Um teste lê `src/app/(app)` e falha se alguma página ficar sem acesso pelo menu, direto ou por um item pai.
- **Rótulos renomeados:**
  - "Central" passou a "Visão geral";
  - "Crew Store" passou a "Catálogo";
  - "Crew Briefing" passou a "Briefing".

  As rotas não mudaram.
- **Redirecionamentos:** `/assinatura`, `/integracoes` e `/autonomia` continuam redirecionando como antes. Assinatura e Integrações também ficam no menu da empresa.
- **Lista de espera:** continua visível para todos, como antes. O servidor continua restringindo o acesso a administradores; a casca não decide permissão.
- **Recolher:** a preferência usa a mesma chave de antes (`crewos-sidebar-collapsed`), então quem já tinha recolhido a barra continua com ela recolhida. Recolhida, a barra mostra só ícones: o texto continua no HTML para leitores de tela e aparece como dica ao passar o mouse.

### Seletor da empresa

O seletor mostra a empresa atual, o seu papel e atalhos para Dados da empresa, Integrações, Assinatura e Operação. **Ele não oferece troca de empresa.** O backend lê a empresa ativa de um cookie, mas não existe listagem nem ação para trocar. Criar isso exigiria mudar o backend e a autorização, o que está fora desta etapa, e mostrar uma troca que não funciona seria apresentar uma capacidade futura como disponível.

## 3. Cabeçalho

- **Trilha:** empresa › página › detalhe (por exemplo, `Empresa › Minha equipe › Ana`). No celular, mostra só a página atual.
- **Título da página:** continua no `PageHeader` de cada página. O título da aba do navegador acompanha a rota (`Financeiro · Afterme`).
- **Ações:**
  - Busca global e notificações, que já existiam e só foram redesenhadas. As notificações são derivadas das aprovações pendentes e das tarefas em andamento, como antes.
  - "Nova delegação" (`/delegacoes?nova=1`).
  - O aviso "Modo local · simulado" aparece quando não há backend.
- **Menus suspensos:** fecham com Esc, devolvendo o foco ao botão, e com clique fora.

## 4. Visão geral (`/central`)

Os indicadores são calculados por `buildOverview` (`src/features/overview/overview.ts`), **só com contagens diretas dos registros carregados**:

| Indicador | Cálculo | Texto de apoio |
|---|---|---|
| Funcionários contratados | funcionários com `hired` | quantos estão com status "trabalhando" |
| Tarefas em andamento | tarefas "recebida", "planejando", "executando" ou "aguardando ferramenta" | quantas aguardam decisão |
| Aprovações pendentes | aprovações "pendente" | — |
| Tarefas concluídas | tarefas "concluída" | quantas falharam, se alguma falhou |

Abaixo dos indicadores vêm quatro listas: funcionários contratados (com status e tarefa atual), tarefas em andamento, aprovações pendentes (com risco, valor, "Revisar" e "Aprovar") e atividades recentes. Cada lista tem um estado vazio que explica o que vai aparecer ali e, quando faz sentido, oferece a próxima ação.

**Continuam:**
- o campo "O que sua equipe deve fazer?", com a mesma regra de escolha do funcionário;
- as sugestões de pedido;
- o atalho do Financeiro no modo local;
- a aprovação rápida.

**Removido, por não ser dado real:**

| Item | Motivo |
|---|---|
| Variação "+X%" das concluídas | Calculada como 18% do próprio total, sem histórico |
| "Tempo economizado" | Fórmula fixa (tarefas × performance ÷ 10) |
| "Valor protegido" | Somava valores fixos de economia do catálogo |
| Performance por departamento e "Eficiência geral: Excelente" | Valores de catálogo, com o rótulo "Excelente" fixo |
| "Próximas execuções" | Horários fixos no código ("10:30 Follow-up de leads"…) |
| "Sua equipe digital já está em movimento" | Afirmação mesmo sem nenhuma atividade |

**Sem números de exemplo na tela:** o `DemoProvider` começa com dados de exemplo (seed) e com a conta fictícia "Vitor Almeida / Construtora Alpha" até carregar os dados reais. Agora o provider expõe `ready`. Enquanto `ready` for falso, a visão geral mostra um esqueleto de carregamento, e a barra lateral e o cabeçalho não exibem nome, empresa nem contagens.

## 5. Tema

A regra fica em `resolveInitialTheme` (`src/lib/theme.ts`). O script inline do layout raiz executa essa função antes da primeira pintura.

1. **Preferência salva** (`crewos-theme`): sempre respeitada.
2. **Sem preferência, com sinais de uso anterior:** qualquer chave `crewos*` no `localStorage` ou o cookie de sessão do Supabase indicam alguém que usava o produto quando o padrão era escuro. Fica no escuro, e a escolha é gravada.
3. **Sem preferência e sem sinais:** usuário novo. Fica no claro, e a escolha é gravada.

**Por que gravar já na primeira visita:** sem isso, o cadastro cria chaves `crewos*` e, no carregamento seguinte, o usuário novo passaria a ser tratado como existente. Um teste cobre exatamente esse caso.

**Limitações:**
- **Preferência por navegador:** a escolha é guardada por navegador. Um usuário antigo que abre o produto num navegador novo, antes de fazer login, recebe o tema claro.
- **Telas públicas:** a landing não muda, porque é idêntica nos dois temas. Login e cadastro já tinham variante clara, com diferença menor que 1% entre os temas. O onboarding também já tinha a sua.

## 6. Personagens 3D

`CharacterPortrait` (`src/design-system/components/character.tsx`) é o ponto único para o retrato de um funcionário digital na nova interface. Ele aparece na barra lateral, na busca e na visão geral.

- **Elenco oficial (`AFTERME_CHARACTERS`):** Ana, Carlos, Sofia, Júlia e Lucas. O personagem é identificado pelo primeiro nome, porque os ids do backend são UUIDs.
- **Enquanto o retrato oficial não chega:** o componente mostra as iniciais num círculo com borda tracejada, a dica "Retrato oficial de Ana em produção" e o atributo `data-portrait="placeholder"`, fácil de localizar.
- **Quando os arquivos chegarem:** coloque cada um em `/public` (rosto 1:1, WebP ou AVIF, conforme o briefing em `DESIGN_SYSTEM.md`) e preencha `portrait` no registro. Todos os pontos passam a exibi-lo, sem outra mudança.
- **Nada foi gerado nem substituído.** Os retratos atuais (`/public/employees/*.png`) continuam nas páginas internas que ainda os usam.

## 7. Arquitetura e convivência com o CSS legado

```
<ThemeRoot class="am-shell">                     raiz do design system (tokens, fontes, tema "app")
  <a> Pular para o conteúdo
  <aside class="am-shell__sidebar">             barra lateral (desktop)
  <dialog class="am-shell__drawer">             menu móvel (<dialog> nativo: foco preso, Esc fecha)
  <div class="am-shell__main app-shell">        coluna de conteúdo
    <header class="am-shell-header">            trilha e ações
    <main id="conteudo" class="content">        páginas
```

- **Classes legadas mantidas de propósito:** `app-shell` e `content`. As páginas internas ainda usam 248 regras do CSS legado que dependem de `.app-shell`, entre elas 97 do tema claro. Elas passam para o design system na etapa 3.
- **Neutralização da coluna legada:** `.am-theme.am-shell .am-shell__main.app-shell` anula o grid e o fundo legados e devolve a tipografia herdada que as páginas esperavam (16px, 1.5).
- **Títulos:** os do `PageHeader` e da visão geral usam seletores com `.am-shell`, para vencer `.app-shell h1/h2`.
- **Arquivos:**
  - `src/components/shell/`: `app-shell.tsx`, `shell-sidebar.tsx`, `shell-header.tsx`, `use-popover.ts` e `shell.css`;
  - `src/features/shell/navigation.ts` e `src/features/overview/overview.ts`;
  - `src/app/(app)/central/page.tsx` e `overview.css`;
  - `src/lib/theme.ts`.
- **Removidos:** `sidebar.tsx`, `topbar.tsx` e `mobile-nav.tsx` (substituídos). O CSS deles continua no `globals.css` e sai na limpeza da etapa 6.

## 8. Acessibilidade

- **Navegação por teclado:**
  - o link "Pular para o conteúdo" é o primeiro foco da página;
  - `aria-current="page"` marca o item ativo;
  - a trilha usa `nav` com `ol`.
- **Leitores de tela:**
  - a contagem de aprovações é lida como "N pendentes";
  - a barra recolhida mantém o nome de cada link.
- **Menu móvel:** usa `<dialog>` com `showModal`, então o foco fica preso dentro dele, o Esc fecha e o foco volta ao botão.
- **Rótulos:** os botões só com ícone têm `aria-label`, e o sino anuncia a quantidade de pendências.
- **Cores:** vêm dos tokens, cujo contraste o teste do design system já verifica nos dois temas.

## 9. Pendências conhecidas

- **Visual antigo nas páginas internas:** abas, cartões, botões amarelos e textos menores que 12px continuam com o CSS legado até a etapa 3.
- **Configurações:** a aba é escolhida só na montagem da página. Estando já em `/configuracoes`, um link para outra aba (pelo menu da empresa) não troca a aba. Isso já acontecia com o link de integrações da busca antiga.
- **Nome antigo em textos:** alguns textos das páginas internas ainda dizem "CrewOS".

## 10. Validação

Ver a descrição da PR, com os resultados de typecheck, lint, testes, build e Playwright (desktop e celular, nos dois temas, navegação e acessibilidade).
