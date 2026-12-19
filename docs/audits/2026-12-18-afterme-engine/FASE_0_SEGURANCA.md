# Fase 0 — segurança e estabilidade

Implementação limitada aos três bloqueios aprovados. Branch: `afterme/phase0-security-stability`. Monólito modular Next.js/TypeScript, Supabase/PostgreSQL e identidade visual preservados. Nenhum Afterme Runtime novo foi desenvolvido.

**Aceite técnico local concedido pelo usuário. Validação remota ainda pendente:** aguarda [staging dedicado](STAGING_FASE_0.md), obrigatório antes de produção. Por autorização posterior expressa, a Fase 1 já pode ser desenvolvida e testada localmente; ver [primeiro incremento](FASE_1_IMPLEMENTACAO_LOCAL.md). Nenhuma migration ao Supabase remoto foi aplicada.

## Correções e evidências

| Bloqueio | Proteção | Regressões |
|---|---|---|
| Viewer criava/iniciava tarefas | Matriz de papéis com negação para papel desconhecido; `requireOrganizationWrite` em tasks, events, integration actions e Gmail mock; OCR exige acesso de escrita antes de ler arquivos; engine usa a mesma matriz. | `tests/phase0-access.test.ts`: handlers reais com IO substituída; viewer recebe 403 antes de parsing, rate limit, admin client ou execução. Cookie de tenant B com usuário A não concede associação. |
| Escrita administrativa ignorava revogação | Trigger valida solicitante de nova tarefa no tenant inclusive com service role; scheduler ignora criador viewer/removido; worker consulta tarefa por ID **e organização**, valida funcionário e associação atual do criador antes de executar. | `tests/orchestration.test.ts`: viewer/removido/job de outro tenant/funcionário falham sem provider run, ferramenta, aprovação ou alteração da tarefa. SQL testa scheduler e escrita service role. |
| FK simples permitia misturar empresas | Todas as FKs escalares existentes entre tabelas com organização ganham FK composta `(organization_id, foreign_id)`; identidade de tenant é imutável; triggers validam filhos que herdam tenant e remetentes de mensagens. Delete cascade/SET NULL existentes são preservados. | `tests/db/rls-isolation.test.ts`: tenant A/B, tarefas, pais/filhos, aprovações, jobs, memória, uso, mensagens, ferramentas, briefings; bypass RLS service role também recusado; catálogo verifica ausência de FK descoberta sem cerca composta validada. |
| Cache expunha conversas de outra sessão | Cache v2 inclui IDs estáveis de usuário e organização e uma geração revogável da sessão; logout remove cache antes da action; auth boundary e storage events invalidam outras abas; escopo de bootstrap conferido com principal vindo do servidor; componentes de conversa remontam por geração. | `tests/chat-cache-security.test.ts`: conta na mesma empresa, empresa na mesma conta, logout/relogin, cache legado, outra aba, marcador corrompido e mensagem pendente. `tests/browser/phase0-session.test.mjs` exercita o produto local com contas/empresas sintéticas e resposta atrasada. |
| Resposta atrasada repovoava cache | Streams, histórico, callbacks de aprovação e mensagens pendentes conferem geração atual; requisições antigas de bootstrap são descartadas; histórico remoto vazio é autoritativo e erro remoto não recupera cache privado. | Escrita com token anterior retorna falso; E2E libera resposta SSE depois da invalidação em outra aba e verifica DOM e armazenamento. |

`viewer` mantém leitura autorizada. Owner/admin/manager/member mantêm as permissões operacionais existentes; aprovações/configurações continuam exigindo os papéis mais restritos já definidos. Conteúdo legado v1 sem autoria comprovável é descartado, sem tocar nas conversas salvas no servidor. Conversas locais antigas precisam ser reiniciadas.

## Revisão das fronteiras

- APIs de leitura usam sessão/organização e RLS; histórico e arquivos têm `private, no-store`. A conversa é privada por criador, além do tenant.
- APIs de alteração de funcionários, financeiro, recorrências, webhooks, configurações, conexões, OAuth, sincronização e aprovações já exigiam owner/admin ou owner/admin/manager. Ações operacionais sem guarda de papel receberam a proteção descrita acima. Endpoints internos mantêm segredo próprio; webhooks externos mantêm segredo por endpoint e tenant derivado do registro, nunca do payload.
- Clientes administrativos em actions/Gmail/engine só são criados depois da autorização. Worker revalida o solicitante; scheduler filtra criadores revogados. OAuth/execução de aprovação continuam com guardas mais restritas. Isolamento relacional passa a valer no banco mesmo quando RLS é ignorada.
- Supabase service role continua uma credencial administrativa de servidor. Constraints não tornam essa chave segura no navegador e não impedem um administrador de desabilitar proteções; nenhuma chave foi exposta ou alterada.

