# Roadmap — Crew 2.0: Ana

Objetivo comercial: entregar a **Ana**, funcionária digital que realiza **lançamento de notas fiscais**, **conciliação bancária**, **processamento de documentos** e **consultas autorizadas a sistemas governamentais**, em produção multi-tenant, para empresas que usam sistemas diferentes.

Restrições: não recriar o projeto; reaproveitar Capability Registry, Action Gateway, Provider Registry, cofre, fila e RLS; simplificar o produto. Base factual: [AUDIT.md](AUDIT.md), [CURRENT_STATE.md](CURRENT_STATE.md), [TECHNICAL_DEBT.md](TECHNICAL_DEBT.md).

---

## Princípios

1. **Competência universal, adapter específico.** A Ana conhece o procedimento ("lançar uma conta a pagar a partir de uma NF"); o Provider Registry decide se isso vira uma chamada ao Conta Azul, ao Omie ou outro ERP da empresa.
2. **Toda ação passa pelo Action Gateway** — inclusive ferramentas internas (parse de documento, conciliação), para que permissão, autonomia, aprovação, idempotência e auditoria sejam uma só trilha.
3. **Determinístico primeiro, IA onde agrega.** Extração estruturada (XML de NF-e, OFX) é código; IA entra em documentos sem estrutura, classificação contábil sugerida e explicações.
4. **Nada é "concluído" sem evidência verificável** (ID externo, registro no ERP, arquivo, resposta da fonte oficial). Simulações sempre marcadas.
5. **Um runtime, um modo de produção.** Sem caminhos paralelos de demo/local na área autenticada.
6. **Escopo fechado.** Carlos, Sofia, Lucas, Júlia, Marta, Rafael, Diretor, briefings, Store e landing ficam congelados (código preservado, sem evolução) até a Ana estar em produção.

---

## Fase 0 — Fundação segura (1–2 semanas)

Sem funcionalidade nova. Saída: base confiável para construir.

