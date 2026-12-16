-- Auditoria SOMENTE LEITURA dos dados importados do Conta Azul antes da correção INT-02/INT-03.
-- Não é migration e não altera nada: roda dentro de uma transação READ ONLY e termina em ROLLBACK.
-- Qualquer tentativa de escrita falha com "cannot execute ... in a read-only transaction".
--
-- Onde rodar: primeiro em staging, numa cópia restaurada do banco. Em produção, só com
-- autorização explícita e com um papel de leitura. Os resultados contêm dados financeiros de
-- clientes: não exporte para fora do ambiente controlado.
--
-- O que os sinais significam (ver docs/v2/FINANCIAL_DATA_AUDIT.md):
--   A. due_date igual à data UTC de um sync: possível vencimento ausente que virou "hoje" (INT-03).
--   B. amount = 0: possível valor inválido que virou 0 (INT-02).
--   C. amount muito acima da mediana da organização: possível valor inflado ×10/×100 (INT-02).
--   D. saldo bancário não atualizado desde a correção.
--   E. aprovações e tarefas de cobrança que podem ter usado valores afetados.
--   F. proporção de valores sem centavos por organização (inflação sistemática que o sinal C não vê).
-- São INDÍCIOS, não confirmação. A confirmação exige a reconciliação dry-run (fase B do documento).
--
-- Parâmetro: troque crew_audit.fix_deployed_at (logo abaixo) pelo instante em que a correção entrou no ambiente auditado.
-- O valor padrão 'infinity' marca toda linha como anterior à correção.

begin transaction read only;

-- SET LOCAL é permitido em transação read only e vale só até o rollback.
set local crew_audit.fix_deployed_at = 'infinity';   -- ex.: '2026-12-20 15:00:00+00'
set local crew_audit.outlier_factor = '50';          -- quantas vezes a mediana conta como atípico

-- 0. Inventário por organização
select f.organization_id,
       count(*) as linhas_conta_azul,
       count(*) filter (where f.created_at < p.fix_deployed_at) as criadas_antes_da_correcao,
       min(f.created_at) as primeira_importacao,
       max(f.created_at) as ultima_insercao
from public.financial_accounts f cross join (select current_setting('crew_audit.fix_deployed_at')::timestamptz as fix_deployed_at, current_setting('crew_audit.outlier_factor')::numeric as outlier_factor) p
where f.source = 'conta-azul'
group by f.organization_id
order by f.organization_id;

-- A. INT-03: vencimento igual ao dia (UTC) de algum sync do Conta Azul da mesma organização
select 'A_vencimento_igual_data_do_sync' as sinal, f.organization_id, f.id, f.external_id, f.direction,
       f.status, f.amount, f.due_date, f.created_at
from public.financial_accounts f
cross join (select current_setting('crew_audit.fix_deployed_at')::timestamptz as fix_deployed_at, current_setting('crew_audit.outlier_factor')::numeric as outlier_factor) p
where f.source = 'conta-azul'
  and f.created_at < p.fix_deployed_at
  and exists (
    select 1 from public.integration_sync_runs r
    where r.organization_id = f.organization_id
      and r.provider = 'conta-azul'
      and r.started_at < p.fix_deployed_at
      and (r.started_at at time zone 'UTC')::date = f.due_date
  )
order by f.organization_id, f.due_date, f.external_id;

-- B. INT-02: valor zerado (o parser antigo devolvia 0 quando não conseguia ler o valor)
select 'B_valor_zero' as sinal, f.organization_id, f.id, f.external_id, f.direction, f.status, f.amount, f.due_date
from public.financial_accounts f cross join (select current_setting('crew_audit.fix_deployed_at')::timestamptz as fix_deployed_at, current_setting('crew_audit.outlier_factor')::numeric as outlier_factor) p
where f.source = 'conta-azul' and f.amount = 0 and f.created_at < p.fix_deployed_at
order by f.organization_id, f.external_id;

