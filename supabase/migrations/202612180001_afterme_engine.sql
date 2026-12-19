-- Afterme Engine · fase 1 — conversas persistidas e consumo de IA.
-- Aditiva: nenhuma tabela ou coluna é removida. Rollback em supabase/rollback.

-- ---------------------------------------------------------------------------
-- conversations: uma por pessoa, funcionário e canal (direct = /chat/ana, team = /chat/geral).
-- A policy anterior deixava qualquer membro ler e alterar as conversas dos colegas.
-- ---------------------------------------------------------------------------
alter table public.conversations
  add column if not exists created_by uuid default auth.uid(),
  add column if not exists channel text not null default 'direct' check (channel in ('direct','team'));
alter table public.conversations drop constraint if exists conversations_one_per_channel;
alter table public.conversations add constraint conversations_one_per_channel unique (organization_id, employee_id, created_by, channel);

drop policy if exists conversations_tenant on public.conversations;
create policy conversations_own_select on public.conversations for select
  using (created_by = auth.uid() and public.is_organization_member(organization_id));
create policy conversations_own_insert on public.conversations for insert with check (
  created_by = auth.uid()
  and exists (select 1 from public.organization_members m where m.organization_id = conversations.organization_id and m.user_id = auth.uid() and m.role <> 'viewer')
  and exists (select 1 from public.digital_employees e where e.id = conversations.employee_id and e.organization_id = conversations.organization_id)
);

-- ---------------------------------------------------------------------------
-- messages: cada pessoa grava só a própria fala, na própria conversa. A fala do funcionário é gravada
-- pelo servidor (service role): antes, um membro podia inserir uma mensagem "da Ana".
-- As subconsultas passam pela RLS de conversations, que já limita ao dono.
-- ---------------------------------------------------------------------------
create index if not exists idx_messages_conversation on public.messages(conversation_id, created_at desc);
drop policy if exists messages_tenant_insert on public.messages;
create policy messages_own_insert on public.messages for insert with check (
  sender_type = 'user' and sender_id = auth.uid() and metadata = '{}'::jsonb
  and exists (
    select 1 from public.conversations c
    join public.organization_members m on m.organization_id = c.organization_id and m.user_id = auth.uid() and m.role <> 'viewer'
    where c.id = messages.conversation_id and c.created_by = auth.uid()
  )
);

create or replace function public.touch_conversation()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.conversations set updated_at = now() where id = new.conversation_id;
  return new;
end; $$;
revoke all on function public.touch_conversation() from public, anon, authenticated;
drop trigger if exists messages_touch_conversation on public.messages;
create trigger messages_touch_conversation after insert on public.messages for each row execute function public.touch_conversation();

-- ---------------------------------------------------------------------------
-- provider_runs: consumo por conversa. Leitura continua restrita a managers; escrita, ao servidor.
-- ---------------------------------------------------------------------------
alter table public.provider_runs
  add column if not exists conversation_id uuid references public.conversations on delete set null,
  add column if not exists user_id uuid,
  add column if not exists operation text not null default 'plan',
  add column if not exists model text,
  add column if not exists cached_input_tokens integer,
  add column if not exists reasoning_tokens integer;
create index if not exists idx_provider_runs_org_created on public.provider_runs(organization_id, created_at desc);
