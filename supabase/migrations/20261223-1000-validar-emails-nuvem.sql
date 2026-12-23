-- Validacao de e-mails na nuvem (robo "validar_emails"), 23/12/2026. Tira a etapa E6 do garimpo do PC (QEV 95/dia + Verifalia 24/dia).
-- ADITIVA: so cria objetos novos (central_email_validacao, central_trava, funcoes central_validacao_*/central_trava_*), uma coluna em central_uso,
-- uma flag, um cartao em central_robos e um job do pg_cron. NAO altera radar_gravar_linhas_base nem nenhuma tabela existente alem da coluna nova.
-- Rollback: supabase/rollback/rollback-20261223-1000-validar-emails-nuvem.sql
-- STATUS: NAO APLICADA. So aplicar quando o Pedro escrever "pode aplicar". Depois de aplicar, o robo continua DESLIGADO:
--   a flag CENTRAL_VALIDAR_EMAIL_NUVEM nasce "nao" e o job so chama a funcao quando ela estiver "sim".
-- Depende de: 20261124-0100-central-base (central_robos, central_uso, central_registro, parametros_sistema).
-- Nao guarda segredo. As chaves do QEV/Verifalia vao para o Vault (PROSPECCAO_QEV_KEY, PROSPECCAO_VERIFALIA_USER, PROSPECCAO_VERIFALIA_PASS).
set local lock_timeout = '8s';

-- ---------------------------------------------------------------------------------------------------------
-- 1) Chave e cartao na Central (a Mesa de despacho ja mostra "Nuvem", ligar/desligar, ultima rodada e resultado)
-- ---------------------------------------------------------------------------------------------------------
insert into public.parametros_sistema (chave, valor, descricao) values
  ('CENTRAL_VALIDAR_EMAIL_NUVEM', '"nao"'::jsonb, 'Central: "sim" = a nuvem (Supabase) valida os e-mails da base com QEV/Verifalia. Antes de ligar, tirar as chaves QEV/Verifalia do chaves.txt do PC.')
on conflict (chave) do nothing;

insert into public.central_robos (id, nome, onde_roda, tipo, hora, travado, bloqueado_motivo, flag_chave) values
  ('validar_emails', 'Validar e-mails (nuvem)', 'nuvem', 'agendado', null, false, null, 'CENTRAL_VALIDAR_EMAIL_NUVEM')
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------------------------------------
-- 2) Memoria dos e-mails ja verificados: nunca gasta cota duas vezes no mesmo e-mail e sobrevive a uma reimportacao do CSV do PC
--    (a importacao regrava email_verificado com o que vier no CSV; o robo copia de volta daqui, sem chamar ninguem).
-- ---------------------------------------------------------------------------------------------------------
create table if not exists public.central_email_validacao (
  email text primary key check (email = lower(btrim(email)) and char_length(email) <= 254),
  resultado text not null check (resultado in ('valido','catch_all','invalido','desconhecido')),
  fornecedor text not null check (fornecedor in ('qev','verifalia','pc')),
  validado_em timestamptz not null default now()
);
comment on table public.central_email_validacao is 'Resultado da validacao por e-mail (QEV/Verifalia/PC). So o robo (service_role) escreve. Nao guarda segredo.';
alter table public.central_email_validacao enable row level security;
revoke all on public.central_email_validacao from public, anon, authenticated;
grant select, insert, update, delete on public.central_email_validacao to service_role;

-- Quanto da cota do dia a nuvem ja gastou (o PC continua informando o dele em "usado"; a soma dos dois e o que vale).
alter table public.central_uso add column if not exists usado_nuvem numeric not null default 0 check (usado_nuvem >= 0);
comment on column public.central_uso.usado_nuvem is 'Uso feito pela nuvem (robo validar_emails). O total do dia e usado (PC) + usado_nuvem.';

-- ---------------------------------------------------------------------------------------------------------
-- 3) Trava: um robo so roda uma vez por vez (vale entre duas chamadas da nuvem; expira sozinha se a funcao cair).
-- ---------------------------------------------------------------------------------------------------------
create table if not exists public.central_trava (
  robo_id text primary key references public.central_robos(id) on delete cascade,
  dono text not null check (char_length(dono) between 1 and 80),
  expira_em timestamptz not null,
  atualizado_em timestamptz not null default now()
);
alter table public.central_trava enable row level security;
revoke all on public.central_trava from public, anon, authenticated;
grant select, insert, update, delete on public.central_trava to service_role;

