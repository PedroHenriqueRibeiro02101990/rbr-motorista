select cron.unschedule('central-listas-ao-ligar') where exists (select 1 from cron.job where jobname = 'central-listas-ao-ligar');
drop function if exists public.central_listas_ao_ligar();
