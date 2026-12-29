-- Link do motorista: foto do caminhão carregado, chegada no cliente e foto do baú vazio (pedido do Pedro, 22/12/2026).
-- Só acrescenta: links antigos continuam valendo. Aplicar ANTES de publicar a função link-motorista.
alter table public.links_motorista
  add column if not exists carregado_em timestamptz,
  add column if not exists carregado_path text,
  add column if not exists chegou_cliente_em timestamptz,
  add column if not exists descarregado_em timestamptz,
  add column if not exists descarregado_path text;

alter table public.links_motorista_eventos drop constraint if exists links_motorista_eventos_tipo_check;
alter table public.links_motorista_eventos add constraint links_motorista_eventos_tipo_check
  check (tipo = any (array['abriu','localizacao','cheguei','carregado','estou_aqui','chegou_cliente','descarregado','canhoto','problema']));
