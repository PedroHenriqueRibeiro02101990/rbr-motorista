-- Desfaz 20261202-0100-link-motorista.sql (apaga os links e o histórico de toques do motorista).
-- As fotos de canhoto já gravadas em operacao_checklist_fotos / operacao-fotos ficam.
drop function if exists public.obter_link_motorista(uuid);
drop table if exists public.links_motorista_eventos;
drop table if exists public.links_motorista;
drop function if exists public.gerar_codigo_link_motorista();
