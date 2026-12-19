> Identidade visual vigente: [Afterme — continuidade](rebranding/IDENTITY.md). As orientações visuais abaixo sobre retratos individuais e paleta anterior foram substituídas pelo rebranding.

# Direção de arte e produção de assets — Afterme

## Resultado

A home passa a apresentar trabalho com dono: Ana conferindo documentos, Carlos comparando propostas, Júlia planejando conteúdo e a equipe colaborando em uma cena empresarial. As interfaces permanecem em React; os assets não contêm textos ou telas gerados.

## Auditoria do acervo

O inventário completo, com dimensões, formato, alpha e tamanho dos 58 arquivos de imagem atuais, está em [art-assets-inventory.json](art-assets-inventory.json). Antes da produção havia 54 arquivos:

- 17 originais em `public/newemployers`: retratos, poses estáticas e a equipe reunida; apenas a imagem da equipe tinha transparência.
- 19 derivados oficiais em `public/characters`: avatar, retrato e corpo inteiro de seis funcionários, mais o aceno da Ana.
- 4 imagens institucionais em `public/brand`: equipe, Lucas de braços cruzados, Sofia com tablet e imagem de compartilhamento.
- 4 logotipos oficiais de integrações, preservados.
- 7 retratos legados em `public/employees` e 3 imagens da identidade CrewOS, mantidos no disco e excluídos da direção visual da landing.

Os retratos oficiais resolvem identificação e elenco. Faltavam poses em atividade, ambientes de trabalho e recortes transparentes para integrar as composições sem retângulos de fundo. Foram produzidos somente os quatro assets necessários para essas lacunas.

## Assets produzidos

Modo: ferramenta integrada `image_gen`, com referências locais obrigatórias. Os PNGs originais gerados foram preservados no diretório de geração da ferramenta; os derivados utilizados no site estão no projeto em WebP.

| Asset e arquivo | Dimensões | Transparência | Tamanho | Finalidade |
|---|---|---|---|---|
| `public/brand/scenes/equipe-escritorio-luz-quente.webp` | 1672 × 941 | Não | 239.018 bytes | Cena cinematográfica: seis personagens trabalhando em escritório com luz de fim de tarde |
| `public/brand/actions/ana-analisando-documentos.webp` | 1448 × 1086 | Sim | 193.048 bytes | Abertura: Ana em sua mesa, com documentos, pasta, calculadora e computador |
| `public/brand/actions/carlos-comparando-propostas.webp` | 1448 × 1086 | Sim | 200.050 bytes | Rotina: Carlos compara propostas com sua prancheta e uma bancada de trabalho |
| `public/brand/actions/julia-planejando-campanha.webp` | 1448 × 1086 | Sim | 208.936 bytes | Bento de marketing: Júlia organiza uma campanha em um cavalete |

Total: **841.052 bytes, cerca de 821 KiB**. Compressão WebP com qualidade 88 e alpha preservado. As imagens usam dimensões explícitas, `sizes` responsivo e carregamento sob demanda, exceto a cena principal da abertura.

Referências: a equipe original para a cena ampla; retrato e corpo inteiro oficiais de Ana, Carlos e Júlia para cada pose. Foram conferidos rostos, penteados, roupas, acessórios, cores e estilo 3D. Os documentos e painéis ficam em branco para receber conteúdo do frontend.

Os prompts completos, com as referências e parâmetros efetivamente utilizados, estão em [art-direction-prompts.json](art-direction-prompts.json). O registro utiliza caminhos relativos ao projeto.

## Revisão por seção

| Seção | Direção implementada e revisão |
|---|---|
| Cabeçalho | Navegação institucional preservada, logo Afterme e menu móvel funcional |
| Abertura | Cena transparente da Ana em atividade, trilha de atividades e relatório com renderizadores reais do produto |
| Faixa de integrações | Nomes e estágios reais do catálogo; sem alegar integrações prontas |
| Apresentação da equipe | Assinatura editorial com nomes, retratos e especialidades, substituindo os indicadores com ícones |
| Rotina empresarial | Bancada do Carlos e sequência contexto → organização → decisão, sem grade genérica de recursos |
| Galeria | Retratos oficiais em molduras próprias; removidos os avisos de imagens futuras e as iniciais provisórias |
| Pedidos | Seis resultados diferentes: livro-caixa, comparação, triagem, pauta, funil e documento para conferência |
| Como funciona | Demonstração interativa existente, construída com componentes reais, e etapas em sequência |
| Integrações | Composição grafite e aplicação web responsiva; abas de prévia, sem realizar conexões |
| Memória | Dossiê empresarial editorial, com perfil atual e memória persistente claramente em desenvolvimento |
| Segurança | Interface real de aprovação como ponto focal; controles em um registro de linhas com estágios |
| Benefícios | Cena exclusiva de colaboração da equipe, substituindo o escritório construído em CSS |
| Convite final | Composição tipográfica ampla em Ember, com CTA funcional para acesso antecipado |
| Perguntas | Acordeões nativos e conteúdo específico da Afterme, mantendo leitura e navegação por teclado |
| Rodapé | Links institucionais, soluções e identidade da marca preservados |

Os assets explicam atividades. Não foram criados objetos isolados adicionais porque mesa, pastas, documentos e cavalete já compõem as cenas necessárias. Não há fotografias de banco, mascotes externos ou interfaces rasterizadas pela IA.

## Interface e limites

`ProductMessageBlocks` reutiliza `MessageBlocks` em uma fronteira cliente, com ações ausentes nas provas somente leitura. `MessageParts` é reutilizado na comparação e na triagem; `ActivityTrail` mostra o exemplo de atividades. A demonstração existente permite explorar cenários locais. Nenhum desses exemplos chama rotas de negócio ou utiliza dados de uma empresa real.

Cada caso mantém o estágio da competência no catálogo. Integrações e memória têm seus limites explícitos. A produção visual não altera o chat, o motor de IA ou as políticas da aplicação.

## Validação e revisão visual

- Build de produção e lint dos arquivos alterados aprovados.
- Suíte completa: 137 testes de servidor e 82 testes de interface, total de **219 aprovados**.
- Inspeção visual das 13 áreas de conteúdo em desktop e celular, além do cabeçalho e da faixa de integrações.
- Sem overflow horizontal em 360, 390, 768, 1024 e 1440 px.
- Galeria, trilha de atividades, cenários da demonstração e abas de integrações conferidos.
- Movimento reduzido e entrada suave ao rolar verificados separadamente.
- Console sem erros JavaScript; nenhuma requisição a rotas de negócio durante a navegação pela landing.

Pranchas de revisão: [desktop](review/art-direction-desktop.jpg) e [celular](review/art-direction-mobile.jpg).