create or replace function public.central_trava_pegar(p_robo text, p_dono text, p_minutos int default 10) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_ok boolean;
begin
  insert into public.central_trava as t (robo_id, dono, expira_em) values (p_robo, p_dono, now() + make_interval(mins => least(greatest(p_minutos, 1), 60)))
  on conflict (robo_id) do update set dono = excluded.dono, expira_em = excluded.expira_em, atualizado_em = now()
    where t.expira_em < now() or t.dono = excluded.dono
  returning true into v_ok;
  return coalesce(v_ok, false);
end $$;

create or replace function public.central_trava_soltar(p_robo text, p_dono text) returns void
language sql security definer set search_path = public, pg_temp as $$
  delete from public.central_trava where robo_id = p_robo and dono = p_dono;
$$;

-- ---------------------------------------------------------------------------------------------------------
-- 4) Cota do dia (dia de Sao Paulo, igual ao PC). Reserva ANTES de chamar o fornecedor; devolve se a chamada falhar.
-- ---------------------------------------------------------------------------------------------------------
create or replace function public.central_validacao_cota_reservar(p_servico text) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_ref date := (now() at time zone 'America/Sao_Paulo')::date; v_limite numeric; v_ok boolean;
begin
  if p_servico not in ('qev','verifalia') then raise exception 'Servico invalido.'; end if;
  select u.limite into v_limite from public.central_uso u where u.servico = p_servico and u.periodo = 'dia' and u.limite is not null order by u.referencia desc limit 1;
  if v_limite is null then v_limite := case p_servico when 'qev' then 95 else 24 end; end if;
  insert into public.central_uso (servico, periodo, referencia, usado, limite) values (p_servico, 'dia', v_ref, 0, v_limite)
  on conflict (servico, periodo, referencia) do nothing;
  update public.central_uso set usado_nuvem = usado_nuvem + 1, atualizado_em = now()
   where servico = p_servico and periodo = 'dia' and referencia = v_ref and usado + usado_nuvem + 1 <= coalesce(limite, 0)
  returning true into v_ok;
  return coalesce(v_ok, false);
end $$;

create or replace function public.central_validacao_cota_devolver(p_servico text) returns void
language sql security definer set search_path = public, pg_temp as $$
  update public.central_uso set usado_nuvem = greatest(usado_nuvem - 1, 0), atualizado_em = now()
   where servico = p_servico and periodo = 'dia' and referencia = (now() at time zone 'America/Sao_Paulo')::date;
$$;

