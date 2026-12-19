-- Equipe padrão: toda empresa tem todos os funcionários publicados no catálogo, sem contratação.
-- Aditiva: não altera nem remove funcionário, conversa, tarefa, permissão ou configuração existente.
-- Rollback em supabase/rollback.

-- ---------------------------------------------------------------------------
-- Catálogo. O nível deixa de ser deduzido do preço, e o preço individual deixa de existir no produto:
-- as colunas monthly_price ficam só pelo histórico (default 0, sem leitura no código).
-- ---------------------------------------------------------------------------
alter table public.employee_templates add column if not exists seniority text not null default 'Pleno';
alter table public.employee_templates alter column monthly_price set default 0;
alter table public.digital_employees alter column monthly_price set default 0;
update public.employee_templates set seniority = 'Especialista' where id = '10000000-0000-0000-0000-000000000001';

-- Marta e Rafael só existiam no aplicativo. Mesmo conteúdo em supabase/seed.sql.
insert into public.employee_templates (id,name,role_name,department,industry,description,skills,default_tools,default_permissions,default_instructions,seniority,published) values
('10000000-0000-0000-0000-000000000006','Marta','Especialista Fiscal','Financeiro',null,'Revisa obrigações e organiza documentos fiscais com rastreabilidade.','["Tributos","Obrigações","Documentos fiscais"]','["consult_documents"]','{"submit_tax_obligation":"approval_required"}','Cite o documento de origem, explicite incertezas e nunca transmita obrigações sem revisão humana.','Sênior',true),
('10000000-0000-0000-0000-000000000007','Rafael','Vendedor Imobiliário','Comercial',null,'Qualifica compradores e acompanha oportunidades imobiliárias.','["Imóveis","Qualificação","Follow-up"]','["list_customers","send_message"]','{"send_message":"approval_required","submit_offer":"approval_required"}','Use apenas dados confirmados do imóvel e nunca envie proposta ou reserva sem aprovação.','Especialista',true)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Inclui na empresa só quem falta. Pode rodar quantas vezes for preciso: a linha da empresa fica
-- travada, então duas execuções simultâneas não duplicam ninguém. Estar na equipe não concede acesso:
-- employee_permissions continua vazio (negado) e as ações externas seguem pedindo aprovação.
-- Ao publicar um funcionário novo: select public.provision_default_employees(id) from public.organizations;
-- ---------------------------------------------------------------------------
create or replace function public.provision_default_employees(p_organization_id uuid, p_context jsonb default null)
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_context jsonb;
  v_created integer;
begin
  perform 1 from public.organizations where id = p_organization_id for update;
  if not found then raise exception 'ORGANIZATION_NOT_FOUND'; end if;

  v_context := coalesce(p_context, (
    select e.configuration -> 'onboarding_context' from public.digital_employees e
    where e.organization_id = p_organization_id and e.configuration ? 'onboarding_context' order by e.created_at limit 1
  ), '{}'::jsonb);

  with created as (
    insert into public.digital_employees (organization_id, template_id, name, role_name, department, seniority, description, status, configuration)
    select p_organization_id, t.id, t.name, t.role_name, t.department, t.seniority, t.description, 'disponivel',
      jsonb_build_object('onboarding_context', v_context, 'skills', t.skills, 'tools', t.default_tools, 'instructions', t.default_instructions)
    from public.employee_templates t
    where t.published and not exists (
      select 1 from public.digital_employees e where e.organization_id = p_organization_id
        and (e.template_id = t.id or (e.template_id is null and lower(trim(e.name)) = lower(t.name)))
    )
    returning id, template_id
  ), tooled as (
    insert into public.employee_tools (employee_id, tool_id, permissions, configuration, enabled)
    select created.id, tool.id, t.default_permissions, '{}', true
    from created
    join public.employee_templates t on t.id = created.template_id
    cross join lateral jsonb_array_elements_text(t.default_tools) as keys(tool_key)
    join public.tools tool on tool.key = keys.tool_key
    on conflict (employee_id, tool_id) do nothing
  )
  select count(*) into v_created from created;
  return v_created;
end;
$$;
revoke all on function public.provision_default_employees(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.provision_default_employees(uuid, jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- Empresa nova já nasce com a equipe completa. p_template_ids ficou sem efeito: continua na assinatura
-- para a versão anterior do aplicativo funcionar enquanto o deploy não termina.
-- ---------------------------------------------------------------------------
create or replace function public.create_organization_with_owner(
  p_name text,
  p_slug text,
  p_industry text,
  p_size text,
  p_template_ids uuid[] default null,
  p_context jsonb default '{}'
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid := auth.uid();
  new_organization_id uuid;
  team_size integer;
begin
  if current_user_id is null then raise exception 'AUTHENTICATION_REQUIRED'; end if;
  if length(trim(p_name)) < 2 then raise exception 'INVALID_ORGANIZATION_NAME'; end if;

  insert into public.organizations (name, slug, industry, size, owner_id)
  values (trim(p_name), lower(trim(p_slug)), nullif(trim(p_industry), ''), p_size, current_user_id)
  returning id into new_organization_id;

  insert into public.organization_members (organization_id, user_id, role, permissions)
  values (new_organization_id, current_user_id, 'owner', '{"all":true}');

  team_size := public.provision_default_employees(new_organization_id, coalesce(p_context, '{}'::jsonb));

  insert into public.subscriptions (organization_id, plan, included_employees, additional_employees, base_price, additional_price, status, current_period_start, current_period_end)
  values (new_organization_id, 'crew_starter', team_size, 0, 299, 0, 'trialing', now(), now() + interval '14 days');

  insert into public.activities (organization_id, activity_type, title, description, metadata)
  values (new_organization_id, 'organization_created', 'Empresa configurada', 'Toda a equipe digital está disponível.', jsonb_build_object('employee_count', team_size));
  insert into public.audit_logs (organization_id, actor_id, action, entity_type, entity_id, after_data)
  values (new_organization_id, current_user_id, 'create', 'organization', new_organization_id, jsonb_build_object('name', trim(p_name), 'employee_count', team_size));
  return new_organization_id;
end;
$$;

-- Empresas que já existem recebem quem falta.
select public.provision_default_employees(id) from public.organizations;
