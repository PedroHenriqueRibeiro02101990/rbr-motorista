-- Desfaz 20261222-1700. Os arquivos enviados continuam no bucket cadastro-documentos (pasta convite/).
drop function if exists public.convite_cadastro_acao(uuid, text, uuid);
drop function if exists public.convite_cadastro_criar(text, text);
drop table if exists public.cadastro_convites_arquivos;
drop table if exists public.cadastro_convites;
