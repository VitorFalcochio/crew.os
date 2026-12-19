-- Local Phase 1. Apply remotely only after staging validation and explicit production authorization.
begin;
alter table public.tasks add column skill_id text, add column skill_version text, add column skill_input jsonb;
alter table public.tasks add constraint runtime_skill_binding check (
  (skill_id is null and skill_version is null and skill_input is null) or
  (skill_id is not null and skill_version is not null and skill_input is not null and jsonb_typeof(skill_input)='object'));

create table public.skill_executions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  task_id uuid not null, employee_id uuid not null, actor_id uuid not null,
  skill_id text not null, skill_version text not null, skill_input jsonb not null,
  owner_token uuid not null default gen_random_uuid(), correlation_id uuid not null default gen_random_uuid(),
  origin text not null check(origin in ('chat','worker')),
  status text not null default 'running' check(status in ('running','succeeded','failed')),
  started_at timestamptz not null default clock_timestamp(), completed_at timestamptz,
  duration_ms bigint, tools jsonb not null default '[]', output jsonb, error_code text,
  foreign key(organization_id,task_id) references public.tasks(organization_id,id) on delete cascade,
  foreign key(organization_id,employee_id) references public.digital_employees(organization_id,id),
  unique(organization_id,id)
);
create unique index runtime_one_owner on public.skill_executions(task_id) where status='running';
alter table public.skill_executions enable row level security;
create policy runtime_read on public.skill_executions for select to authenticated using (
  public.is_organization_member(organization_id) and actor_id=auth.uid());
revoke all on public.skill_executions from public,anon,authenticated,service_role;
grant select on public.skill_executions to authenticated,service_role;

create function public.guard_runtime_task() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if tg_op='INSERT' then
    if new.skill_id is not null and new.status='concluida' then raise exception 'Task requires validated skill execution' using errcode='23514'; end if;
    return new;
  end if;
  if exists(select 1 from public.skill_executions where task_id=old.id) and
    (new.skill_id,new.skill_version,new.skill_input,new.employee_id,new.created_by) is distinct from
    (old.skill_id,old.skill_version,old.skill_input,old.employee_id,old.created_by) then
    raise exception 'Runtime snapshot is immutable' using errcode='23514';
  end if;
  if new.skill_id is not null and new.status='concluida' and old.status is distinct from new.status
    and not exists(select 1 from public.skill_executions where task_id=new.id and organization_id=new.organization_id
      and skill_id=new.skill_id and skill_version=new.skill_version and skill_input=new.skill_input and status='succeeded' and output is not null) then
    raise exception 'Task requires validated skill execution' using errcode='23514';
  end if;
  return new;
end; $$;
create trigger runtime_task_guard before insert or update on public.tasks for each row execute function public.guard_runtime_task();

-- Invoker identity is intentional: finalization RPC runs as its owner; API/service writers do not.
create function public.guard_runtime_completion() returns trigger language plpgsql set search_path=public as $$
begin
  if new.skill_id is not null and new.status='concluida' and old.status is distinct from new.status
    and current_user in ('authenticated','anon','service_role') then
    raise exception 'Task requires validated skill finalization RPC' using errcode='23514';
  end if;
  return new;
end; $$;
create trigger runtime_completion_guard before update on public.tasks for each row execute function public.guard_runtime_completion();

create function public.runtime_employee_allowed(p_org uuid,p_employee uuid,p_skill text) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.digital_employees where id=p_employee and organization_id=p_org and configuration->>'brainKey'='ana-financeiro')
    and not exists(select 1 from public.employee_permissions where organization_id=p_org and employee_id=p_employee and allowed=false
      and (capability='finance.accountsPayable.list' or (p_skill='analisar_fluxo_de_caixa' and capability in ('finance.accountsReceivable.list','finance.cashFlow.read'))))
$$;

