-- Crew 2.0 · Fase 0 — endurecimento de RLS e correções do runtime contínuo.
-- Migration aditiva: remove apenas policies permissivas demais e substitui funções
-- (create or replace). Nenhuma tabela ou coluna é removida.
-- Referências: docs/v2/AUDIT.md (SEC-02, SEC-05, SEC-06, SEC-07, RUN-01, RUN-02, RUN-03).

-- ---------------------------------------------------------------------------
-- SEC-02 · organization_members: sem escrita direta pelo PostgREST.
-- Antes, qualquer manager podia inserir/alterar membros (inclusive promover-se a owner).
-- A aplicação não grava nesta tabela com o cliente do usuário; a criação do owner
-- acontece em create_organization_with_owner (security definer). Gestão de membros
-- futura deve ser feita por RPC com regras explícitas.
-- ---------------------------------------------------------------------------
drop policy if exists members_manage on public.organization_members;

-- ---------------------------------------------------------------------------
-- SEC-05 · integrations: managers só leem. Conexão, status, capabilities e
-- credenciais são alterados apenas pelo servidor (service role) após checar owner/admin.
-- ---------------------------------------------------------------------------
drop policy if exists integrations_tenant on public.integrations;
drop policy if exists integrations_tenant_select on public.integrations;
create policy integrations_tenant_select on public.integrations
  for select using (public.is_organization_manager(organization_id));

-- ---------------------------------------------------------------------------
-- SEC-06 · subscriptions: plano e preço não são editáveis pelo cliente.
-- ---------------------------------------------------------------------------
drop policy if exists subscriptions_tenant_manage on public.subscriptions;

-- ---------------------------------------------------------------------------
-- SEC-07 · activities e approvals: a timeline e as decisões não podem ser forjadas.
-- Atividades são gravadas pelo servidor/worker (service role) e por funções
-- security definer. Aprovações só são resolvidas por resolve_task_approval, que audita.
-- ---------------------------------------------------------------------------
drop policy if exists activities_tenant_insert on public.activities;
drop policy if exists approvals_tenant_update on public.approvals;

-- A rota POST /api/tasks gravava a atividade "Nova delegação recebida" com o cliente
-- do usuário. Agora o próprio banco registra essa atividade ao criar a tarefa.
create or replace function public.record_task_created_activity()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.activities (organization_id, employee_id, task_id, activity_type, title, description, metadata)
  values (new.organization_id, new.employee_id, new.id, 'task_created', 'Nova delegação recebida', new.title,
    jsonb_build_object('priority', new.priority));
  return new;
end; $$;
drop trigger if exists record_task_created on public.tasks;
create trigger record_task_created after insert on public.tasks
  for each row execute function public.record_task_created_activity();

-- ---------------------------------------------------------------------------
-- RUN-01 · Aprovar retoma somente a ação correspondente.
-- Aprovações de tarefa (sem integration_action_id) geram resume_after_approval com o
-- action_type no payload; o worker despacha por action_type e falha explicitamente se
-- não houver executor. Aprovações do Integration Engine geram execute_integration_approval,
-- que executa a ação pelo Action Gateway (nunca "Cobranças enviadas").
-- ---------------------------------------------------------------------------
create or replace function public.enqueue_approved_job()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.status = 'pendente' and new.status = 'aprovada' then
    update public.jobs set status = 'succeeded', completed_at = now(), locked_at = null, locked_by = null
      where task_id = new.task_id and organization_id = new.organization_id and status = 'waiting_approval';
    insert into public.jobs (organization_id, task_id, employee_id, job_type, payload, priority, idempotency_key)
    values (
      new.organization_id, new.task_id, new.employee_id,
      case when new.integration_action_id is null then 'resume_after_approval' else 'execute_integration_approval' end,
      jsonb_build_object('approval_id', new.id, 'action_type', new.action_type, 'integration_action_id', new.integration_action_id),
      90, 'approval:' || new.id::text)
    on conflict (organization_id, idempotency_key) do nothing;
  end if;
  return new;
end; $$;