-- C. INT-02: valor muito acima da mediana da organização e direção (possível ×10/×100)
with mediana as (
  select organization_id, direction, percentile_cont(0.5) within group (order by amount) as med
  from public.financial_accounts
  where source = 'conta-azul' and amount > 0
  group by organization_id, direction
)
select 'C_valor_atipico' as sinal, f.organization_id, f.id, f.external_id, f.direction, f.status, f.amount,
       round(m.med::numeric, 2) as mediana_org, round(f.amount / nullif(m.med::numeric, 0), 1) as vezes_a_mediana,
       f.amount / 100 as se_fosse_x100, f.amount / 10 as se_fosse_x10
from public.financial_accounts f
join mediana m using (organization_id, direction)
cross join (select current_setting('crew_audit.fix_deployed_at')::timestamptz as fix_deployed_at, current_setting('crew_audit.outlier_factor')::numeric as outlier_factor) p
where f.source = 'conta-azul' and f.created_at < p.fix_deployed_at
  and m.med > 0 and f.amount >= m.med * p.outlier_factor
order by vezes_a_mediana desc;

-- F. INT-02 sistemático: o parser antigo removia TODOS os pontos, então todo valor vindo como texto
--    com ponto decimal ("150.75") virava inteiro (15075). Se todos os títulos foram inflados, a mediana
--    também foi e o sinal C não acusa nada. Proporção alta de valores sem centavos é o indício.
select 'F_proporcao_sem_centavos' as sinal, f.organization_id,
       count(*) as linhas,
       count(*) filter (where f.amount = trunc(f.amount)) as sem_centavos,
       round(100.0 * count(*) filter (where f.amount = trunc(f.amount)) / count(*), 1) as pct_sem_centavos
from public.financial_accounts f
cross join (select current_setting('crew_audit.fix_deployed_at')::timestamptz as fix_deployed_at, current_setting('crew_audit.outlier_factor')::numeric as outlier_factor) p
where f.source = 'conta-azul' and f.amount > 0 and f.created_at < p.fix_deployed_at
group by f.organization_id
order by pct_sem_centavos desc;

-- D. Saldos: balance_at é regravado a cada sync; saldo anterior à correção ainda não foi relido
select 'D_saldo_anterior_a_correcao' as sinal, b.organization_id, b.id, b.external_account_id, b.account_name,
       b.balance, b.balance_at
from public.financial_balances b cross join (select current_setting('crew_audit.fix_deployed_at')::timestamptz as fix_deployed_at, current_setting('crew_audit.outlier_factor')::numeric as outlier_factor) p
where b.provider = 'conta-azul' and b.balance_at < p.fix_deployed_at
order by b.organization_id, b.account_name;

-- E. Impacto a jusante: aprovações de cobrança e tarefas cujo resumo somou valores importados
select 'E_aprovacao_de_cobranca' as sinal, a.organization_id, a.id as approval_id, a.task_id, a.status,
       a.requested_at, a.impact
from public.approvals a cross join (select current_setting('crew_audit.fix_deployed_at')::timestamptz as fix_deployed_at, current_setting('crew_audit.outlier_factor')::numeric as outlier_factor) p
where a.action_type = 'send_collection'
  and a.requested_at < p.fix_deployed_at
  and exists (select 1 from public.financial_accounts f where f.organization_id = a.organization_id and f.source = 'conta-azul')
order by a.organization_id, a.requested_at;

select 'E_tarefa_com_totais_financeiros' as sinal, t.organization_id, t.id as task_id, t.status, t.created_at,
       t.output_data -> 'due_total' as total_em_aberto, t.output_data -> 'collection_total' as total_vencido
from public.tasks t cross join (select current_setting('crew_audit.fix_deployed_at')::timestamptz as fix_deployed_at, current_setting('crew_audit.outlier_factor')::numeric as outlier_factor) p
where t.created_at < p.fix_deployed_at
  and (t.output_data ? 'due_total' or t.output_data ? 'collection_total')
  and exists (select 1 from public.financial_accounts f where f.organization_id = t.organization_id and f.source = 'conta-azul')
order by t.organization_id, t.created_at;

rollback;
