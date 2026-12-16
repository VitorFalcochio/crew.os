# Estado atual — o que é real, simulado, incompleto, quebrado ou morto

Classificação baseada no código e nos testes em 2026-12-16. Nenhuma integração simulada é tratada como real.

Legenda:

- ✅ **Real** — executa de verdade contra o sistema/dado declarado, no modo indicado.
- 🟡 **Simulado** — retorna resultado fabricado, mock ou `simulated: true`.
- 🟠 **Incompleto** — existe parte real, mas não fecha o fluxo prometido.
- 🔴 **Quebrado** — comportamento incorreto comprovado ou evidente no código.
- ⚫ **Morto** — código ou tabela sem uso pela aplicação.

Modos: **SB** = Supabase multi-tenant (único permitido em produção) · **LOC** = MVP local monousuário (localStorage + `.crewos-data/`) · **DEMO** = seed em memória.

---

## 1. Plataforma

| Funcionalidade | Estado | Modo | Evidência / observação |
|---|---|---|---|
| Cadastro, login, recuperação de senha, logout | ✅ | SB | [auth/actions.ts](../../src/features/auth/actions.ts) via Supabase Auth |
| Login "proprietário" por senha (`/acesso`) | ✅ | SB | e-mail fixo em `CREWOS_OWNER_EMAIL` |
| Conta e login locais | 🟡 | LOC | SHA-256 + salt em localStorage; sem servidor |
| Onboarding (empresa + até 3 funcionários) | ✅ | SB | RPC `create_organization_with_owner`; só 5 templates (Ana, Carlos, Sofia, Júlia, Lucas) |
| Proteção de rotas (`proxy.ts`) | ✅ | SB | bloqueia tudo com 503 em produção sem Supabase |
| Papéis e RLS por organização | 🟠 | SB | funciona; policies permissivas demais (SEC-02, 05, 06, 07) |
| Seleção de organização | ✅ | SB | cookie validado contra `organization_members` |
| Assinatura/billing | 🟡 | SB | linha `subscriptions` criada em trial; nenhum gateway de pagamento |
| Lista de espera (captação) | ✅ | SB | rota pública com origem, honeypot e rate limit em memória |
| Painel da lista de espera | 🔴 | SB | qualquer owner de qualquer organização lê todos os leads (SEC-01) |

## 2. Runtime e execução contínua

| Funcionalidade | Estado | Evidência / observação |
|---|---|---|
| Criação de tarefa → job durável | ✅ | trigger `enqueue_new_task` |
| Claim concorrente com `SKIP LOCKED`, lease, backoff, `dead` | ✅ | `claim_next_job`, [job-queue.ts](../../src/services/job-queue.ts) |
| Recuperação de lease expirado | 🔴 | ignora `max_attempts` (RUN-03) |
| Recorrências | ✅ | `enqueue_due_recurring_delegations` no tick |
| Webhook genérico → tarefa | ✅ | segredo com hash, idempotência por cabeçalho |
| Eventos autenticados → tarefa | ✅ | `/api/events` |
| Plano por IA (OpenAI Responses, saída estruturada) | ✅* | *real se `OPENAI_API_KEY` existir; senão plano fixo de 3 passos |
| Execução da Ana: análise de recebíveis de `financial_accounts` | ✅ | determinística, janela de 7 dias |
| Execução da Ana: envio da cobrança após aprovação | 🟡 | grava `simulated: true` |
| Retomada após aprovação | 🔴 | dispara o fluxo de cobrança para **qualquer** aprovação (RUN-01) |
| Recusa / ajuste de aprovação | 🔴 | job órfão em `waiting_approval`; funcionário preso em "aguardando aprovação" (RUN-02) |
| Execução dos demais funcionários no worker | 🟡 | tarefa marcada como concluída sem nenhuma ação |
| `EmployeeOrchestrator`, `mock-tools`, `ProviderRegistry` de IA, `streamText` | ⚫ | sem uso |
| Memória dos funcionários | ⚫ | tabelas `employee_memories`, `conversations`, `messages` sem leitura/escrita |
| Chat com o funcionário (IA) | 🟠 | LOC: funciona com OpenAI; SB: rota responde 404 para IDs UUID (PRD-04). Sem chave, cai em respostas determinísticas do cliente |

## 3. Integration Engine