-- ---------------------------------------------------------------------------------------------------------
-- 5) Aplicar a memoria na base (sem chamar ninguem). Invalido faz o mesmo que a importacao do PC faz com e-mail invalido:
--    tira o melhor e-mail e volta para o e-mail da Receita, se nao for de contador.
-- ---------------------------------------------------------------------------------------------------------
create or replace function public.central_validacao_aplicar(p_email text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_ok int := 0; v_inv int := 0;
begin
  update public.prospeccao_base b set email_verificado = c.resultado, nota_pendente = true
    from public.central_email_validacao c
   where lower(btrim(b.melhor_email)) = c.email and c.resultado <> 'invalido'
     and b.email_verificado is distinct from c.resultado and (p_email is null or c.email = lower(btrim(p_email)));
  get diagnostics v_ok = row_count;
  update public.prospeccao_base b set
         email_verificado = 'invalido',
         email = case when not coalesce(b.email_contador, false) then lower(nullif(btrim(b.email_receita), '')) end,
         sem_email_motivo = case when coalesce(b.email_contador, false) then 'e-mail da Receita e do contador'
                                 when nullif(btrim(b.email_receita), '') is null then 'sem e-mail' end,
         melhor_email = null, nota_pendente = true
    from public.central_email_validacao c
   where lower(btrim(b.melhor_email)) = c.email and c.resultado = 'invalido'
     and (p_email is null or c.email = lower(btrim(p_email)));
  get diagnostics v_inv = row_count;
  return jsonb_build_object('atualizadas', v_ok, 'invalidas', v_inv);
end $$;

-- Um resultado novo: grava na memoria e na base.
create or replace function public.central_validacao_registrar(p_email text, p_resultado text, p_fornecedor text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_email text := lower(btrim(p_email));
begin
  if v_email is null or v_email = '' then raise exception 'E-mail vazio.'; end if;
  insert into public.central_email_validacao (email, resultado, fornecedor) values (v_email, p_resultado, p_fornecedor)
  on conflict (email) do update set resultado = excluded.resultado, fornecedor = excluded.fornecedor, validado_em = now();
  return public.central_validacao_aplicar(v_email);
end $$;

-- Comeco de cada rodada: aproveita o que o PC ja verificou (semeia a memoria) e recoloca na base o que uma reimportacao apagou.
create or replace function public.central_validacao_sincronizar() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_sem int := 0; v_ap jsonb;
begin
  insert into public.central_email_validacao (email, resultado, fornecedor)
  select distinct on (lower(btrim(b.melhor_email))) lower(btrim(b.melhor_email)), b.email_verificado, 'pc'
    from public.prospeccao_base b
   where nullif(btrim(b.melhor_email), '') is not null and b.email_verificado in ('valido','catch_all','invalido','desconhecido')
     and char_length(btrim(b.melhor_email)) <= 254
  on conflict (email) do nothing;
  get diagnostics v_sem = row_count;
  v_ap := public.central_validacao_aplicar(null);
  return v_ap || jsonb_build_object('semeados_do_pc', v_sem);
end $$;

-- Proximos e-mails a verificar: melhores empresas primeiro (gigantes, depois nota), so com MX, sem resultado na base nem na memoria.
create or replace function public.central_validacao_proximos(p_limite int default 40) returns table (cnpj text, email text)
language sql stable security definer set search_path = public, pg_temp as $$
  select b.cnpj, lower(btrim(b.melhor_email)) as email
    from public.prospeccao_base b
   where nullif(btrim(b.melhor_email), '') is not null and b.email_verificado is null and coalesce(b.melhor_email_mx, false)
     and not exists (select 1 from public.central_email_validacao c where c.email = lower(btrim(b.melhor_email)))
   order by b.gigante desc, b.pontuacao desc nulls last, b.cnpj
   limit least(greatest(p_limite, 1), 200);
$$;

-- Quantos faltam (para a tela e para o relatorio da rodada).
create or replace function public.central_validacao_pendentes() returns bigint
language sql stable security definer set search_path = public, pg_temp as $$
  select count(*) from public.prospeccao_base b
   where nullif(btrim(b.melhor_email), '') is not null and b.email_verificado is null and coalesce(b.melhor_email_mx, false)
     and not exists (select 1 from public.central_email_validacao c where c.email = lower(btrim(b.melhor_email)));
$$;

revoke all on function public.central_trava_pegar(text, text, int), public.central_trava_soltar(text, text), public.central_validacao_cota_reservar(text),
  public.central_validacao_cota_devolver(text), public.central_validacao_aplicar(text), public.central_validacao_registrar(text, text, text),
  public.central_validacao_sincronizar(), public.central_validacao_proximos(int), public.central_validacao_pendentes() from public, anon, authenticated;
grant execute on function public.central_trava_pegar(text, text, int), public.central_trava_soltar(text, text), public.central_validacao_cota_reservar(text),
  public.central_validacao_cota_devolver(text), public.central_validacao_aplicar(text), public.central_validacao_registrar(text, text, text),
  public.central_validacao_sincronizar(), public.central_validacao_proximos(int), public.central_validacao_pendentes() to service_role;

-- ---------------------------------------------------------------------------------------------------------
-- 6) Agendador: de hora em hora, das 08h as 19h de Sao Paulo (11-22 UTC), e SO se a flag estiver "sim".
--    Usa o mesmo segredo interno do sincronizar-documentos-fiscais (sync_documentos_secret, Vault).
-- ---------------------------------------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from cron.job where jobname = 'central-validar-emails') then perform cron.unschedule('central-validar-emails'); end if;
  perform cron.schedule('central-validar-emails', '7 11-22 * * *', $cron$
    select net.http_post(
      url := 'https://kwscmegsfbtvlnyxougt.supabase.co/functions/v1/validar-emails',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-sync-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'sync_documentos_secret')),
      body := '{}'::jsonb,
      timeout_milliseconds := 170000
    )
    where exists (select 1 from public.parametros_sistema where chave = 'CENTRAL_VALIDAR_EMAIL_NUVEM' and (valor #>> '{}') = 'sim');
  $cron$);
end $$;
