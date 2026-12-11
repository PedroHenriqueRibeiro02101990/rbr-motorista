-- Registro de teste (operacoes/cotacoes.eh_teste) fora dos painéis, mapa, financeiro e resultado.
-- Achado 3 do teste do Muse (11/12/2026): OP-5AB4 aparecia em Início, Mapa, Financeiro, Risco e Resultado.
-- Faz troca de texto exata nas funções/views; se algum trecho não for achado, PARA (nada é gravado).

create or replace function public.op_eh_teste(p_op uuid, p_cot uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select o.eh_teste from operacoes o where o.id = p_op),
                  (select c.eh_teste from cotacoes c where c.id = p_cot), false)
$$;
grant execute on function public.op_eh_teste(uuid, uuid) to authenticated;

do $mig$
declare
  src text; novo text; opts text;
  function_patches jsonb := jsonb_build_array(
    -- [função, trecho antigo, trecho novo, mínimo de ocorrências]
    jsonb_build_array('public.painel_inicio()', 'from operacoes where ', 'from operacoes where not coalesce(eh_teste,false) and ', 6),
    jsonb_build_array('public.painel_inicio()', 'where deleted_at is null and status not in (''fechada'',''cancelada'') group by 1', 'where deleted_at is null and not coalesce(eh_teste,false) and status not in (''fechada'',''cancelada'') group by 1', 1),
    jsonb_build_array('public.painel_inicio()', 'where o.status in (''carregando'',''em_transito'') and o.deleted_at is null', 'where o.status in (''carregando'',''em_transito'') and o.deleted_at is null and not coalesce(o.eh_teste,false)', 1),
    jsonb_build_array('public.painel_inicio()', 'where d.status in (''erro'',''bloqueado'') and o.status', 'where d.status in (''erro'',''bloqueado'') and not coalesce(o.eh_teste,false) and o.status', 1),
    jsonb_build_array('public.painel_inicio()', 'where o.deleted_at is null and o.status not in (''alocando_motorista''', 'where o.deleted_at is null and not coalesce(o.eh_teste,false) and o.status not in (''alocando_motorista''', 1),
    jsonb_build_array('public.painel_inicio()', 'join operacoes o on o.id = g.operacao_id and o.status in', 'join operacoes o on o.id = g.operacao_id and not coalesce(o.eh_teste,false) and o.status in', 1),
    jsonb_build_array('public.painel_inicio()', 'from cotacoes where ', 'from cotacoes where not coalesce(eh_teste,false) and ', 4),
    jsonb_build_array('public.painel_inicio()', 'from v_lancamentos where ', 'from v_lancamentos where not eh_teste and ', 6),
    jsonb_build_array('public.painel_inicio()', E'from v_lancamentos\n  where ', E'from v_lancamentos\n  where not eh_teste and ', 1),
    jsonb_build_array('public.mapa_operacional()', E'where o.deleted_at is null\n      and o.status in', E'where o.deleted_at is null and not coalesce(o.eh_teste,false)\n      and o.status in', 1),
    jsonb_build_array('public.mapa_operacional()', 'and p.status_online and u.capturado_em', 'and not coalesce(p.eh_teste,false) and p.status_online and u.capturado_em', 1),
    jsonb_build_array('public.fluxo_caixa(date,date,uuid)', 'where l.status in (''aberto'',''previsto'') and greatest', 'where l.status in (''aberto'',''previsto'') and not op_eh_teste(l.operacao_id, l.cotacao_id) and greatest', 1)
  );
  p jsonb; fn text; n int;
begin
  -- 1) Views primeiro (painel_inicio passa a usar v_lancamentos.eh_teste).
  select pg_get_viewdef('public.v_lancamentos'::regclass, true) into src;
  if position('AS eh_teste' in src) = 0 then
    if (length(src) - length(replace(src, E'\n   FROM lancamentos_financeiros l', ''))) / length(E'\n   FROM lancamentos_financeiros l') <> 1 then
      raise exception 'v_lancamentos: trecho FROM não achado';
    end if;
    novo := replace(src, E'\n   FROM lancamentos_financeiros l', E',\n    op_eh_teste(l.operacao_id, l.cotacao_id) AS eh_teste\n   FROM lancamentos_financeiros l');
    select coalesce(' with (' || array_to_string(reloptions, ', ') || ')', '') into opts from pg_class where oid = 'public.v_lancamentos'::regclass;
    execute 'create or replace view public.v_lancamentos' || opts || ' as ' || rtrim(novo, E'; \n');
  end if;

  select pg_get_viewdef('public.v_resultado_operacoes'::regclass, true) into src;
  if position('eh_teste' in src) = 0 then
    if position('WHERE o.deleted_at IS NULL;' in src) = 0 then raise exception 'v_resultado_operacoes: WHERE não achado'; end if;
    novo := replace(src, 'WHERE o.deleted_at IS NULL;', 'WHERE o.deleted_at IS NULL AND NOT COALESCE(o.eh_teste, false);');
    select coalesce(' with (' || array_to_string(reloptions, ', ') || ')', '') into opts from pg_class where oid = 'public.v_resultado_operacoes'::regclass;
    execute 'create or replace view public.v_resultado_operacoes' || opts || ' as ' || rtrim(novo, E'; \n');
  end if;

  -- 2) Funções: troca exata, conferindo o número de ocorrências.
  for fn in select distinct x->>0 from jsonb_array_elements(function_patches) x loop
    src := pg_get_functiondef(fn::regprocedure);
    if position('eh_teste' in src) > 0 then continue; end if;  -- já aplicado
    novo := src;
    for p in select x from jsonb_array_elements(function_patches) x where x->>0 = fn loop
      n := (length(novo) - length(replace(novo, p->>1, ''))) / length(p->>1);
      if n < (p->>3)::int then raise exception '%: trecho "%" achado % vez(es), esperado %', fn, p->>1, n, p->>3; end if;
      novo := replace(novo, p->>1, p->>2);
    end loop;
    execute novo;
  end loop;
end $mig$;

-- Conferência: os quatro devem vir true.
select position('eh_teste' in pg_get_functiondef('public.painel_inicio()'::regprocedure)) > 0 painel,
       position('eh_teste' in pg_get_functiondef('public.mapa_operacional()'::regprocedure)) > 0 mapa,
       position('op_eh_teste' in pg_get_functiondef('public.fluxo_caixa(date,date,uuid)'::regprocedure)) > 0 fluxo,
       exists (select 1 from information_schema.columns where table_name = 'v_lancamentos' and column_name = 'eh_teste') view_lanc;
-- Rollback: recriar as funções/views a partir do backup (pg_get_functiondef de antes) ou da migration anterior de cada uma.
