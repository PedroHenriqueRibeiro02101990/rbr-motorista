-- Passo A (rodar sozinho, antes do B): novo papel 'testador' = login do Muse que GRAVA, só registros de TESTE.
alter type public.papel_pessoa add value if not exists 'testador';
