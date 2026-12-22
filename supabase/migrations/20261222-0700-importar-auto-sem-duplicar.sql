-- Importação automática: não pedir de novo um lote que já foi importado (feito).
-- Causa: ultimo_fim do robô vem do relógio do PC (≈3 min à frente do servidor), então a importação criada às 13:40 parecia anterior ao fim (13:42) e o cron das 13:50 pedia outra, com o mesmo lote.
-- Rollback: supabase/rollback/rollback-20261222-0700-importar-auto-sem-duplicar.sql
create or replace function public.central_importar_auto()
 returns text
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare v_robo public.central_robos; v_ult timestamptz; v_lista jsonb; v_lote text;
begin
  if coalesce((select valor #>> '{}' from public.parametros_sistema where chave = 'CENTRAL_IMPORTAR_AUTO'), 'nao') <> 'sim' then return 'desligado'; end if;
  select * into v_robo from public.central_robos where id = 'garimpo_listas';
  if v_robo.ultimo_fim is null or coalesce(v_robo.ultimo_resultado, '') !~* '^ok' then return 'listas sem rodada ok'; end if;
  if exists (select 1 from public.central_comandos where comando = 'importar_base' and status in ('pendente','executando')) then return 'importacao aberta'; end if;
  v_lote := 'auto-' || to_char(v_robo.ultimo_fim at time zone 'America/Sao_Paulo', 'YYYYMMDD-HH24MI');
  -- NOVO: o lote desta rodada ja foi importado? (o relogio do PC adianta o ultimo_fim e a comparacao por hora pedia a importacao duas vezes)
  if exists (select 1 from public.central_comandos where comando = 'importar_base' and status = 'feito' and parametros->>'lote' = v_lote) then return 'em dia'; end if;
  select max(criado_em) into v_ult from public.central_comandos where comando = 'importar_base' and status = 'feito';
  if v_ult is not null and v_ult >= v_robo.ultimo_fim then return 'em dia'; end if;
  if exists (select 1 from public.central_comandos where comando = 'importar_base' and status = 'erro' and criado_em > greatest(v_robo.ultimo_fim, now() - interval '1 hour')) then return 'aguardando apos erro'; end if;
  select resumo_json->'lista' into v_lista from public.central_heartbeat order by ultimo_batimento desc limit 1;
  insert into public.central_comandos (robo_id, comando, parametros)
  values ('garimpo_listas', 'importar_base', jsonb_build_object('lote', v_lote, 'total_empresas', v_lista->'empresas', 'total_contatos', v_lista->'contatos', 'automatico', true));
  insert into public.central_registro (o_que, antes, depois, desfazivel)
  values ('Importacao automatica pedida ao agente (lote ' || v_lote || ')', null, jsonb_build_object('lote', v_lote), false);
  return 'pedido ' || v_lote;
end $function$;
