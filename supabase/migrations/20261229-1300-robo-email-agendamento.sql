-- Agendamento do robô de e-mail de prospecção (envio e leitura de respostas). 29/12/2026.
-- STATUS: NAO APLICADA. Cria os 2 jobs do pg_cron, mas NADA age enquanto as chaves estiverem "nao" (hoje estão): cada job só chama a função quando a chave está "sim".
--   prospeccao-enviar-5min : chama prospeccao-enviar se PROSPECCAO_ENVIO_LIBERADO = 'sim' OU PROSPECCAO_LEITURA_LIBERADA = 'sim'
--        (a função continua recusando envio frio sem ENVIO_LIBERADO; o "ou" existe só para a confirmação de descadastro sair sempre que a leitura estiver ligada).
--        Em PROSPECCAO_MODO_TESTE = 'sim' a função só envia para as nossas caixas (prospeccao_destinos_teste).
--   prospeccao-ler-5min    : chama prospeccao-ler se PROSPECCAO_LEITURA_LIBERADA = 'sim' (chave SEPARADA do envio), 2 minutos depois do envio.
-- Horário: segunda a sexta, 07h às 18h de São Paulo (10-21 UTC); a função ainda confere feriado e janela. Segredo: mesmo sync_documentos_secret do Vault usado pelo validar-emails.
-- verify_jwt das duas funções CONTINUA LIGADO: o job manda a chave anon pública (role anon, a mesma do site) só para passar o portão do Supabase;
-- quem decide é a função (autorizadoAgendador): exige o segredo interno x-sync-secret ou a chave service_role. A chave anon sozinha é recusada.
-- Rollback: supabase/rollback/rollback-20261229-1300-robo-email-agendamento.sql
set local lock_timeout = '8s';

do $$
begin
  if exists (select 1 from cron.job where jobname = 'prospeccao-enviar-5min') then perform cron.unschedule('prospeccao-enviar-5min'); end if;
  if exists (select 1 from cron.job where jobname = 'prospeccao-ler-5min') then perform cron.unschedule('prospeccao-ler-5min'); end if;

  perform cron.schedule('prospeccao-enviar-5min', '*/5 10-21 * * 1-5', $cron$
    select net.http_post(
      url := 'https://kwscmegsfbtvlnyxougt.supabase.co/functions/v1/prospeccao-enviar',
      headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imt3c2NtZWdzZmJ0dmxueXhvdWd0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODk2MDg2MjAsImV4cCI6MjEwNTE4NDYyMH0.uu-wSzoady4Xcu9OFlojYoaH6Gf23B7x_SeQQQxPmGI', 'x-sync-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'sync_documentos_secret')),
      body := '{}'::jsonb,
      timeout_milliseconds := 120000
    )
    where exists (select 1 from public.parametros_sistema where chave in ('PROSPECCAO_ENVIO_LIBERADO', 'PROSPECCAO_LEITURA_LIBERADA') and (valor #>> '{}') = 'sim');
  $cron$);

  perform cron.schedule('prospeccao-ler-5min', '2-57/5 10-21 * * 1-5', $cron$
    select net.http_post(
      url := 'https://kwscmegsfbtvlnyxougt.supabase.co/functions/v1/prospeccao-ler',
      headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imt3c2NtZWdzZmJ0dmxueXhvdWd0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODk2MDg2MjAsImV4cCI6MjEwNTE4NDYyMH0.uu-wSzoady4Xcu9OFlojYoaH6Gf23B7x_SeQQQxPmGI', 'x-sync-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'sync_documentos_secret')),
      body := '{}'::jsonb,
      timeout_milliseconds := 120000
    )
    where exists (select 1 from public.parametros_sistema where chave = 'PROSPECCAO_LEITURA_LIBERADA' and (valor #>> '{}') = 'sim');
  $cron$);
end $$;