> **Status (2026-12-16): Implementada — aguardando validação em staging.** PR draft [#6](https://github.com/VitorFalcochio/crew.os/pull/6), não mesclado. Evidências e pendências em [PHASE_0_REPORT.md](PHASE_0_REPORT.md); plano de validação em [STAGING_MIGRATION_VALIDATION.md](STAGING_MIGRATION_VALIDATION.md). Legenda: [x] feito e testado · [~] parcial · [ ] não feito.

- [x] Git reconciliado com `origin/main` na branch `crew-v2/foundation` (sem histórico paralelo), enviada sem force push. Workflow de CI com audit, typecheck, lint, test, test:db e build: **verde no GitHub** (push e PR).
- [x] `next` 16.5.2, `zod` 4.6.7, Tailwind 4.3.5; overrides vulneráveis removidos; `npm audit` com 0 vulnerabilidades. Comparação visual pixel a pixel com a `main` (Playwright, 22 telas, desktop e mobile): sem diferença.
- [x] SEC-01: painel da lista de espera restrito a administradores da plataforma (`CREWOS_PLATFORM_ADMIN_EMAILS`).
- [~] SEC-02/05/06/07: RLS endurecida (`organization_members`, `integrations`, `subscriptions`, `approvals`, `activities`), validada em Postgres/PGlite, localmente e no CI; rollback de ensaio testado. **Ainda não aplicada em Supabase**: falta o staging.
- [x] SEC-03: policy engine com `amountPath`; valor inválido ⇒ aprovação; `observe_only` ⇒ bloqueio. Testes de regressão.
- [x] SEC-04: mocks só com `INTEGRATION_MODE=mock` explícito e fora de produção; nunca sobrescrevem conexão real.
- [~] INT-02/03: parser monetário único; valor ou vencimento inválido ⇒ revisão. Estratégia de auditoria dos dados já importados em [FINANCIAL_DATA_AUDIT.md](FINANCIAL_DATA_AUDIT.md), com SQL somente leitura testado. **Pendente:** executar em staging; nenhum dado foi alterado.
- [x] RUN-01/02/03 (+ RUN-05): retomada por tipo de aprovação; recusa e ajuste encerram ou reabrem o job; lease respeita `max_attempts`; nada é concluído sem evidência.
- [~] Testes de RLS com duas organizações **executados em PGlite** (Postgres real com shim do Supabase), localmente e no CI; seed separado (catálogo × demo); teste instável da lista de espera diagnosticado e corrigido. **Pendente:** repetir via PostgREST em staging; o Supabase local não foi configurado porque Docker e CLI estão indisponíveis.
- [~] Teste tautológico (TD-23) substituído por testes do worker real. **Pendente:** remover código morto (TD-20) e aplicar formatter.

**Critério de saída:** CI verde; nenhum achado A/C aberto; testes de RLS provando isolamento entre tenants.

## Fase 1 — Runtime único (2–3 semanas)

Saída: tudo que a Ana fizer roda no modo Supabase, pelo Gateway.

- [ ] Área autenticada só no modo Supabase; demo vira tenant de demonstração com selo visível; modo local removido da UI (mantido apenas como referência até a Fase 2 portar os fluxos).
- [ ] `OAuthCredentialStore` genérico por organização (TD-15); Google passa a ler tokens do cofre (TD-03).
- [ ] Registrar **adapters reais** no runtime: `conta-azul` (capabilities de leitura já implementadas: contas a pagar/receber, clientes, fornecedores, saldos) e `google-workspace` (`email.search`, `email.read`, `email.downloadAttachment`, `email.send`).
- [ ] Provider `crew-internal` para ferramentas internas como capabilities.
- [ ] Policy de autonomia única (TD-10): um enum persistido; UI e cérebro apenas leem.
- [ ] Worker despacha por **skill** (`skill_key` na tarefa) em vez de regex de cargo; skill sem implementação ⇒ falha explícita, nunca "concluída".
- [ ] UI de aprovação chama a execução do Gateway; unificar estados de aprovação (TD-18).
- [ ] Remover métricas padrão inventadas e a agenda fixa da Central.

**Critério de saída:** uma tarefa da Ana de ponta a ponta em staging, com conta Conta Azul e Google reais de teste, auditoria completa e zero registros `simulated` fora do tenant demo.

## Fase 2 — Processamento de documentos (2–3 semanas)

Reaproveita `document-intelligence.ts`, a rota de OCR e `financial-operations.ts`.

- [ ] Tabela `financial_documents` + Supabase Storage por organização (RLS); hash para deduplicação.
- [ ] Ingestão: upload na UI e anexos do Gmail (ligar `WebhookEngine`/`TriggerEngine` ou polling do Gmail, conforme verificação da API oficial).
- [ ] Extração em fila (job), não na requisição HTTP.
- [ ] **Parser NF-e XML** (modelo 55) e NFS-e conforme padrão adotado; PDF/imagem continuam com pdfjs/OCR + classificador; IA opcional para campos não estruturados com confiança explícita.
- [ ] Fila de revisão humana persistida (documentos `review`/`unidentified`), com correções salvas como memória operacional da organização (ex.: "CNPJ X = fornecedor Y, categoria Z").
- [ ] Capabilities: `documents.ingest`, `documents.parse`, `documents.classify`.

**Critério de saída:** lote real de documentos de um cliente piloto processado com taxa de acerto medida e todos os erros indo para revisão, nunca para lançamento.

## Fase 3 — Lançamento de notas fiscais (2–3 semanas)

- [ ] Confirmar na documentação oficial do Conta Azul os endpoints e escopos de **criação** de conta a pagar/receber (não presumir).
- [ ] Implementar `finance.accountsPayable.create` (e `accountsReceivable.create` se aplicável) no adapter real, com idempotência por chave do documento (ex.: chave de acesso da NF-e).
- [ ] Skill `ana.invoice_intake`: documento validado → verificação de duplicidade no ERP (`finance.accountsPayable.list`) → proposta de lançamento (fornecedor, valor, vencimento, categoria) → policy → aprovação → lançamento → evidência (ID externo).
- [ ] Mapeamento de fornecedor e categoria por organização (memória operacional).
- [ ] Segundo adapter de ERP (Omie ou o sistema do 2º cliente piloto) para provar a competência universal.

**Critério de saída:** NFs reais lançadas no ERP de dois clientes com sistemas diferentes, sem duplicidade, todas auditadas.

## Fase 4 — Conciliação bancária (3–4 semanas)

- [ ] Capability `bank.statement.import` (OFX e CSV primeiro; CNAB depois) e `bank.transactions.list`; avaliar Open Finance como adapter futuro.
- [ ] Motor determinístico de correspondência extrato ↔ títulos do ERP (valor, data com tolerância, contraparte, documento), com pontuação e explicação.
- [ ] Skill `ana.bank_reconciliation`: importa → casa → propõe baixas e divergências → aprovação → `finance.payment.settle` no ERP (confirmar endpoint oficial) → evidência.
- [ ] Relatório de itens não conciliados para o gestor.

**Critério de saída:** conciliação mensal de um cliente piloto com percentual de correspondência medido e divergências explicadas.

## Fase 5 — Consultas governamentais autorizadas (escopo a validar)

Nenhuma base existe no código. Antes de implementar:

- [ ] Levantar com os clientes piloto quais consultas geram valor (ex.: situação cadastral de CNPJ de fornecedores, certidões negativas, status de NF-e).
- [ ] Para cada fonte, confirmar API oficial, termos de uso e forma de autorização (dados públicos × certificado digital × procuração eletrônica). **Não usar scraping de portais autenticados.**
- [ ] Domínio `gov.*` no Capability Registry, sempre somente leitura e `critical` quando exigir credencial.
- [ ] Custódia de certificado digital (se necessário) no cofre, com política de acesso e auditoria específicas.
- [ ] Começar pelas consultas a dados públicos; certificados só após revisão de segurança dedicada.

**Critério de saída:** ao menos uma consulta oficial integrada ao fluxo da Ana (ex.: validar CNPJ do fornecedor antes do lançamento) com evidência da fonte.

## Fase 6 — Prontidão comercial (contínua a partir da Fase 3)

- [ ] Testes E2E do fluxo da Ana; testes de concorrência, aprovação dupla e retry.
- [ ] Worker fora do request do Next.js se o volume exigir; rate limit durável.
- [ ] Observabilidade: falhas por adapter, tempo por skill, custo de IA por organização (`provider_runs` já existe).
- [ ] Métricas da Central calculadas apenas de execuções reais.
- [ ] Billing real (fora do escopo técnico da Ana, mas necessário para cobrar).

---

## O que fica fora da Crew 2.0 inicial

Crew Network, Diretor multiagente, briefings narrativos, Store, demais funcionários, WhatsApp, CRM e landing. O código permanece; nenhuma evolução até a Ana estar em produção com clientes pagantes.

## Riscos

| Risco | Mitigação |
|---|---|
| APIs de escrita do Conta Azul diferirem do esperado | Validar na documentação oficial e em conta sandbox antes da Fase 3 |
| Precisão de OCR insuficiente | Priorizar XML; tudo abaixo do limiar vai para revisão, nunca para lançamento |
| Acesso a sistemas governamentais exigir certificado/procuração | Escopo da Fase 5 limitado a dados públicos até revisão jurídica e de segurança |
| Remoção do modo local quebrar demonstrações comerciais | Tenant demo com dados marcados antes de remover o modo local |
