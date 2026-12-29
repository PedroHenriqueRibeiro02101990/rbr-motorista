-- Despesas fixas/assinaturas (gerar_lancamentos_recorrentes) passam a ser geradas por um robô diário do banco,
-- e não mais quando alguém abre o Financeiro (abrir tela não deve gravar). A função é idempotente.
-- 09:00 UTC = 06:00 em Brasília. Rollback: select cron.unschedule('gerar-recorrentes-diario');
select cron.unschedule('gerar-recorrentes-diario') where exists (select 1 from cron.job where jobname = 'gerar-recorrentes-diario');
select cron.schedule('gerar-recorrentes-diario', '0 9 * * *', $$select public.gerar_lancamentos_recorrentes()$$);
-- Roda uma vez agora para não deixar lacuna até amanhã.
select public.gerar_lancamentos_recorrentes();
