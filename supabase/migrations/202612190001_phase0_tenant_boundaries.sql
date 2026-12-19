-- Phase 0: authorization and relational tenant integrity, including service-role writes.
-- Transactional and fail-closed: inconsistent existing rows abort validation. No rows are deleted.
begin;

create or replace function public.can_operate_organization(target_organization_id uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (
  select 1 from public.organization_members
  where organization_id = target_organization_id and user_id = auth.uid()
    and role in ('owner','admin','manager','member')
) $$;
revoke all on function public.can_operate_organization(uuid) from public, anon;
grant execute on function public.can_operate_organization(uuid) to authenticated, service_role;

drop policy if exists tasks_tenant_insert on public.tasks;
create policy tasks_tenant_insert on public.tasks for insert to authenticated
  with check (public.can_operate_organization(organization_id) and created_by = auth.uid());
drop policy if exists events_tenant_insert on public.automation_events;
create policy events_tenant_insert on public.automation_events for insert to authenticated
  with check (public.can_operate_organization(organization_id));
-- Memory is operational input, not a write surface for read-only members.
drop policy if exists memories_tenant on public.employee_memories;
create policy memories_tenant_select on public.employee_memories for select to authenticated
  using (public.is_organization_member(organization_id));
create policy memories_tenant_write on public.employee_memories for all to authenticated
  using (public.can_operate_organization(organization_id))
  with check (public.can_operate_organization(organization_id));

-- Administrative writers must also identify an authorized requester in this tenant.
-- Existing queued tasks are revalidated by the worker, without rewriting their history.
create function public.validate_task_requester()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if not exists (select 1 from public.organization_members
    where organization_id=new.organization_id and user_id=new.created_by
      and role in ('owner','admin','manager','member')) then
    raise exception 'Task requester is not authorized in this organization' using errcode='23514';
  end if;
  return new;
end; $$;
revoke all on function public.validate_task_requester() from public, anon, authenticated;
create trigger p0_task_requester before insert or update of created_by on public.tasks
  for each row execute function public.validate_task_requester();

-- A revoked scheduler owner must not create fresh tasks through service-role credentials.
create or replace function public.enqueue_due_recurring_delegations(p_limit integer default 50)
returns integer language plpgsql security definer set search_path=public as $$
declare item public.recurring_delegations%rowtype; created_count integer := 0;
begin
  for item in select r.* from public.recurring_delegations r
    where r.active and r.next_run_at<=now() and exists (
      select 1 from public.organization_members m where m.organization_id=r.organization_id
        and m.user_id=r.created_by and m.role in ('owner','admin','manager','member'))
    order by r.next_run_at for update of r skip locked limit p_limit loop
    insert into public.tasks (organization_id,employee_id,title,description,priority,status,due_at,requires_approval,created_by,input_data)
    values (item.organization_id,item.employee_id,item.title,item.description,item.priority,'recebida',null,item.requires_approval,item.created_by,jsonb_build_object('recurring_delegation_id',item.id,'scheduled_for',item.next_run_at));
    update public.recurring_delegations set next_run_at=greatest(now(),next_run_at)+make_interval(mins=>cadence_minutes) where id=item.id;
    created_count := created_count+1;
  end loop;
  return created_count;
end; $$;
revoke all on function public.enqueue_due_recurring_delegations(integer) from public,anon,authenticated;
grant execute on function public.enqueue_due_recurring_delegations(integer) to service_role;

-- Tenant identities cannot be transferred: this also protects children without an org column.
create or replace function public.reject_tenant_transfer()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.organization_id is distinct from old.organization_id then
    raise exception 'organization_id is immutable' using errcode = '23514';
  end if;
  return new;
end; $$;
revoke all on function public.reject_tenant_transfer() from public, anon, authenticated;

-- Strengthen EVERY existing scalar FK between org-scoped public tables with a composite FK.
-- Keep original FKs, including their delete semantics, for backward-compatible callers.
do $$
declare item record; delete_rule text; constraint_name text;
begin
  for item in
    select c.relname as table_name from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
      and exists (select 1 from pg_attribute a where a.attrelid=c.oid and a.attname='organization_id' and not a.attisdropped)
      and exists (select 1 from pg_attribute a where a.attrelid=c.oid and a.attname='id' and not a.attisdropped)
  loop
    execute format('create unique index %I on public.%I (organization_id,id)', 'p0_identity_'||item.table_name, item.table_name);
    execute format('create trigger p0_immutable_tenant before update of organization_id on public.%I for each row execute function public.reject_tenant_transfer()', item.table_name);
  end loop;

  for item in
    select child.relname as child_table, parent.relname as parent_table,
      child_col.attname as child_column, fk.confdeltype as delete_type
    from pg_constraint fk
    join pg_class child on child.oid=fk.conrelid
    join pg_namespace ns on ns.oid=child.relnamespace
    join pg_class parent on parent.oid=fk.confrelid
    join pg_namespace pn on pn.oid=parent.relnamespace
    join pg_attribute child_col on child_col.attrelid=child.oid and child_col.attnum=fk.conkey[1]
    join pg_attribute parent_col on parent_col.attrelid=parent.oid and parent_col.attnum=fk.confkey[1]
    where fk.contype='f' and cardinality(fk.conkey)=1 and ns.nspname='public' and pn.nspname='public'
      and parent_col.attname='id'
      and exists (select 1 from pg_attribute a where a.attrelid=child.oid and a.attname='organization_id' and not a.attisdropped)
      and exists (select 1 from pg_attribute a where a.attrelid=parent.oid and a.attname='organization_id' and not a.attisdropped)
  loop
    delete_rule := case item.delete_type
      when 'c' then 'cascade'
      when 'n' then format('set null (%I)', item.child_column)
      when 'r' then 'restrict'
      else 'no action' end;
    constraint_name := 'p0_tenant_'||item.child_table||'_'||item.child_column;
    execute format('alter table public.%I add constraint %I foreign key (organization_id,%I) references public.%I (organization_id,id) on delete %s not valid',
      item.child_table, constraint_name, item.child_column, item.parent_table, delete_rule);
    execute format('alter table public.%I validate constraint %I', item.child_table, constraint_name);
  end loop;
end; $$;

-- Children inheriting tenant identity from a parent cannot refer to foreign employees/tasks.
create or replace function public.validate_inherited_tenant()
returns trigger language plpgsql security definer set search_path = public as $$
declare tenant uuid; previous_tenant uuid; employee uuid;
begin
  if tg_table_name = 'task_steps' then
    select organization_id into tenant from public.tasks where id=new.task_id;
    if tg_op='UPDATE' then select organization_id into previous_tenant from public.tasks where id=old.task_id; end if;
    employee := new.employee_id;
  elsif tg_table_name = 'messages' then
    select organization_id, employee_id into tenant, employee from public.conversations where id=new.conversation_id;
    if tg_op='UPDATE' then select organization_id into previous_tenant from public.conversations where id=old.conversation_id; end if;
    if new.sender_type='employee' and new.sender_id is distinct from employee then
      raise exception 'Message employee does not own conversation' using errcode='23514';
    end if;
    if new.sender_type='user' and not exists (select 1 from public.conversations where id=new.conversation_id and created_by=new.sender_id) then
      raise exception 'Message user does not own conversation' using errcode='23514';
    end if;
  elsif tg_table_name = 'employee_tools' then
    select organization_id into tenant from public.digital_employees where id=new.employee_id;
    if tg_op='UPDATE' then select organization_id into previous_tenant from public.digital_employees where id=old.employee_id; end if;
  elsif tg_table_name = 'briefing_items' then
    select organization_id into tenant from public.crew_briefings where id=new.briefing_id;
    if tg_op='UPDATE' then select organization_id into previous_tenant from public.crew_briefings where id=old.briefing_id; end if;
    employee := new.employee_id;
  end if;
  if tenant is null or (previous_tenant is not null and previous_tenant<>tenant)
    or (employee is not null and not exists (select 1 from public.digital_employees where id=employee and organization_id=tenant)) then
    raise exception 'Invalid inherited tenant reference' using errcode='23514';
  end if;
  return new;
end; $$;
revoke all on function public.validate_inherited_tenant() from public, anon, authenticated;
create trigger p0_inherited_tenant before insert or update on public.task_steps for each row execute function public.validate_inherited_tenant();
create trigger p0_inherited_tenant before insert or update on public.messages for each row execute function public.validate_inherited_tenant();
create trigger p0_inherited_tenant before insert or update on public.employee_tools for each row execute function public.validate_inherited_tenant();
create trigger p0_inherited_tenant before insert or update on public.briefing_items for each row execute function public.validate_inherited_tenant();

-- Validate existing inherited links as well: no silent grandfathering of cross-tenant data.
do $$ begin
  if exists (select 1 from public.task_steps s join public.tasks t on t.id=s.task_id join public.digital_employees e on e.id=s.employee_id where t.organization_id<>e.organization_id)
    or exists (select 1 from public.briefing_items b join public.crew_briefings c on c.id=b.briefing_id join public.digital_employees e on e.id=b.employee_id where c.organization_id<>e.organization_id)
    or exists (select 1 from public.messages m join public.conversations c on c.id=m.conversation_id where
      (m.sender_type='employee' and m.sender_id is distinct from c.employee_id)
      or (m.sender_type='user' and m.sender_id is distinct from c.created_by)) then
    raise exception 'Existing cross-tenant/private references require manual reconciliation before Phase 0';
  end if;
end; $$;

commit;