create function public.claim_skill_execution(p_organization uuid,p_task uuid,p_actor uuid,p_origin text)
returns setof public.skill_executions language plpgsql security definer set search_path=public as $$
declare t public.tasks%rowtype; e public.skill_executions%rowtype;
begin
  select * into t from public.tasks where id=p_task and organization_id=p_organization for update;
  if not found or t.created_by<>p_actor or not exists(select 1 from public.organization_members where organization_id=p_organization and user_id=p_actor and role in ('owner','admin','manager','member')) then
    raise exception 'Runtime permission denied' using errcode='42501';
  end if;
  if t.status in ('concluida','cancelada','aguardando_aprovacao') or exists(select 1 from public.approvals where task_id=t.id and status='pendente') then
    raise exception 'Task is terminal or awaiting approval' using errcode='23514';
  end if;
  if not public.runtime_employee_allowed(p_organization,t.employee_id,t.skill_id) then raise exception 'Employee capability denied' using errcode='42501'; end if;
  if t.skill_id not in ('consultar_despesas','analisar_fluxo_de_caixa') or t.skill_id is null or t.skill_version<>'1.0.0' or t.skill_input<>'{}'::jsonb then
    raise exception 'Skill binding unavailable' using errcode='23514';
  end if;
  if exists(select 1 from public.skill_executions where task_id=t.id and status='running') then return; end if;
  insert into public.skill_executions(organization_id,task_id,employee_id,actor_id,skill_id,skill_version,skill_input,origin)
    values(t.organization_id,t.id,t.employee_id,p_actor,t.skill_id,t.skill_version,t.skill_input,p_origin) returning * into e;
  update public.tasks set status='executando',started_at=coalesce(started_at,now()) where id=t.id;
  return next e;
end; $$;

create function public.finish_skill_execution(p_organization uuid,p_execution uuid,p_token uuid,p_status text,p_output jsonb,p_error text,p_tools jsonb)
returns void language plpgsql security definer set search_path=public as $$
declare e public.skill_executions%rowtype; t public.tasks%rowtype;
begin
  -- Same lock order as claim: task first, execution second.
  select task_id into e.task_id from public.skill_executions where id=p_execution and organization_id=p_organization;
  select * into t from public.tasks where id=e.task_id and organization_id=p_organization for update;
  select * into e from public.skill_executions where id=p_execution and organization_id=p_organization for update;
  if e.id is null or e.owner_token<>p_token or e.status<>'running' then raise exception 'Execution ownership lost' using errcode='42501'; end if;
  if p_status not in ('succeeded','failed') then raise exception 'Invalid result'; end if;
  if p_status='succeeded' then
    if t.status<>'executando' or not public.runtime_employee_allowed(p_organization,e.employee_id,e.skill_id) or not exists(select 1 from public.organization_members where organization_id=p_organization and user_id=e.actor_id and role in ('owner','admin','manager','member'))
      or exists(select 1 from public.approvals where task_id=t.id and status='pendente') then raise exception 'Runtime permission or task state changed' using errcode='42501'; end if;
    if p_output is null or jsonb_typeof(p_output)<>'object' or coalesce(length(p_output->>'fonte'),0)=0 or jsonb_array_length(p_tools)<>1 or p_tools->>0<>e.skill_id
      or (e.skill_id='consultar_despesas' and (not(p_output ? 'categorias') or jsonb_array_length(p_output->'categorias')<1))
      or (e.skill_id='analisar_fluxo_de_caixa' and (not(p_output ? 'projecoes') or jsonb_array_length(p_output->'projecoes')<>5)) then
      raise exception 'Invalid skill output' using errcode='23514';
    end if;
  end if;
  update public.skill_executions set status=p_status,output=p_output,error_code=p_error,tools=p_tools,completed_at=clock_timestamp(),
    duration_ms=greatest(0,extract(epoch from (clock_timestamp()-started_at))*1000)::bigint where id=e.id;
  if t.status='executando' then
    update public.tasks set status=case when p_status='succeeded' then 'concluida'::public.task_status else 'falhou'::public.task_status end,
      output_data=p_output,error_data=case when p_error is null then null else jsonb_build_object('code',p_error) end,completed_at=now() where id=t.id;
  end if;
  insert into public.activities(organization_id,employee_id,task_id,activity_type,title,description,metadata)
    values(p_organization,e.employee_id,t.id,'skill_execution',case when p_status='succeeded' then 'Skill executada' else 'Skill falhou' end,e.skill_id,
      jsonb_build_object('executionId',e.id,'correlationId',e.correlation_id,'skillVersion',e.skill_version,'status',p_status));
end; $$;
revoke all on function public.guard_runtime_task() from public,anon,authenticated;
revoke all on function public.guard_runtime_completion() from public,anon,authenticated;
revoke all on function public.runtime_employee_allowed(uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.claim_skill_execution(uuid,uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.finish_skill_execution(uuid,uuid,uuid,text,jsonb,text,jsonb) from public,anon,authenticated;
grant execute on function public.claim_skill_execution(uuid,uuid,uuid,text) to service_role;
grant execute on function public.finish_skill_execution(uuid,uuid,uuid,text,jsonb,text,jsonb) to service_role;
commit;