| Componente | Estado | Observação |
|---|---|---|
| Capability Registry (34 capabilities, 6 domínios) | ✅ | contrato universal sólido; faltam domínios `documents`, `bank`, `fiscal`, `gov` |
| Action Gateway (permissão, policy, aprovação, idempotência, auditoria, retry) | ✅ lógica / 🟡 efeito | lógica testada; só executa adapters mock |
| Policy engine | 🔴 | bypass de limite com valor em string (SEC-03); `observe_only` pede aprovação em vez de bloquear |
| Provider Registry | ✅ | resolução por prioridade e tenant |
| Adapters registrados | 🟡 | 9 mocks: google-workspace, gmail, google-drive, google-calendar, whatsapp, conta-azul, omie, asaas, hubspot |
| Criação de conexão via `/api/integrations/connections` | 🟡/🔴 | cria conexão simulada; pode sobrescrever conexão real (SEC-04) |
| Permissões e autonomia por funcionário (`/api/integrations/permissions`) | ✅ | grava; UI em [employee-permissions.tsx](../../src/components/employees/employee-permissions.tsx) |
| Execução de aprovação do Gateway (`/approvals/:id/execute`) | 🟠 | rota existe, **nenhuma UI chama** |
| Simulação Gmail → Ana → conta a pagar (`/mock/gmail/events`) | 🟡 | ativa por padrão quando `INTEGRATION_MODE` não está definido |
| EventBus, TriggerEngine, WebhookEngine | ⚫ | testados, mas não ligados a nenhuma rota |
| Cofre de credenciais AES-256-GCM | ✅ | chave única, sem rotação |
| Sanitização de segredos e bloqueio de campos de segurança | ✅ | |

## 4. Integrações externas

| Integração | Operação | Estado | Modo | Observação |
|---|---|---|---|---|
| **Supabase** | Auth, Postgres, RLS, RPCs | ✅ | SB | Não há Supabase local configurado (`config.toml`), nem testes de banco |
| **OpenAI** | Planejamento estruturado e chat | ✅* | SB/LOC | *depende de chave; nomes de modelo padrão não verificáveis |
| **Conta Azul** | OAuth, refresh, desconexão | ✅ | SB | por organização, cofre |
| | Sync leitura: clientes, fornecedores, a receber, a pagar, contas, saldos | ✅ / 🔴 | SB | real; **bug de valor 100×** e **vencimento = hoje** (INT-02/03); trunca em 10 mil itens; não remove apagados |
| | Escrita (lançar conta a pagar, baixar título) | ❌ inexistente | — | só via mock no Gateway |
| **Google Workspace** | OAuth (PKCE) | ✅ | SB e LOC | SB guarda tokens por organização, **ninguém usa** |
| | Ler Gmail, ler Calendar | ✅ LOC / ❌ SB | | SB retorna 501 |
| | Enviar e-mail (Ana, Carlos, Sofia, Lucas) com aprovação, allowlist e idempotência por `Message-ID` | ✅ LOC / ❌ SB | | uma conta Google por instalação, arquivo local |
| Omie, Asaas, HubSpot, WhatsApp, Drive | qualquer | 🟡 | — | somente mock |

## 5. Funcionários e telas

| Funcionário / tela | Estado | Observação |
|---|---|---|
| **Ana — documentos** (upload, PDF, OCR, classificação, duplicidade, vínculo) | 🟠 | real em LOC (dados só no navegador); **desligado em SB** |
| **Ana — cobrança** (análise, rascunho, edição, aprovação, envio Gmail) | ✅ LOC / 🟡 SB | SB: análise real, envio simulado |
| **Ana — lançamento de NF** | ❌ | sem parser NF-e XML, sem escrita em ERP |
| **Ana — conciliação bancária** | ❌ | sem extrato bancário; só vínculo documento↔lançamento por valor (LOC) |
| **Ana — consultas governamentais** | ❌ | nenhuma referência no código |
| Carlos (cotações por e-mail) | ✅ LOC / ❌ SB | |
| Sofia e Lucas (respostas e follow-ups por e-mail) | ✅ LOC / ❌ SB | |
| Júlia, Marta, Rafael, Diretor | 🟡 | cérebro + UI; nenhuma ferramenta real |
| Central, Briefing, Atividades | 🟠 | derivam de tarefas/atividades, mas há agenda fixa na Central (PRD-03) e métricas padrão inventadas (PRD-02) |
| Store, Assinatura | 🟡 | vitrine/estática |
| Workspace de e-mail | ✅ LOC / ❌ SB | |

## 6. Qualidade

| Item | Estado |
|---|---|
| `typecheck` | ✅ 0 erros |
| `lint` | ✅ 0 problemas |
| `test` | ✅ 60/60 — unitários; 2 tautológicos; nenhum de banco/HTTP/E2E |
| `build` | ✅ 63 rotas |
| `npm audit` | ❌ 1 crítica, 5 altas, 1 moderada |
| Controle de versão | ❌ o diretório não é um repositório git |
| CI | ❌ inexistente |
