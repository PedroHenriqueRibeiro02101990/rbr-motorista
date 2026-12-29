-- Desfaz 20261229-1300-robo-email-agendamento.sql: tira os 2 jobs.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'prospeccao-enviar-5min') then perform cron.unschedule('prospeccao-enviar-5min'); end if;
  if exists (select 1 from cron.job where jobname = 'prospeccao-ler-5min') then perform cron.unschedule('prospeccao-ler-5min'); end if;
end $$;
