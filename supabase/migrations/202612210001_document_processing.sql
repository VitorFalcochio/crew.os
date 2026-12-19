-- Local only. Staging required before production. Reuses private artifacts and runtime ownership.
begin;
create or replace function public.runtime_employee_allowed(p_org uuid,p_employee uuid,p_skill text) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.digital_employees where id=p_employee and organization_id=p_org and configuration->>'brainKey'='ana-financeiro')
    and not exists(select 1 from public.employee_permissions where organization_id=p_org and employee_id=p_employee and allowed=false
      and (capability='finance.accountsPayable.list' or (p_skill='processar_documento' and capability='finance.documents.read') or (p_skill='analisar_fluxo_de_caixa' and capability in ('finance.accountsReceivable.list','finance.cashFlow.read'))))
$$;

create or replace function public.claim_skill_execution(p_organization uuid,p_task uuid,p_actor uuid,p_origin text)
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
  if t.skill_id not in ('consultar_despesas','analisar_fluxo_de_caixa','processar_documento') or t.skill_id is null or t.skill_version<>'1.0.0' or (t.skill_id<>'processar_documento' and t.skill_input<>'{}'::jsonb) then
    raise exception 'Skill binding unavailable' using errcode='23514';
  end if;
  if t.skill_id='processar_documento' and (
    jsonb_typeof(t.skill_input)<>'object' or (t.skill_input - 'documentId')<>'{}'::jsonb or not exists(
      select 1 from artifacts where id::text=t.skill_input->>'documentId' and organization_id=p_organization
        and created_by=p_actor and employee_id=t.employee_id and kind in ('pdf','image'))
    ) then raise exception 'Document access denied' using errcode='42501'; end if;
  if exists(select 1 from public.skill_executions where task_id=t.id and status='running') then return; end if;
  insert into public.skill_executions(organization_id,task_id,employee_id,actor_id,skill_id,skill_version,skill_input,origin)
    values(t.organization_id,t.id,t.employee_id,p_actor,t.skill_id,t.skill_version,t.skill_input,p_origin) returning * into e;
  update public.tasks set status='executando',started_at=coalesce(started_at,now()) where id=t.id;
  return next e;
end; $$;

create or replace function public.finish_skill_execution(p_organization uuid,p_execution uuid,p_token uuid,p_status text,p_output jsonb,p_error text,p_tools jsonb)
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
  if p_status='succeeded' and e.skill_id='processar_documento' and (
    coalesce(p_output->'document'->>'documentId','')<>e.skill_input->>'documentId'
    or coalesce(p_output->'document'->>'taskId','')<>t.id::text
    or coalesce(p_output->'document'->>'requiresApproval','')<>'true'
    or coalesce(p_output->'document'->>'hash','') !~ '^[a-f0-9]{64}$'
    or coalesce(jsonb_typeof(p_output->'document'->'fields'),'')<>'object'
    or coalesce(jsonb_typeof(p_output->'document'->'warnings'),'')<>'array'
    or not exists(select 1 from artifacts where id::text=e.skill_input->>'documentId' and organization_id=p_organization and created_by=e.actor_id and employee_id=e.employee_id)
  ) then raise exception 'Invalid document output' using errcode='23514'; end if;
  update public.skill_executions set status=p_status,output=p_output,error_code=p_error,tools=p_tools,completed_at=clock_timestamp(),
    duration_ms=greatest(0,extract(epoch from (clock_timestamp()-started_at))*1000)::bigint where id=e.id;
  if t.status='executando' then
    update public.tasks set status=case when p_status='succeeded' then 'concluida'::public.task_status else 'falhou'::public.task_status end,
      output_data=case when e.skill_id='processar_documento' then jsonb_build_object('documentId',e.skill_input->>'documentId','requiresApproval',true) else p_output end,error_data=case when p_error is null then null else jsonb_build_object('code',p_error) end,completed_at=now() where id=t.id;
  end if;
  insert into public.activities(organization_id,employee_id,task_id,activity_type,title,description,metadata)
    values(p_organization,e.employee_id,t.id,'skill_execution',case when p_status='succeeded' then 'Skill executada' else 'Skill falhou' end,e.skill_id,
      jsonb_build_object('executionId',e.id,'correlationId',e.correlation_id,'skillVersion',e.skill_version,'status',p_status));
end; $$;

