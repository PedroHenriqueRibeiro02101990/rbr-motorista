-- Desfaz 20261222-1200-prospeccao-radar-vendedor.sql (só remove as funções novas; nenhum dado é apagado).
drop function if exists public.prospeccao_radar_buscar(jsonb);
drop function if exists public.prospeccao_radar_pegar(text[], boolean);
drop function if exists public.prospeccao_radar_minhas(boolean);
