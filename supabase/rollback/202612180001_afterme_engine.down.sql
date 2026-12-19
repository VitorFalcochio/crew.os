-- Reverte 202612180001_afterme_engine.sql. ATENÇÃO: devolve as policies antigas (conversas visíveis à
-- empresa toda) e apaga autor, canal e detalhes de consumo. As mensagens são preservadas.
drop index if exists public.idx_provider_runs_org_created;
alter table public.provider_runs drop column if exists conversation_id, drop column if exists user_id, drop column if exists operation, drop column if exists model, drop column if exists cached_input_tokens, drop column if exists reasoning_tokens;

drop trigger if exists messages_touch_conversation on public.messages;
drop function if exists public.touch_conversation();
drop policy if exists messages_own_insert on public.messages;
create policy messages_tenant_insert on public.messages for insert with check (
  exists(select 1 from public.conversations c where c.id=conversation_id and public.is_organization_member(c.organization_id))
);
drop index if exists public.idx_messages_conversation;

drop policy if exists conversations_own_select on public.conversations;
drop policy if exists conversations_own_insert on public.conversations;
create policy conversations_tenant on public.conversations for all using (public.is_organization_member(organization_id)) with check (public.is_organization_member(organization_id));
alter table public.conversations drop constraint if exists conversations_one_per_channel;
alter table public.conversations drop column if exists created_by, drop column if exists channel;
