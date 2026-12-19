-- Read-only. Run as database administrator against a backup/staging clone first.
begin transaction read only;
do $$
declare item record; violations bigint; total bigint := 0;
begin
  if current_setting('server_version_num')::int < 150000 then
    raise exception 'Phase 0 requires PostgreSQL 15+ (column-specific ON DELETE SET NULL)';
  end if;
  for item in
    select child.relname as child_table,parent.relname as parent_table,a.attname as column_name
    from pg_constraint fk
    join pg_class child on child.oid=fk.conrelid join pg_namespace ns on ns.oid=child.relnamespace
    join pg_class parent on parent.oid=fk.confrelid join pg_namespace pn on pn.oid=parent.relnamespace
    join pg_attribute a on a.attrelid=child.oid and a.attnum=fk.conkey[1]
    join pg_attribute b on b.attrelid=parent.oid and b.attnum=fk.confkey[1]
    where fk.contype='f' and cardinality(fk.conkey)=1 and ns.nspname='public' and pn.nspname='public' and b.attname='id'
      and exists(select 1 from pg_attribute where attrelid=child.oid and attname='organization_id' and not attisdropped)
      and exists(select 1 from pg_attribute where attrelid=parent.oid and attname='organization_id' and not attisdropped)
  loop
    execute format('select count(*) from public.%I c join public.%I p on p.id=c.%I where c.organization_id<>p.organization_id',item.child_table,item.parent_table,item.column_name) into violations;
    if violations>0 then raise notice 'Tenant mismatch %.% -> %: % rows',item.child_table,item.column_name,item.parent_table,violations; end if;
    total := total+violations;
  end loop;
  select count(*) into violations from public.task_steps s join public.tasks t on t.id=s.task_id join public.digital_employees e on e.id=s.employee_id where t.organization_id<>e.organization_id;
  total := total+violations; raise notice 'Inherited task_steps mismatches: %',violations;
  select count(*) into violations from public.briefing_items b join public.crew_briefings c on c.id=b.briefing_id join public.digital_employees e on e.id=b.employee_id where c.organization_id<>e.organization_id;
  total := total+violations; raise notice 'Inherited briefing_items mismatches: %',violations;
  select count(*) into violations from public.messages m join public.conversations c on c.id=m.conversation_id
    where (m.sender_type='employee' and m.sender_id is distinct from c.employee_id) or (m.sender_type='user' and m.sender_id is distinct from c.created_by);
  total := total+violations; raise notice 'Message ownership mismatches: %',violations;
  if total>0 then raise exception 'Phase 0 blocked: % invalid references. Reconcile ownership manually; do not delete automatically.',total; end if;
  raise notice 'Phase 0 preflight passed: no inconsistent tenant references';
end; $$;
rollback;
