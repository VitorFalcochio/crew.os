# Verificações e limites da auditoria

Executadas em 18/12/2026, na árvore local da branch `afterme/rebranding-continuidade`. O relógio UTC já estava em 19/12 ao concluir; a data local usada é America/Sao_Paulo.

## Resultados

| Verificação | Resultado observado | O que comprova / não comprova |
|---|---|---|
| `npm.cmd run typecheck` | exit 0 | Tipagem atual passa. Não valida payload de fornecedor real. |
| `npm.cmd run lint` | exit 0, zero erros, um warning | Aviso preexistente em `features/demo/demo-provider.tsx:529`, uso de `window.location.assign` para navegação interna. |
| `npm.cmd test` | 137 + 82 = **219 testes aprovados**, zero falhas | Unidades, contratos, finanças, providers falsos, UI, navegação e garantias comerciais. Não faz homologação externa. |
| `npm.cmd run test:db` | **25 testes aprovados**, zero falhas, aproximadamente 50 s | Aplica migrations em PGlite, RLS, RPCs, seed e rollbacks locais. |
| `npm.cmd run build` | exit 0, Next 16.5.2; 77/77 páginas estáticas | Build com TypeScript e geração de páginas aprovado; sem deploy. Compilação ~2,7 s e TypeScript ~6,5 s nesta execução, não benchmark/SLO. |
| `npm.cmd audit --json` | exit 0, **0 advisories** em todas as severidades | Auditoria do grafo de dependências do projeto. Metadata reportou 547 dependências; isso não significa 547 dependências diretas. Não analisa lógica da aplicação. |
| Provas adicionais isoladas | Três resultados positivos descritos abaixo | Exercitam falhas fora das expectativas existentes da suíte; não corrigem nem certificam o produto. |

Ambiente local: Node **26.13.1**, npm **11.20.0**. CI versiona Node **22** e executa audit, typecheck, lint, testes, testes de banco e build. Não foi executado CI remoto nesta auditoria. Alinhar o runtime faz parte do plano.

Os logs brutos desta sessão ficaram em `.tmp/audit-{typecheck,lint,tests,db,build}.log`, `.tmp/audit-dependencies.json` e `.tmp/audit-probes.log`. `.tmp` é temporário e ignorado no Git; as evidências persistentes estão resumidas aqui. Nenhum valor de `.env.local`, token ou conteúdo de cliente foi incluído no relatório.

## Provas adicionais

As provas de banco usaram `createMigratedDatabase` e `asUser` do harness existente, com **banco exclusivamente em memória** e dados `@audit.test`. Criaram apenas usuários, organizações e funcionários sintéticos. Ao terminar, fecharam o banco efêmero. Não houve conexão ao Supabase remoto.

Saída literal:

```json
{"inMemoryOnly":true,"viewerCanInsertTask":true}
{"inMemoryOnly":true,"ownTenantTaskAcceptsOtherTenantEmployee":true}
{"emptyServerRetainsLocalMessages":true}
```

### Papel viewer

Depois de aplicar todas as 11 migrations e registrar um usuário `viewer` na organização A, uma inserção de tarefa como `authenticated` e com `auth.uid()` desse usuário retornou uma linha. O funcionário era da própria A. Confirma A01 sem depender da camada HTTP.

### Integridade entre tenants

Depois de criar B e um funcionário de B, repetiu-se a inserção de uma tarefa de A referenciando o funcionário de B. O usuário viewer não recebeu associação a B. A inserção retornou uma linha. Confirma A02 como falha de integridade referencial multi-tenant; **não** comprova leitura, modificação ou execução de dados de B por esse usuário.

### Cache de conversa

Foi chamada a função atual com uma mensagem sintética:

```ts
mergeServerHistory([], [
  { id: "synthetic", from: "user", text: "synthetic previous account message" },
]);
```

O resultado preservou a mensagem local. A análise combinada com a chave individual por funcionário e o logout fundamenta o risco A03. O fluxo de duas contas reais no navegador não foi executado nesta auditoria; é teste obrigatório da primeira fase.

## Cobertura e lacunas

- O harness PGlite emula partes de `auth`, `storage` e grants do Supabase; é excelente para SQL/RLS, mas não reproduz gateway HTTP, JWT/GoTrue, objeto real do Storage, comportamento de rede ou concorrência de múltiplos processos.
- A suíte atual passar não elimina as falhas adicionais encontradas: seus casos de papel, referência cruzada e cache precisam entrar como regressões na implementação aprovada.
- Não foram testados IA com chave real, envio Gmail, OAuth interativo, Conta Azul real, cron publicado, cobrança da assinatura ou isolamento do deployment remoto.
- Não foram medidos throughput, custo financeiro, precisão do OCR, qualidade de respostas de modelo, recuperação de backup nem SLO em carga.
- Nenhuma migration, rollback ou seed foi aplicada a ambiente persistente. As operações de banco feitas nos testes foram limitadas aos bancos efêmeros do harness.
- A navegação e identidade visual não foram alteradas por esta auditoria. Capturas do rebranding anterior não foram usadas como prova da infraestrutura operacional.

## Fontes técnicas consultadas

Consultadas na execução para fundamentar decisões, sem substituir a leitura do código:

- [Supabase — Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security).
- [OpenAI — Function calling](https://developers.openai.com/api/docs/guides/function-calling).
- [OpenAI — Data controls](https://developers.openai.com/api/docs/guides/your-data).
- [Vercel — Cron usage and pricing](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing).
- [OWASP — Prompt Injection](https://genai.owasp.org/llmrisk/llm01-prompt-injection/).
- [ANPD — Transferência internacional de dados](https://www.gov.br/anpd/pt-br/assuntos/assuntos-internacionais/transferencia-internacional-de-dados).

As escolhas de bibliotecas foram formuladas como reaproveitamento do stack instalado ou avaliações futuras. Nenhuma versão, preço de IA ou disponibilidade de modelo não verificados foram tratados como fato operacional.
