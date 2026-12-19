-- Reverte 202612180002_default_team.sql: volta a função que exige de 1 a 3 modelos escolhidos.
-- Os funcionários já incluídos nas empresas NÃO são apagados (apagar levaria junto as conversas deles),
-- nem os modelos de Marta e Rafael, que só deixam de ser publicados.
-- drop + create: create or replace não remove o default de p_template_ids.
drop function public.create_organization_with_owner(text,text,text,text,uuid[],jsonb);
create or replace function public.create_organization_with_owner(
  p_name text,
  p_slug text,
  p_industry text,
  p_size text,
  p_template_ids uuid[],
  p_context jsonb default '{}'
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid := auth.uid();
  new_organization_id uuid;
  valid_template_count integer;
begin
  if current_user_id is null then raise exception 'AUTHENTICATION_REQUIRED'; end if;
  if length(trim(p_name)) < 2 then raise exception 'INVALID_ORGANIZATION_NAME'; end if;
  if coalesce(array_length(p_template_ids, 1), 0) not between 1 and 3 then raise exception 'EMPLOYEE_LIMIT_EXCEEDED'; end if;
  select count(*) into valid_template_count from public.employee_templates where id = any(p_template_ids) and published = true;
  if valid_template_count <> array_length(p_template_ids, 1) then raise exception 'INVALID_EMPLOYEE_TEMPLATE'; end if;

  insert into public.organizations (name, slug, industry, size, owner_id)
  values (trim(p_name), lower(trim(p_slug)), nullif(trim(p_industry), ''), p_size, current_user_id)
  returning id into new_organization_id;

  insert into public.organization_members (organization_id, user_id, role, permissions)
  values (new_organization_id, current_user_id, 'owner', '{"all":true}');

  insert into public.digital_employees (organization_id, template_id, name, role_name, department, seniority, description, status, monthly_price, configuration)
  select new_organization_id, template.id, template.name, template.role_name, template.department,
    case when template.monthly_price >= 149 then 'Especialista' else 'Pleno' end,
    template.description, 'configurando', template.monthly_price,
    jsonb_build_object('onboarding_context', p_context, 'skills', template.skills, 'tools', template.default_tools, 'instructions', template.default_instructions)
  from public.employee_templates template where template.id = any(p_template_ids) and template.published = true;

  insert into public.employee_tools (employee_id, tool_id, permissions, configuration, enabled)
  select employee.id, tool.id, template.default_permissions, '{}', true
  from public.digital_employees employee
  join public.employee_templates template on template.id = employee.template_id
  cross join lateral jsonb_array_elements_text(template.default_tools) as tool_keys(tool_key)
  join public.tools tool on tool.key = tool_keys.tool_key
  where employee.organization_id = new_organization_id
  on conflict (employee_id, tool_id) do nothing;

  insert into public.subscriptions (organization_id, plan, included_employees, additional_employees, base_price, additional_price, status, current_period_start, current_period_end)
  values (new_organization_id, 'crew_starter', 3, 0, 299, 79, 'trialing', now(), now() + interval '14 days');

  insert into public.activities (organization_id, activity_type, title, description, metadata)
  values (new_organization_id, 'organization_created', 'Empresa configurada', 'A equipe inicial foi contratada e está sendo configurada.', jsonb_build_object('employee_count', array_length(p_template_ids, 1)));
  insert into public.audit_logs (organization_id, actor_id, action, entity_type, entity_id, after_data)
  values (new_organization_id, current_user_id, 'create', 'organization', new_organization_id, jsonb_build_object('name', trim(p_name), 'templates', p_template_ids));
  return new_organization_id;
end;
$$;
revoke all on function public.create_organization_with_owner(text,text,text,text,uuid[],jsonb) from public;
grant execute on function public.create_organization_with_owner(text,text,text,text,uuid[],jsonb) to authenticated;

drop function if exists public.provision_default_employees(uuid, jsonb);
update public.employee_templates set published = false where id in ('10000000-0000-0000-0000-000000000006','10000000-0000-0000-0000-000000000007');
alter table public.employee_templates drop column if exists seniority;
alter table public.employee_templates alter column monthly_price drop default;
alter table public.digital_employees alter column monthly_price drop default;
