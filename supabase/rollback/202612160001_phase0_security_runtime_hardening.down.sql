-- ROLLBACK da migration 202612160001_phase0_security_runtime_hardening.sql
-- USO EXCLUSIVO EM STAGING / AMBIENTE DE VALIDAÇÃO. NÃO É UMA MIGRATION.
-- Fica fora de supabase/migrations de propósito: o Supabase CLI não a aplica.
--
-- Restaura exatamente as policies e funções que existiam antes da Fase 0.
-- ATENÇÃO: restaurar reabre as falhas SEC-02/05/06/07 e RUN-01/02/03.
-- Gerado a partir do catálogo do Postgres com as migrations até 202608110001
-- (pg_get_functiondef / pg_policies) e verificado por ida e volta em
-- tests/db/rls-isolation.test.ts ("rollback da Fase 0 restaura o schema anterior").
--
-- Dados: o rollback não apaga linhas. Atividades "task_created" gravadas pelo trigger
-- e jobs marcados como failed/dead pela nova lógica permanecem como estão.

begin;

-- Objetos criados pela Fase 0
drop trigger if exists record_task_created on public.tasks;
drop function if exists public.record_task_created_activity();
drop policy if exists integrations_tenant_select on public.integrations;

-- Policies removidas pela Fase 0
drop policy if exists members_manage on public.organization_members;
create policy members_manage on public.organization_members for all using (public.is_organization_manager(organization_id)) with check (public.is_organization_manager(organization_id));
drop policy if exists integrations_tenant on public.integrations;
create policy integrations_tenant on public.integrations for all using (public.is_organization_manager(organization_id)) with check (public.is_organization_manager(organization_id));
drop policy if exists subscriptions_tenant_manage on public.subscriptions;
create policy subscriptions_tenant_manage on public.subscriptions for update using (public.is_organization_manager(organization_id));
drop policy if exists activities_tenant_insert on public.activities;
create policy activities_tenant_insert on public.activities for insert with check (public.is_organization_member(organization_id));
drop policy if exists approvals_tenant_update on public.approvals;
create policy approvals_tenant_update on public.approvals for update using (public.is_organization_manager(organization_id));

-- Funções substituídas pela Fase 0 (definição anterior, literal)
CREATE OR REPLACE FUNCTION public.claim_next_job(p_worker_id text, p_lock_minutes integer DEFAULT 10)
 RETURNS SETOF jobs
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare claimed_id uuid;
begin
  update public.jobs set status='queued',locked_at=null,locked_by=null,run_after=now(),last_error=jsonb_build_object('code','LEASE_EXPIRED')
  where status='running' and locked_at < now() - make_interval(mins => p_lock_minutes);
  select id into claimed_id from public.jobs where status='queued' and run_after<=now()
  order by priority desc,created_at asc for update skip locked limit 1;
  if claimed_id is null then return; end if;
  return query update public.jobs set status='running',locked_at=now(),locked_by=p_worker_id,attempt=attempt+1 where id=claimed_id returning *;
end; $function$;

CREATE OR REPLACE FUNCTION public.enqueue_approved_job()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if old.status='pendente' and new.status='aprovada' then
    update public.jobs set status='succeeded',completed_at=now() where task_id=new.task_id and status='waiting_approval';
    insert into public.jobs (organization_id,task_id,employee_id,job_type,payload,priority,idempotency_key)
    values (new.organization_id,new.task_id,new.employee_id,'resume_after_approval',jsonb_build_object('approval_id',new.id),90,'approval:'||new.id::text)
    on conflict (organization_id,idempotency_key) do nothing;
  end if;
  return new;
end; $function$;

CREATE OR REPLACE FUNCTION public.resolve_task_approval(p_approval_id uuid, p_organization_id uuid, p_status text, p_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  current_user_id uuid := auth.uid();
  target public.approvals%rowtype;
  next_task_status public.task_status;
begin
  if current_user_id is null or not public.is_organization_manager(p_organization_id) then raise exception 'FORBIDDEN'; end if;
  if p_status not in ('aprovada','recusada','ajuste_solicitado') then raise exception 'INVALID_STATUS'; end if;
  select * into target from public.approvals where id = p_approval_id and organization_id = p_organization_id and status = 'pendente' for update;
  if not found then raise exception 'APPROVAL_NOT_FOUND_OR_RESOLVED'; end if;
  update public.approvals set status = p_status::public.approval_status, resolved_at = now(), resolved_by = current_user_id, resolution_note = p_note where id = target.id;
  next_task_status := case p_status when 'aprovada' then 'executando'::public.task_status when 'recusada' then 'cancelada'::public.task_status else 'planejando'::public.task_status end;
  update public.tasks set status = next_task_status where id = target.task_id and organization_id = p_organization_id;
  insert into public.activities (organization_id, employee_id, task_id, activity_type, title, description, metadata)
  values (p_organization_id, target.employee_id, target.task_id, 'approval_resolved',
    case p_status when 'aprovada' then 'Ação aprovada' when 'recusada' then 'Ação recusada' else 'Ajuste solicitado' end,
    coalesce(p_note, 'Decisão registrada pelo gestor.'), jsonb_build_object('approval_id', target.id, 'status', p_status));
  insert into public.audit_logs (organization_id, actor_id, action, entity_type, entity_id, before_data, after_data)
  values (p_organization_id, current_user_id, 'resolve', 'approval', target.id, jsonb_build_object('status', 'pendente'), jsonb_build_object('status', p_status, 'note', p_note));
  return jsonb_build_object('approval_id', target.id, 'task_id', target.task_id, 'status', p_status, 'task_status', next_task_status);
end;
$function$;

-- Privilégios anteriores
revoke all on function public.claim_next_job(text,integer) from public, anon, authenticated, service_role;
grant execute on function public.claim_next_job(text,integer) to service_role;
revoke all on function public.enqueue_approved_job() from public, anon, authenticated, service_role;
grant execute on function public.enqueue_approved_job() to public; -- acl padrão (null) antes da Fase 0
revoke all on function public.resolve_task_approval(uuid,uuid,text,text) from public, anon, authenticated, service_role;
grant execute on function public.resolve_task_approval(uuid,uuid,text,text) to authenticated;

commit;
