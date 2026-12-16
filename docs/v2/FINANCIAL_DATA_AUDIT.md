# Estratégia: identificar registros financeiros afetados pelo antigo bug do Conta Azul (INT-02/INT-03)

**Escopo:** este documento só **identifica** registros afetados. **Nenhum registro financeiro existente é alterado** aqui.

**Correção dos dados:** fica para uma etapa posterior, com aprovação humana por organização (ver [Fase C](#fase-c--correção-fora-do-escopo-atual)).

## 1. O que o código antigo fazia

Código analisado: `origin/main` @ `8632f83`, arquivo `src/integrations/providers/conta-azul/normalizers.ts`.

| Entrada do Conta Azul | Código antigo gravava | Correto | Efeito |
|---|---|---|---|
| `"1250.50"` (texto, ponto decimal) | `125050` | `1250.50` | Valor **100× maior** |
| `"150.5"` (texto, uma casa) | `1505` | `150.50` | Valor **10× maior** |
| `"1.250,50"` (texto, formato brasileiro) | `1250.50` | `1250.50` | Correto |
| `1250.5` (número JSON) | `1250.5` | `1250.50` | Correto |
| Valor ausente ou ilegível | `0` | Revisão humana | Título com valor **zerado** |
| Vencimento ausente ou inválido | **Data UTC do sync** | Revisão humana | Título "vence hoje", ou vencido nos syncs seguintes |
| Saldo bancário (mesmo parser) | Mesmos efeitos dos valores | | Saldo inflado ou zerado |

**Valor inflado sai sem centavos.** O parser antigo removia todos os pontos do texto, então todo valor inflado virou um número inteiro.

**Quanto saiu do sistema:** no código original, o worker só registrava a cobrança aprovada como `simulated: true` e mostrava "Cobranças enviadas". Nenhuma cobrança era enviada por esse caminho. Mesmo assim, os valores errados apareceram em:

- painéis;
- briefing;
- texto de impacto das aprovações ("Recuperação potencial de R$ …");
- resumo das tarefas (`due_total`, `collection_total`).

Envios manuais por outros caminhos, como o Gmail local, **não foram auditados**.

## 2. Por que um novo sync não resolve sozinho

1. **Linhas que passaram a ir para revisão não são reescritas.** Com o código novo, um título com valor ou vencimento inválido não é importado, então a linha antiga e errada **continua no banco**.
2. **`financial_accounts` não tem trigger de `updated_at`.** O upsert do sync não preenche essa coluna, então ela continua com a data do primeiro insert. Pelo banco, não dá para saber se uma linha já foi regravada por um sync posterior à correção.
3. **Saldos são diferentes.** O `balance_at` é regravado a cada sync. Um saldo com `balance_at` anterior à correção ainda não foi relido.

Conclusão: só olhando o banco dá para ver **indícios**. A **confirmação** exige comparar com o Conta Azul.

## Fase A — Indícios por SQL somente leitura

**Arquivo:** [`supabase/audit/conta_azul_normalization_audit.sql`](../../supabase/audit/conta_azul_normalization_audit.sql)

**Garantias:**

- Roda inteiro dentro de `begin transaction read only` e termina em `rollback`.
- O arquivo não contém nenhum comando de escrita.
- Testado no PGlite com dados sintéticos, no teste "auditoria Conta Azul …" de `tests/db/rls-isolation.test.ts`. O teste também confere, por hash, que nenhuma tabela mudou.

**Parâmetro:** `crew_audit.fix_deployed_at` é o instante em que a correção entrou no ambiente auditado. O padrão, `infinity`, trata todas as linhas como anteriores à correção.

| Sinal | O que procura | Falso positivo típico | Falso negativo típico |
|---|---|---|---|
| A. Vencimento igual à data do sync | `due_date` igual ao dia UTC de algum `integration_sync_runs` do Conta Azul da organização | Título que vence de fato no dia do sync | Sync sem registro em `integration_sync_runs` |
| B. Valor zero | `amount = 0` em linhas do Conta Azul | Título legítimo de valor zero (raro) | — |
| C. Valor atípico | `amount` ≥ 50× a mediana da organização e direção; mostra o valor ÷100 e ÷10 | Título grande legítimo | **Inflação sistemática**: se todos foram inflados, a mediana também foi |
| F. Proporção sem centavos | % de valores inteiros por organização | Empresa que só fatura valores redondos | — |
| D. Saldo não relido | `financial_balances.balance_at` anterior à correção | — | — |
| E. Impacto a jusante | Aprovações `send_collection` e tarefas com `due_total` ou `collection_total` em organizações com dados do Conta Azul | Tarefa cujos valores estavam corretos | — |

**Execução:**

1. **Staging:** numa cópia restaurada do banco, primeiro com `infinity` e depois com o instante real do deploy da correção.
2. **Produção:** só com autorização explícita, com um papel **somente leitura** e com o resultado guardado em local restrito. O resultado contém dados financeiros de clientes, protegidos pela LGPD. Não exporte nem cole em ferramentas externas.

**Como ler o resultado:**

- Uma organização com F perto de 100% e títulos do Conta Azul tem **alta suspeita de inflação sistemática**. Priorize essa organização na fase B.
- Linhas com A, B ou C são candidatas individuais.
- Se D e E não estiverem vazios, liste os painéis e as aprovações que talvez precisem ser revisados com o cliente.

## Fase B — Reconciliação dry-run com o Conta Azul (confirmação)

**Ainda não implementada.** É a proposta para confirmar cada linha sem gravar nada:

1. **Autorização:** do responsável por cada organização, porque os dados dela serão lidos de novo.
2. **Leitura:** um script de linha de comando usa a conexão existente da organização, só com chamadas **GET**, para reler contas a receber, contas a pagar e saldos.
3. **Normalização:** os dados relidos passam pelo **normalizador atual** (`normalizeContaAzulFinancialEvent` e `normalizeContaAzulBalance`). Cada linha sai como `ok`, `review` ou `skip`.
4. **Comparação:** pela chave (`organization_id`, `source`, `external_id`), o script compara com o que está gravado e classifica cada linha:

   | Classe | Critério |
   |---|---|
   | `ok` | Valor e vencimento iguais |
   | `inflado_x100` / `inflado_x10` | O valor gravado é 100× ou 10× o valor relido |
   | `valor_zerado` | O valor gravado é 0 e o relido é válido |
   | `vencimento_padrao` | O vencimento gravado é diferente do relido e igual ao dia de um sync |
   | `agora_em_revisao` | O normalizador atual manda a linha para revisão; a linha antiga está errada por definição |
   | `ausente_no_provedor` | Existe no banco, mas o Conta Azul não devolve mais |

5. **Saída:** um relatório por organização (CSV ou JSON), guardado em local restrito. **O script não grava no banco.**

O script precisa de revisão de código e de um teste com fixture do Conta Azul antes de rodar. Ele lê dados reais de clientes, então a primeira execução deve ser numa organização interna ou de teste.

## Fase C — Correção (fora do escopo atual)

Esta fase **não foi feita e não deve ser feita sem aprovação**:

- **Aprovação:** um plano de correção por organização, com a lista de linhas, o valor antes e o valor depois, aprovado por um humano.
- **Segurança:** backup antes; correção por script com service role em transação; registro em auditoria (`activities` ou uma tabela de auditoria) com o motivo "correção INT-02/03".
- **Linhas `agora_em_revisao`:** marcar para revisão ou remover, com decisão do cliente. Nunca inventar um valor ou vencimento.
- **Comunicação:** avisar o cliente se decisões, como cobranças aprovadas ou relatórios, usaram valores errados.
- **Melhoria estrutural, separada:** criar trigger de `updated_at` em `financial_accounts` e `financial_contacts` e gravar `synced_at` no upsert, para que futuras auditorias saibam quando cada linha foi regravada. Isso exige uma migration nova, que não foi incluída na Fase 0.

## Situação

| Etapa | Situação |
|---|---|
| Entender o bug e o impacto | ✅ Feito (seção 1, verificado no código original) |
| SQL de indícios (fase A) | ✅ Escrito e testado em PGlite; ❌ não executado em nenhum banco real |
| Reconciliação dry-run (fase B) | ❌ Proposta, não implementada |
| Correção (fase C) | ⛔ Fora do escopo; exige aprovação |
