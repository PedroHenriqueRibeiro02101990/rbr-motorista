-- 11/12/2026: o agente do PC já roda a LISTAS sozinho quando liga depois do horário (rodou 09/12 21:59 e 10/12),
-- e não aceita o comando "rodar" ("Nao suportado por este agente"). O job central-listas-ao-ligar só gerava erro
-- à meia-noite. Desligado. A função central_listas_ao_ligar fica (sem uso) para religar se o agente passar a aceitar "rodar".
select cron.unschedule('central-listas-ao-ligar') where exists (select 1 from cron.job where jobname = 'central-listas-ao-ligar');
