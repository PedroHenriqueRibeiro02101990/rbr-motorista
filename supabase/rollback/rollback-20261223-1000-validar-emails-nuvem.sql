-- Rollback de 20261223-1000-validar-emails-nuvem.sql. Desfaz so o que aquela migration criou.
-- O que o robo ja gravou em prospeccao_base.email_verificado/melhor_email NAO volta sozinho (o rollback nao mexe em dados da base).
do $$ begin if exists (select 1 from cron.job where jobname = 'central-validar-emails') then perform cron.unschedule('central-validar-emails'); end if; end $$;
drop function if exists public.central_validacao_pendentes();
drop function if exists public.central_validacao_proximos(int);
drop function if exists public.central_validacao_sincronizar();
drop function if exists public.central_validacao_registrar(text, text, text);
drop function if exists public.central_validacao_aplicar(text);
drop function if exists public.central_validacao_cota_devolver(text);
drop function if exists public.central_validacao_cota_reservar(text);
drop function if exists public.central_trava_soltar(text, text);
drop function if exists public.central_trava_pegar(text, text, int);
drop table if exists public.central_trava;
drop table if exists public.central_email_validacao;
alter table public.central_uso drop column if exists usado_nuvem;
delete from public.central_robos where id = 'validar_emails';
delete from public.parametros_sistema where chave = 'CENTRAL_VALIDAR_EMAIL_NUVEM';
