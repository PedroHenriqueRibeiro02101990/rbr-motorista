-- Desfaz 20261219-1100-prospeccao-trabalho-comercial.sql.
-- APAGA o histórico de toques, as reservas e a lista de "não contatar" desta aba (faça cópia antes se já houver uso real).
-- Leads criados por "virar lead" ficam (origem 'prospeccao'); só perdem o vínculo com a reserva.
-- prospeccao_base e prospeccao_empresas não são tocadas. O índice prospeccao_base_nota_idx também sai.
drop function if exists public.prospeccao_trab_resumo(int);
drop function if exists public.prospeccao_trab_virar_lead(text, text, text);
drop function if exists public.prospeccao_trab_nao_contatar(text, text, text);
drop function if exists public.prospeccao_trab_registrar(text, text, text, text, timestamptz);
drop function if exists public.prospeccao_trab_liberar(text);
drop function if exists public.prospeccao_trab_pegar(text);
drop function if exists public.prospeccao_trab_fila(text, text, text, int, boolean);
drop function if exists public.prospeccao_trab_elegivel(text, int);
drop function if exists public.prospeccao_trab_horario_ok();
drop function if exists public.prospeccao_trab_acesso();
drop function if exists public.prospeccao_trab_papel();
drop table if exists public.prospeccao_nao_contatar;
drop table if exists public.prospeccao_toques;
drop table if exists public.prospeccao_trabalho;
drop index if exists public.prospeccao_base_nota_idx;
delete from public.parametros_sistema where chave in ('PROSPECCAO_TRAB_LIBERADA','PROSPECCAO_TRAB_MAX_RESERVAS','PROSPECCAO_TRAB_DIAS_RESERVA','PROSPECCAO_TRAB_HORA_INI','PROSPECCAO_TRAB_HORA_FIM');