## Aplicação e reversão

1. Fazer backup e validar versão/schema do Supabase de staging (PostgreSQL 15+). Executar `supabase/preflight/202612190001_phase0_tenant_boundaries.sql` como administrador: apenas consultas, contagens e validação de referências; nenhum conteúdo de conversa é exibido.
2. Se houver inconsistências, reconciliar propriedade dos registros manualmente. A migration não exclui nem reatribui dados automaticamente e aborta inteira se encontrar referências inválidas.
3. Aplicar `supabase/migrations/202612190001_phase0_tenant_boundaries.sql` em janela controlada: criação de índices/validação de FKs adquirem locks e podem exigir tempo proporcional ao banco. Publicar junto com o código para fechar ambas as fronteiras.
4. Validar com dois tenants sintéticos em staging: viewer 403; escrita member autorizada; FK cruzada recusada com authenticated e service role; logout/troca de conta e tenant sem histórico anterior; download só pelo autor.
5. Rollback emergencial: `supabase/rollback/202612190001_phase0_tenant_boundaries.down.sql`. Restaura políticas anteriores e remove somente proteções desta migration; **reabre os bloqueios**, portanto manter escrita suspensa e restaurar a correção antes de reativar. Dados de negócio permanecem.

## Validação reproduzível

```text
npm test
npm run test:db
npm run typecheck
npm run lint
npm run build
npx playwright install chromium
npm run dev
npm run test:e2e
```

E2E: ambiente local sem Supabase, contexto de navegador novo, nenhuma chamada real de modelo ou integração. `PHASE0_BASE_URL` permite outra porta e `PLAYWRIGHT_CHROMIUM_EXECUTABLE` permite Chromium instalado. O teste usa o acesso local configurado sem imprimir o segredo. Não executar esse cenário contra tenants reais.

Resultados executados em 18/12/2026:

| Verificação | Resultado |
|---|---|
| `npm test` | **239 aprovados**, zero falhas (149 servidor/domínio e 90 interface/cache). |
| `npm run test:db` | **32 aprovados**, zero falhas; migrations completas, dois tenants, service role, preflight, rollback e reaplicação. |
| `npm run test:e2e` | **1 cenário completo aprovado** em Chromium contra o build de produção local: conta, organização, abas, SSE atrasado, logout e retorno no histórico. |
| `npm run typecheck` | Aprovado, zero erros. |
| `npm run build` | Aprovado; 77 páginas estáticas geradas. |
| `npm run lint` | Zero erros; um aviso preexistente de `window.location.assign` em `demo-provider.tsx`, no reset do MVP local. |

Logs locais: `.tmp/phase0-{tests,db,browser,typecheck,lint,build}.log`; capturas desktop/mobile em `.tmp/phase0-browser/`. O primeiro teste de navegador encontrou um worker de desenvolvimento encerrado pelo Windows; foi repetido com sucesso contra `next start` após build limpo. A dependência Playwright foi adicionada somente para testes. Nenhuma integração externa foi acionada.

## Limites e riscos remanescentes

- Nenhuma migration foi aplicada ao Supabase remoto. PGlite executa PostgreSQL e RLS reais com shim de Auth/Storage, sem PostgREST/GoTrue/Realtime; não substitui smoke e concorrência em staging.
- E2E local valida o produto e cache com contas sintéticas. O fluxo Supabase Auth com duas contas reais ainda exige ambiente de staging. Testes de API usam handlers reais com IO substituída, sem chamada externa.
- Revogação é verificada ao criar/agendar/iniciar trabalho; cancelamento de efeito externo já iniciado e reconciliação durável pertencem às próximas fases. Jobs já criados por usuários agora sem permissão falham fechados, sem execução; precisam de nova solicitação autorizada.
- Resultado remoto vazio descarta mensagens locais daquela conversa. Cache v1 é removido intencionalmente por não conter identidade confiável.
- Alterações futuras de schema precisam manter FKs compostas e regras de tenant; a migration cobre as relações existentes, não cria automaticamente constraints para futuras tabelas.
- Runtime durável, idempotência completa de efeitos, colaboração por eventos, memória com ACL/retencão e Ana operacional permanecem no roadmap; esta entrega não afirma que esses recursos já estão prontos.
