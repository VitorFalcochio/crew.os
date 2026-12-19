-- Reverte 202612180003_chat_artifacts.sql. ATENÇÃO: apaga o registro dos arquivos gerados, e sem ele não há
-- como baixá-los. Os arquivos e o bucket ficam: o Supabase só permite removê-los pela API ou pelo painel
-- (Storage > artifacts > esvaziar e excluir).
drop table if exists public.artifacts;
