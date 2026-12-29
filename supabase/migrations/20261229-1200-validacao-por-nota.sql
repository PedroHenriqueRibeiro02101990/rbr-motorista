-- Validação de e-mails na nuvem: a cota do dia (QEV 95 + Verifalia 24) passa a ir primeiro para a MAIOR NOTA (antes: gigantes primeiro). 29/12/2026.
-- STATUS: NAO APLICADA. Só troca a ordem da fila; o robô continua desligado (CENTRAL_VALIDAR_EMAIL_NUVEM). Rollback: volta a ordem antiga.
set local lock_timeout = '8s';
create or replace function public.central_validacao_proximos(p_limite integer default 40)
returns table(cnpj text, email text) language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select b.cnpj, lower(btrim(b.melhor_email)) as email
    from public.prospeccao_base b
   where nullif(btrim(b.melhor_email), '') is not null and b.email_verificado is null and coalesce(b.melhor_email_mx, false)
     and not exists (select 1 from public.central_email_validacao c where c.email = lower(btrim(b.melhor_email)))
   order by b.pontuacao desc nulls last, b.gigante desc, b.cnpj
   limit least(greatest(p_limite, 1), 200);
$$;
