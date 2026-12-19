-- Emergency rollback only: this restores the previous vulnerable policies/relations.
-- Keep writes disabled until the security migration has been restored.
begin;
drop trigger p0_task_requester on public.tasks;
drop function public.validate_task_requester();
drop trigger p0_inherited_tenant on public.task_steps;
drop trigger p0_inherited_tenant on public.messages;
drop trigger p0_inherited_tenant on public.employee_tools;
drop trigger p0_inherited_tenant on public.briefing_items;
drop function public.validate_inherited_tenant();
do $$ declare item record;
begin
  for item in select conrelid::regclass as relation,conname from pg_constraint where conname like 'p0_tenant_%' loop
    execute format('alter table %s drop constraint %I',item.relation,item.conname);
  end loop;
  for item in select tgrelid::regclass as relation from pg_trigger where tgname='p0_immutable_tenant' loop
    execute format('drop trigger p0_immutable_tenant on %s',item.relation);
  end loop;
  for item in select indexname from pg_indexes where schemaname='public' and indexname like 'p0_identity_%' loop
    execute format('drop index public.%I',item.indexname);
  end loop;
end; $$;
drop function public.reject_tenant_transfer();
drop policy tasks_tenant_insert on public.tasks;
create policy tasks_tenant_insert on public.tasks for insert with check (public.is_organization_member(organization_id) and created_by=auth.uid());
drop policy events_tenant_insert on public.automation_events;
create policy events_tenant_insert on public.automation_events for insert with check (public.is_organization_member(organization_id));
drop policy memories_tenant_select on public.employee_memories;
drop policy memories_tenant_write on public.employee_memories;
create policy memories_tenant on public.employee_memories for all using (public.is_organization_member(organization_id)) with check (public.is_organization_member(organization_id));
drop function public.can_operate_organization(uuid);
create or replace function public.enqueue_due_recurring_delegations(p_limit integer default 50)
returns integer language plpgsql security definer set search_path=public as $$
declare item public.recurring_delegations%rowtype; created_count integer := 0;
begin
  for item in select * from public.recurring_delegations where active and next_run_at<=now() order by next_run_at for update skip locked limit p_limit loop
    insert into public.tasks (organization_id,employee_id,title,description,priority,status,due_at,requires_approval,created_by,input_data)
    values (item.organization_id,item.employee_id,item.title,item.description,item.priority,'recebida',null,item.requires_approval,item.created_by,jsonb_build_object('recurring_delegation_id',item.id,'scheduled_for',item.next_run_at));
    update public.recurring_delegations set next_run_at=greatest(now(),next_run_at)+make_interval(mins=>cadence_minutes) where id=item.id;
    created_count := created_count+1;
  end loop;
  return created_count;
end; $$;
revoke all on function public.enqueue_due_recurring_delegations(integer) from public,anon,authenticated;
grant execute on function public.enqueue_due_recurring_delegations(integer) to service_role;
commit;