-- ---------------------------------------------------------------------------
-- RUN-02 · Recusa e ajuste não deixam job órfão nem funcionário travado.
-- recusada          → tarefa cancelada, job em espera encerrado (failed/APPROVAL_REJECTED),
--                     ação de integração marcada rejected.
-- ajuste_solicitado → job em espera encerrado (failed/ADJUSTMENT_REQUESTED) e um NOVO job
--                     execute_task é enfileirado com a observação do gestor.
-- Em ambos, o funcionário volta a disponível se não tiver outra aprovação pendente.
-- ---------------------------------------------------------------------------
create or replace function public.resolve_task_approval(
  p_approval_id uuid,
  p_organization_id uuid,
  p_status text,
  p_note text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid := auth.uid();
  target public.approvals%rowtype;
  next_task_status public.task_status;
begin
  if current_user_id is null or not public.is_organization_manager(p_organization_id) then raise exception 'FORBIDDEN'; end if;
  if p_status not in ('aprovada','recusada','ajuste_solicitado') then raise exception 'INVALID_STATUS'; end if;
  select * into target from public.approvals where id = p_approval_id and organization_id = p_organization_id and status = 'pendente' for update;
  if not found then raise exception 'APPROVAL_NOT_FOUND_OR_RESOLVED'; end if;

  update public.approvals
    set status = p_status::public.approval_status, resolved_at = now(), resolved_by = current_user_id, resolution_note = p_note,
        integration_status = case
          when target.integration_action_id is null then integration_status
          when p_status = 'aprovada' then 'approved'
          else 'rejected' end
    where id = target.id;

  next_task_status := case p_status when 'aprovada' then 'executando'::public.task_status when 'recusada' then 'cancelada'::public.task_status else 'planejando'::public.task_status end;
  update public.tasks set status = next_task_status where id = target.task_id and organization_id = p_organization_id;

  if p_status in ('recusada','ajuste_solicitado') then
    update public.jobs
      set status = 'failed', completed_at = now(), locked_at = null, locked_by = null,
          last_error = jsonb_build_object('code', case p_status when 'recusada' then 'APPROVAL_REJECTED' else 'ADJUSTMENT_REQUESTED' end, 'approval_id', target.id, 'retryable', false)
      where task_id = target.task_id and organization_id = p_organization_id and status in ('waiting_approval','queued');

    if target.integration_action_id is not null then
      update public.integration_actions
        set status = 'rejected', completed_at = now(),
            error_data = jsonb_build_object('code', 'APPROVAL_REJECTED', 'message', coalesce(p_note, 'Recusada pelo gestor'), 'retryable', false)
        where id = target.integration_action_id and organization_id = p_organization_id and status = 'awaiting_approval';
    end if;

    if p_status = 'ajuste_solicitado' then
      insert into public.jobs (organization_id, task_id, employee_id, job_type, payload, priority, idempotency_key)
      values (p_organization_id, target.task_id, target.employee_id, 'execute_task',
        jsonb_build_object('task_id', target.task_id, 'adjustment_note', p_note, 'previous_approval_id', target.id),
        80, 'adjustment:' || target.id::text)
      on conflict (organization_id, idempotency_key) do nothing;
    end if;

    if target.employee_id is not null and not exists (
      select 1 from public.approvals other
      where other.organization_id = p_organization_id and other.employee_id = target.employee_id
        and other.status = 'pendente' and other.id <> target.id
    ) then
      update public.digital_employees set status = 'disponivel'
        where id = target.employee_id and organization_id = p_organization_id and status = 'aguardando_aprovacao';
    end if;
  end if;

  insert into public.activities (organization_id, employee_id, task_id, activity_type, title, description, metadata)
  values (p_organization_id, target.employee_id, target.task_id, 'approval_resolved',
    case p_status when 'aprovada' then 'Ação aprovada' when 'recusada' then 'Ação recusada' else 'Ajuste solicitado' end,
    coalesce(p_note, 'Decisão registrada pelo gestor.'), jsonb_build_object('approval_id', target.id, 'status', p_status, 'action_type', target.action_type));
  insert into public.audit_logs (organization_id, actor_id, action, entity_type, entity_id, before_data, after_data)
  values (p_organization_id, current_user_id, 'resolve', 'approval', target.id, jsonb_build_object('status', 'pendente'), jsonb_build_object('status', p_status, 'note', p_note));
  return jsonb_build_object('approval_id', target.id, 'task_id', target.task_id, 'status', p_status, 'task_status', next_task_status);
end;
$$;

-- ---------------------------------------------------------------------------
-- RUN-03 · Lease expirado respeita max_attempts.
-- Job que estoura o tempo repetidamente vira 'dead' em vez de voltar à fila para sempre.
-- ---------------------------------------------------------------------------
create or replace function public.claim_next_job(p_worker_id text, p_lock_minutes integer default 10)
returns setof public.jobs language plpgsql security definer set search_path = public as $$
declare claimed_id uuid;
begin
  update public.jobs
    set status = case when attempt >= max_attempts then 'dead'::public.job_status else 'queued'::public.job_status end,
        completed_at = case when attempt >= max_attempts then now() else completed_at end,
        locked_at = null, locked_by = null,
        run_after = now() + make_interval(secs => least(3600, 15 * power(2, greatest(attempt - 1, 0)))::integer),
        last_error = jsonb_build_object('code', 'LEASE_EXPIRED', 'attempt', attempt, 'max_attempts', max_attempts, 'at', now())
    where status = 'running' and locked_at < now() - make_interval(mins => p_lock_minutes);
  select id into claimed_id from public.jobs where status = 'queued' and run_after <= now()
    order by priority desc, created_at asc for update skip locked limit 1;
  if claimed_id is null then return; end if;
  return query update public.jobs set status = 'running', locked_at = now(), locked_by = p_worker_id, attempt = attempt + 1
    where id = claimed_id returning *;
end; $$;

revoke all on function public.claim_next_job(text,integer) from public, anon, authenticated;
grant execute on function public.claim_next_job(text,integer) to service_role;
revoke all on function public.record_task_created_activity() from public, anon, authenticated;
revoke all on function public.resolve_task_approval(uuid,uuid,text,text) from public, anon;
grant execute on function public.resolve_task_approval(uuid,uuid,text,text) to authenticated;
