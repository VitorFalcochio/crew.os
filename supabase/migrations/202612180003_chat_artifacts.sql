-- Arquivos gerados nas conversas (PDF, planilha, imagem). Aditiva. Rollback em supabase/rollback.

-- Registro de cada arquivo. Mesmo alcance da conversa: só quem pediu, e só enquanto for da empresa.
-- Escrita e exclusão: só o servidor (service role). Não há policy de insert/update/delete de propósito.
create table if not exists public.artifacts (
  id uuid primary key,
  organization_id uuid not null references public.organizations on delete cascade,
  employee_id uuid references public.digital_employees on delete set null,
  conversation_id uuid references public.conversations on delete set null,
  created_by uuid not null,
  name text not null check (char_length(name) between 1 and 200),
  kind text not null check (kind in ('pdf','spreadsheet','image')),
  size_bytes integer not null check (size_bytes > 0),
  storage_path text not null unique,
  preview jsonb not null default '[]',
  created_at timestamptz not null default now(),
  -- O arquivo mora sempre na pasta da própria empresa.
  constraint artifacts_path_in_organization check (storage_path like organization_id::text || '/%')
);
create index if not exists idx_artifacts_owner on public.artifacts(organization_id, created_by, created_at desc);
alter table public.artifacts enable row level security;
drop policy if exists artifacts_own_select on public.artifacts;
create policy artifacts_own_select on public.artifacts for select
  using (created_by = auth.uid() and public.is_organization_member(organization_id));

-- Bucket privado, sem policy em storage.objects: navegador nenhum fala com ele, nem com sessão válida.
-- O download passa por GET /api/artifacts/[id], que confere a linha acima antes de ler o arquivo.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('artifacts', 'artifacts', false, 15728640, array['application/pdf','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','image/png'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