-- Financial entry creation is a separate, explicit human approval. Never called by a model tool.
create unique index document_entry_once on public.financial_accounts(organization_id,(metadata->>'documentHash')) where source='document-review';
create function public.approve_document_entry(p_organization uuid,p_task uuid,p_actor uuid,p_review jsonb)
returns uuid language plpgsql security definer set search_path=public as $$
declare t public.tasks%rowtype; e public.skill_executions%rowtype; account public.financial_accounts%rowtype; approval_id uuid; entry_id uuid; doc_hash text;
begin
  select * into t from tasks where id=p_task and organization_id=p_organization for update;
  if not found or t.created_by<>p_actor or t.skill_id<>'processar_documento' or t.status<>'concluida'
    or not exists(select 1 from organization_members where organization_id=p_organization and user_id=p_actor and role in ('owner','admin','manager'))
    or not runtime_employee_allowed(p_organization,t.employee_id,'processar_documento')
    or exists(select 1 from employee_permissions where organization_id=p_organization and employee_id=t.employee_id and capability='finance.documents.record' and allowed=false)
    or exists(select 1 from approvals where task_id=t.id and status='pendente') then raise exception 'Document approval denied' using errcode='42501'; end if;
  select * into e from skill_executions where task_id=t.id and organization_id=p_organization and actor_id=p_actor and status='succeeded' order by completed_at desc limit 1;
  if e.id is null or not exists(select 1 from artifacts where id::text=e.skill_input->>'documentId' and organization_id=p_organization and created_by=p_actor and employee_id=t.employee_id) then raise exception 'Document access denied' using errcode='42501'; end if;
  if jsonb_typeof(p_review) is distinct from 'object' or coalesce(length(trim(p_review->>'beneficiary')),0)<2 or length(p_review->>'beneficiary')>180
    or coalesce(jsonb_typeof(p_review->'amount'),'')<>'number' or (p_review->>'amount')::numeric<0.01 or (p_review->>'amount')::numeric>999999999
    or (p_review->>'amount')::numeric<>round((p_review->>'amount')::numeric,2)
    or coalesce(p_review->>'dueDate','') !~ '^\d{4}-\d{2}-\d{2}$'
    or coalesce(length(trim(p_review->>'category')),0)<1 or length(p_review->>'category')>100
    then raise exception 'Invalid document review' using errcode='23514'; end if;
  perform (p_review->>'dueDate')::date;
  doc_hash=e.output->'document'->>'hash';
  -- Hash serializes duplicate uploads as well as repeated clicks on this task.
  perform pg_advisory_xact_lock(hashtextextended(p_organization::text||doc_hash,0));
  select * into account from financial_accounts where organization_id=p_organization and source='document-review' and metadata->>'documentHash'=doc_hash;
  if found then
    if account.metadata->'review' is distinct from p_review then raise exception 'Document already recorded with another review' using errcode='23514'; end if;
    return account.id;
  end if;
  insert into approvals(organization_id,task_id,employee_id,action_type,title,description,risk_level,payload,status,resolved_at,resolved_by)
    values(p_organization,t.id,t.employee_id,'document.entry.create','Documento conferido','Lançamento interno aprovado explicitamente pelo usuário','baixo',jsonb_build_object('review',p_review,'documentId',e.skill_input->>'documentId'),'aprovada',now(),p_actor) returning id into approval_id;
  insert into financial_accounts(organization_id,external_id,customer_name,document,amount,due_date,direction,status,source,metadata)
    values(p_organization,t.id::text,p_review->>'beneficiary',e.output->'document'->'fields'->>'documentNumber',round((p_review->>'amount')::numeric,2),(p_review->>'dueDate')::date,'payable',case when (p_review->>'dueDate')::date<current_date then 'overdue' else 'open' end,'document-review',jsonb_build_object('documentHash',doc_hash,'approvalId',approval_id,'review',p_review)) returning id into entry_id;
  insert into activities(organization_id,employee_id,task_id,activity_type,title,description,metadata)
    values(p_organization,t.employee_id,t.id,'document_approval','Lançamento aprovado','Conta a pagar registrada após conferência; nenhum pagamento enviado',jsonb_build_object('actorId',p_actor,'executionId',e.id,'correlationId',e.correlation_id,'approvalId',approval_id,'accountId',entry_id));
  return entry_id;
end; $$;
revoke all on function public.approve_document_entry(uuid,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.approve_document_entry(uuid,uuid,uuid,jsonb) to service_role;
commit;
