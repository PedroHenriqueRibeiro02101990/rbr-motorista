-- Rollback de 20261219-1000-numero-unico-servico: tira a coluna, a sequência e o padrão. Nenhum outro dado é tocado.
-- Se a tela já estiver lendo cotacoes.numero_servico, publicar antes a versão da tela que não lê.
alter table public.cotacoes drop constraint if exists cotacoes_numero_servico_key;
alter table public.cotacoes alter column numero_servico drop default;
alter table public.cotacoes drop column if exists numero_servico;
drop sequence if exists public.cotacoes_numero_servico_seq;
