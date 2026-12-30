-- Rollback de 20261229-1100-contadores-operacao-finalizada.sql: volta as listas de status ao que eram (sem 'finalizada').
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('public.painel_inicio()'::regprocedure);
  n := replace(replace(replace(replace(replace(replace(d,
    '''fechada'',''finalizada'',''cancelada'',''entregue''', '''fechada'',''cancelada'',''entregue'''),
    '''alocando_motorista'',''fechada'',''finalizada'',''cancelada''', '''alocando_motorista'',''fechada'',''cancelada'''),
    'status not in (''fechada'',''finalizada'',''cancelada'')', 'status not in (''fechada'',''cancelada'')'),
    'in (''fechada'',''finalizada'') and (coalesce(finalizada_em', '= ''fechada'' and (coalesce(finalizada_em'),
    'status::text in (''fechada'',''finalizada'') and receita_real', 'status::text = ''fechada'' and receita_real'),
    'o.status not in (''fechada'',''finalizada'',''cancelada'')', 'o.status not in (''fechada'',''cancelada'')');
  execute n;
  d := pg_get_functiondef('public.alertas_conformidade_abertos()'::regprocedure);
  execute replace(d, '(''entregue'', ''fechada'', ''finalizada'', ''cancelada'')', '(''entregue'', ''fechada'', ''cancelada'')');
end $$;
