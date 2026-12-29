-- Desfaz 20261229-1200-validacao-por-nota.sql: volta a ordem antiga (gigantes primeiro).
create or replace function public.central_validacao_proximos(p_limite integer default 40)
returns table(cnpj text, email text) language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select b.cnpj, lower(btrim(b.melhor_email)) as email
    from public.prospeccao_base b
   where nullif(btrim(b.melhor_email), '') is not null and b.email_verificado is null and coalesce(b.melhor_email_mx, false)
     and not exists (select 1 from public.central_email_validacao c where c.email = lower(btrim(b.melhor_email)))
   order by b.gigante desc, b.pontuacao desc nulls last, b.cnpj
   limit least(greatest(p_limite, 1), 200);
$$;
