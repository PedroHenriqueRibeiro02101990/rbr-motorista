-- LISTAS (garimpo) roda quando o PC liga, não só no horário (08/12/2026, pedido do Pedro).
-- Rollback: supabase/rollback/rollback-20261208-2100-listas-ao-ligar-pc.sql
-- Job central-listas-ao-ligar (a cada 5 min): se o agente do PC deu sinal nos últimos 3 min, o robô garimpo_listas
-- está ligado, ainda não começou hoje (horário de São Paulo) e nenhum "rodar" dele foi pedido hoje, cria o comando
-- rodar para o agente. No máximo um pedido por dia; o horário das 13:00 continua valendo. O agente informa o fim
-- (central_robo_resultado) e o job central-importar-auto manda a lista para a base.

create or replace function public.central_listas_ao_ligar()
returns text
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare v_robo public.central_robos; v_hoje date := (now() at time zone 'America/Sao_Paulo')::date; v_hb timestamptz;
begin
  select * into v_robo from public.central_robos where id = 'garimpo_listas';
  if not found or not v_robo.ligado or v_robo.travado then return 'robo desligado'; end if;
  select max(ultimo_batimento) into v_hb from public.central_heartbeat;
  if v_hb is null or v_hb < now() - interval '3 minutes' then return 'pc desligado'; end if;
  if v_robo.ultimo_inicio is not null and (v_robo.ultimo_inicio at time zone 'America/Sao_Paulo')::date = v_hoje then return 'ja rodou hoje'; end if;
  if exists (select 1 from public.central_comandos where robo_id = 'garimpo_listas' and comando in ('rodar','pausar','desligar')
             and (criado_em at time zone 'America/Sao_Paulo')::date = v_hoje) then return 'ja pedido hoje'; end if;
  insert into public.central_comandos (robo_id, comando, parametros) values ('garimpo_listas', 'rodar', jsonb_build_object('motivo', 'pc ligado e a LISTAS ainda nao rodou hoje'));
  insert into public.central_registro (o_que, depois, desfazivel) values ('LISTAS pedida ao ligar o PC (ainda nao tinha rodado hoje)', jsonb_build_object('dia', v_hoje), false);
  return 'pedido';
end $function$;
revoke all on function public.central_listas_ao_ligar() from public, anon, authenticated;

select cron.schedule('central-listas-ao-ligar', '*/5 * * * *', 'select public.central_listas_ao_ligar()');
