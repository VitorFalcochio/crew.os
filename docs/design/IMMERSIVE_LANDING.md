# Composições imersivas da home

As seções `#pedidos`, `#integracoes` e `#beneficios` evoluem no próprio lugar. As demais seções, a navegação institucional e o acesso antecipado permanecem.

## Pedidos: bento de casos de uso

`UseCaseBento` apresenta os seis personagens, com tamanhos variados de cartão, cores do figurino registradas no design system, pedidos em linguagem natural e exemplos de resultados. Os dados ilustrativos são reutilizados das páginas de soluções. Os cartões mostram o estágio da competência específica, consultado no catálogo comercial, e os requisitos relevantes. Não geram arquivos nem executam tarefas.

## Integrações: prévia da aplicação web

`ImmersiveIntegrations` combina fundo grafite, títulos amplos e uma representação da tela de Configurações da Afterme em moldura desktop. No celular, a composição se adapta como página web responsiva. As abas permitem explorar Google Workspace, Conta Azul e conexões planejadas; nenhuma conta é conectada.

Os logotipos preservam os arquivos oficiais de [Google Workspace](https://workspace.google.com/) e [Conta Azul](https://contaazul.com/), servidos localmente. URLs dos arquivos e data de obtenção estão em `public/brand/integrations/SOURCES.md`. Uso identificador das ferramentas, sem alegação de parceria. O estágio de cada conexão vem de `INTEGRATIONS`.

## Benefícios: equipe em um escritório ilustrado

`CinematicTeam` usa a cena exclusiva registrada em `BRAND_ASSETS.teamOffice`, produzida com a equipe original como referência. Os benefícios aparecem abaixo da cena.

O ponto de substituição `BRAND_ASSETS.teamOffice` mantém dimensões e texto alternativo explícitos. A produção de assets e a revisão posterior da direção visual estão documentadas em [ART_DIRECTION.md](ART_DIRECTION.md).

## Movimento e desempenho

Os assets usam `next/image` com dimensões e `sizes`; as imagens abaixo da dobra carregam sob demanda. Logos SVG são servidos localmente, sem dependências de terceiros na visita. A entrada ao rolar reaproveita `LandingMotion`; os cartões têm apenas movimentos discretos no hover. `prefers-reduced-motion` desativa as entradas e as transições dos cartões.

## Verificação

- Testes: `tests/immersive-landing.test.tsx`, além das regressões da home, soluções e design system.
- Navegador: imagens, abas, estágios, seis casos e ausência de overflow em 360, 390, 768, 1024 e 1440 px.
- Movimento reduzido e animação de entrada conferidos separadamente.
- Sem alterações na aplicação interna ou no motor de IA.
