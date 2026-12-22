-- Desfaz 20261222-1400-link-motorista-fotos.sql. As fotos já gravadas em operacao_checklist_fotos / operacao-fotos ficam.
-- Voltar antes a função link-motorista para a versão anterior.
delete from public.links_motorista_eventos where tipo in ('carregado','chegou_cliente','descarregado');
alter table public.links_motorista_eventos drop constraint if exists links_motorista_eventos_tipo_check;
alter table public.links_motorista_eventos add constraint links_motorista_eventos_tipo_check
  check (tipo = any (array['abriu','localizacao','cheguei','estou_aqui','canhoto','problema']));
alter table public.links_motorista
  drop column if exists carregado_em, drop column if exists carregado_path, drop column if exists chegou_cliente_em,
  drop column if exists descarregado_em, drop column if exists descarregado_path;
