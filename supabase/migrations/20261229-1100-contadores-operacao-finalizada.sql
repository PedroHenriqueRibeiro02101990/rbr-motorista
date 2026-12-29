-- Contadores do Inicio e alertas: operacao 'finalizada' (estado final novo, A04) passa a contar como encerrada, 29/12/2026.
-- Achado do Muse (rodada 2): Inicio mostrava "cargas abertas 26" e o quadro 9; as 17 finalizadas entravam como abertas.
-- Corrige painel_inicio() e alertas_conformidade_abertos(): so troca listas de status ('fechada' ganha 'finalizada') e 'fechadas_mes'.
-- Reescreve a funcao a partir da definicao atual do banco e ABORTA se algum trecho esperado nao for encontrado (nada e gravado).
-- Rollback: supabase/rollback/rollback-20261229-1100-contadores-operacao-finalizada.sql
-- STATUS: NAO APLICADA. So aplicar quando o Pedro disser "pode aplicar".
set local lock_timeout = '8s';

do $$
declare
  d text; n text;
begin
  -- painel_inicio
  d := pg_get_functiondef('public.painel_inicio()'::regprocedure);
  n := d;
  n := replace(n, 'o.status not in (''fechada'',''cancelada'')', 'o.status not in (''fechada'',''finalizada'',''cancelada'')');
  n := replace(n, 'o.status not in (''alocando_motorista'',''fechada'',''cancelada'')', 'o.status not in (''alocando_motorista'',''fechada'',''finalizada'',''cancelada'')');
  n := replace(n, 'and status not in (''fechada'',''cancelada'') group by 1', 'and status not in (''fechada'',''finalizada'',''cancelada'') group by 1');
  n := replace(n, 'status not in (''fechada'',''cancelada'',''entregue'')', 'status not in (''fechada'',''finalizada'',''cancelada'',''entregue'')');
  n := replace(n, 'and status = ''fechada'' and (coalesce(finalizada_em', 'and status in (''fechada'',''finalizada'') and (coalesce(finalizada_em');
  n := replace(n, 'status::text = ''fechada'' and receita_real > 0', 'status::text in (''fechada'',''finalizada'') and receita_real > 0');
  if n = d or position('''fechada'',''finalizada'',''cancelada'',''entregue''' in n) = 0 or position('in (''fechada'',''finalizada'') and (coalesce(finalizada_em' in n) = 0 then
    raise exception 'painel_inicio: trechos esperados nao encontrados; nada foi alterado.';
  end if;
  execute n;

  -- alertas_conformidade_abertos
  d := pg_get_functiondef('public.alertas_conformidade_abertos()'::regprocedure);
  n := replace(d, '(''entregue'', ''fechada'', ''cancelada'')', '(''entregue'', ''fechada'', ''finalizada'', ''cancelada'')');
  if n = d then
    raise exception 'alertas_conformidade_abertos: trecho esperado nao encontrado; nada foi alterado.';
  end if;
  execute n;
end $$;
