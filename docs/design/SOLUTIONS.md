# Site institucional: soluções

A expansão comercial preserva as seções e o visual da home. As áreas são apresentadas em páginas próprias, acessíveis sem login.

| Página | Funcionário |
|---|---|
| `/solucoes` | Central das seis áreas |
| `/solucoes/gestao-financeira` | Ana |
| `/solucoes/compras-e-fornecedores` | Carlos |
| `/solucoes/atendimento-ao-cliente` | Sofia |
| `/solucoes/marketing` | Júlia |
| `/solucoes/comercial-e-vendas` | Lucas |
| `/solucoes/gestao-fiscal` | Marta |

## Componentes e conteúdo

- `features/landing/solution-links.ts`: nomes e endereços compartilhados pela navegação. `homeHref` leva âncoras para a home nas páginas secundárias.
- `features/landing/solutions.ts`: conteúdo por área, com problemas, habilidades, limites, pedidos, benefícios e exemplos fictícios.
- `components/landing/site-frame.tsx`: tipografia, tema claro, cabeçalho e rodapé comerciais.
- `components/landing/solution-pages.tsx`: central, cartões, CTA e modelo de página individual.
- `components/landing/solution-demo.tsx`: demonstração editorial com alternância entre pedido e entrega. Não consulta serviços nem executa ações.
- `components/landing/solutions.css`: estilos das páginas, com escopo próprio e os tokens da landing.
- `features/landing/solution-metadata.ts`: título, descrição, canonical, Open Graph e Twitter por página.

Os personagens usam os assets existentes no design system. As habilidades citadas são conferidas contra o registro de skills: todas precisam estar implementadas. A apresentação comercial informa que o produto está em validação e descreve requisitos de IA, dados e integrações. Demonstrações usam dados fictícios identificados, sem resultados garantidos.

As seis páginas individuais são pré-renderizadas com `generateStaticParams`. Segmentos desconhecidos retornam 404. A única alteração na proteção de rotas libera `/solucoes` e seus descendentes como páginas comerciais; a aplicação e as APIs mantêm sua proteção.

A home ganha um link na seção de exemplos de pedidos, o menu Soluções e o rodapé compartilhado. O CTA do carrossel passa a falar em conhecer a equipe, acompanhando a experiência de equipe completa.

## Validação

`tests/solutions.test.tsx` cobre os vínculos com as habilidades, os assets, a navegação entre páginas, os metadados, as demonstrações e a preservação das seções da home. O arquivo faz parte de `npm test`.

Validação no navegador: as sete rotas públicas em produção, títulos e canonical, 404, proteção do chat/API, menus desktop e mobile, demonstração interativa, carregamento de personagem e largura de 390 px. Nenhuma mudança no chat ou no Afterme Engine.
