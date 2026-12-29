-- Prospecção (trabalho do comercial) 19/12/2026. ADITIVA: só cria objetos novos (prefixo prospeccao_trab_) e 5 parâmetros.
-- Não altera prospeccao_base, prospeccao_empresas, leads nem nenhuma política existente. Não copia as 66 mil empresas: usa prospeccao_base como está.
-- Depende de: 20261119-0100-radar-modulo (prospeccao_base), 20261124-0100-central-base (central_eh_admin) e a coluna prospeccao_base.pontuacao (nota).
-- Rollback: supabase/rollback/rollback-20261219-1100-prospeccao-trabalho-comercial.sql
-- STATUS: NAO APLICADA. So aplicar quando o Pedro escrever "pode aplicar". Aplicar inteira, uma vez.
-- Nao grava segredo. Nao liga envio de e-mail (as flags PROSPECCAO_* ficam como estao).
set local lock_timeout = '8s';

-- ---------------------------------------------------------------------------------------------------------
-- 1) Parâmetros (valores seguros: a tela só abre para o Pedro até ele mandar liberar)
-- ---------------------------------------------------------------------------------------------------------
insert into public.parametros_sistema (chave, valor, descricao) values
  ('PROSPECCAO_TRAB_LIBERADA',     '"nao"'::jsonb, 'Prospecção (trabalho): "sim" = gestor_rbr e comercial veem a aba. "nao" = só o Pedro (modo teste).'),
  ('PROSPECCAO_TRAB_MAX_RESERVAS', '30'::jsonb,    'Prospecção (trabalho): máximo de empresas reservadas abertas por vendedor ao mesmo tempo.'),
  ('PROSPECCAO_TRAB_DIAS_RESERVA', '7'::jsonb,     'Prospecção (trabalho): dias sem toque para a reserva vencer e a empresa voltar para a fila geral.'),
  ('PROSPECCAO_TRAB_HORA_INI',     '9'::jsonb,     'Prospecção (trabalho): hora inicial (Brasília) para ligar, segunda a sexta. CONFIRMAR a regra com o jurídico antes de ligar a lista inteira.'),
  ('PROSPECCAO_TRAB_HORA_FIM',     '18'::jsonb,    'Prospecção (trabalho): hora final (Brasília) para ligar, segunda a sexta.')
on conflict (chave) do nothing;

-- ---------------------------------------------------------------------------------------------------------
-- 2) Tabelas
-- ---------------------------------------------------------------------------------------------------------
-- Uma linha por empresa que alguém reservou/trabalhou. Quem não tem linha está livre.
create table public.prospeccao_trabalho (
  cnpj text primary key references public.prospeccao_base(cnpj) on delete cascade,
  status text not null default 'reservada' check (status in
    ('reservada','atendeu','ligar_depois','sem_resposta','sem_interesse','telefone_errado','virou_lead','nao_contatar')),
  responsavel_id uuid references public.pessoas(id),
  reservada_em timestamptz not null default now(),
  retornar_em timestamptz,
  tentativas int not null default 0,
  ultimo_toque_em timestamptz,
  lead_id uuid references public.leads(id),
  atualizado_em timestamptz not null default now(),
  check (status not in ('reservada','atendeu','ligar_depois') or responsavel_id is not null)
);
create index prospeccao_trabalho_resp_idx on public.prospeccao_trabalho (responsavel_id, status);
comment on table public.prospeccao_trabalho is 'Prospecção (trabalho): quem reservou e em que pé está cada empresa da prospeccao_base. Acesso só por RPC prospeccao_trab_*; leitura direta só do gestor.';

-- Histórico de cada toque (ligação, WhatsApp, e-mail, anotação). Só entra linha; nunca atualiza nem apaga.
create table public.prospeccao_toques (
  id uuid primary key default gen_random_uuid(),
  cnpj text not null references public.prospeccao_base(cnpj) on delete cascade,
  pessoa_id uuid not null references public.pessoas(id),
  canal text not null check (canal in ('ligacao','whatsapp','email','nota')),
  resultado text not null check (resultado in ('atendeu','sem_resposta','ligar_depois','sem_interesse','telefone_errado','nao_contatar','enviado','anotacao')),
  anotacao text check (anotacao is null or char_length(anotacao) <= 1000),
  criado_em timestamptz not null default now()
);
create index prospeccao_toques_cnpj_idx on public.prospeccao_toques (cnpj, criado_em desc);
create index prospeccao_toques_pessoa_idx on public.prospeccao_toques (pessoa_id, criado_em desc);
comment on table public.prospeccao_toques is 'Prospecção (trabalho): histórico append-only dos contatos feitos pelo comercial.';

-- Lista "não me ligue / não me escreva" (LGPD). Vale para a prospecção do comercial; a lista de e-mail segue em prospeccao_bloqueio.
create table public.prospeccao_nao_contatar (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('cnpj','telefone','email')),
  valor text not null check (valor = lower(valor) and char_length(valor) between 3 and 120),
  motivo text,
  pessoa_id uuid references public.pessoas(id),
  criado_em timestamptz not null default now(),
  unique (tipo, valor)
);
comment on table public.prospeccao_nao_contatar is 'Prospecção (trabalho): CNPJ, telefone (só dígitos) ou e-mail (minúsculo) que pediu para não ser contatado. Empresa assim nunca entra na fila.';

-- A fila ordena pela nota; sem índice o banco ordenaria 66 mil linhas a cada abertura.
create index if not exists prospeccao_base_nota_idx on public.prospeccao_base (pontuacao desc nulls last);

-- ---------------------------------------------------------------------------------------------------------
-- 3) Segurança: tabelas fechadas; vendedor só entra pelas funções. Gestor (e auditor, que a current_papel() trata como gestor) só LÊ.
-- ---------------------------------------------------------------------------------------------------------
alter table public.prospeccao_trabalho enable row level security;
alter table public.prospeccao_toques enable row level security;
alter table public.prospeccao_nao_contatar enable row level security;
revoke all on public.prospeccao_trabalho, public.prospeccao_toques, public.prospeccao_nao_contatar from anon, authenticated;
grant select on public.prospeccao_trabalho, public.prospeccao_toques, public.prospeccao_nao_contatar to authenticated;
create policy prospeccao_trabalho_gestor on public.prospeccao_trabalho for select to authenticated using (public.current_papel() = 'gestor_rbr');
create policy prospeccao_toques_gestor on public.prospeccao_toques for select to authenticated using (public.current_papel() = 'gestor_rbr');
create policy prospeccao_nao_contatar_gestor on public.prospeccao_nao_contatar for select to authenticated using (public.current_papel() = 'gestor_rbr');

-- ---------------------------------------------------------------------------------------------------------
-- 4) Quem é quem. Falha fechado. Usa pessoas.papel (não current_papel) para o auditor NÃO escrever.
--    'gestor' = gestor_rbr; 'vendedor' = comercial; qualquer outro = sem acesso.
--    Flag "nao" = só o Pedro (modo teste).
-- ---------------------------------------------------------------------------------------------------------
create or replace function public.prospeccao_trab_papel() returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select case
    when p.papel::text = 'gestor_rbr' then 'gestor'
    when p.papel::text = 'comercial' then 'vendedor'
  end
  from public.pessoas p
  where p.id = public.current_pessoa_id() and p.deleted_at is null
    and ( public.central_eh_admin()
          or coalesce((select valor #>> '{}' from public.parametros_sistema where chave = 'PROSPECCAO_TRAB_LIBERADA'), 'nao') = 'sim' );
$$;

create or replace function public.prospeccao_trab_acesso() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'papel', public.prospeccao_trab_papel(),
    'em_teste', coalesce((select valor #>> '{}' from public.parametros_sistema where chave = 'PROSPECCAO_TRAB_LIBERADA'), 'nao') <> 'sim');
$$;

-- Dentro do horário de ligar? (segunda a sexta, hora de Brasília, parâmetros acima). A tela avisa; o registro de um toque NÃO é bloqueado.
create or replace function public.prospeccao_trab_horario_ok() returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_ini int := coalesce((select (valor #>> '{}')::int from public.parametros_sistema where chave = 'PROSPECCAO_TRAB_HORA_INI' and jsonb_typeof(valor) = 'number'), 9);
  v_fim int := coalesce((select (valor #>> '{}')::int from public.parametros_sistema where chave = 'PROSPECCAO_TRAB_HORA_FIM' and jsonb_typeof(valor) = 'number'), 18);
  v_agora timestamp := now() at time zone 'America/Sao_Paulo';
begin
  return extract(isodow from v_agora) between 1 and 5 and extract(hour from v_agora) >= v_ini and extract(hour from v_agora) < v_fim;
end $$;

-- ---------------------------------------------------------------------------------------------------------
-- 5) Fila. vendedor: as dele + sugestões livres. gestor: com p_todos = true vê as reservas de todo mundo.
--    Livre = sem linha, ou reserva vencida, ou "sem interesse" há mais de 180 dias, ou "sem resposta" parado há mais de 30 dias.
--    Nunca entra: não contatar (CNPJ, telefone ou e-mail), e-mail na lista de bloqueio, já é cliente, já está no robô (ja_na_lista),
--    restrição de carga (químico etc.), sem nenhum telefone/WhatsApp.
-- ---------------------------------------------------------------------------------------------------------
create or replace function public.prospeccao_trab_fila(p_uf text default null, p_cidade text default null, p_segmento text default null, p_limite int default 20, p_todos boolean default false)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_papel text := public.prospeccao_trab_papel();
  v_eu uuid := public.current_pessoa_id();
  v_dias int := coalesce((select (valor #>> '{}')::int from public.parametros_sistema where chave = 'PROSPECCAO_TRAB_DIAS_RESERVA' and jsonb_typeof(valor) = 'number'), 7);
  v_max int := coalesce((select (valor #>> '{}')::int from public.parametros_sistema where chave = 'PROSPECCAO_TRAB_MAX_RESERVAS' and jsonb_typeof(valor) = 'number'), 30);
  v_lim int := greatest(1, least(coalesce(p_limite, 20), 50));
  v_minhas jsonb; v_livres jsonb; v_abertas int;
begin
  if v_papel is null then raise exception 'Sem permissao.'; end if;

  select coalesce(jsonb_agg(x order by ord, venc nulls last, nota desc nulls last), '[]'::jsonb) into v_minhas from (
    select case when t.status = 'ligar_depois' and t.retornar_em <= now() then 0 else 1 end as ord, t.retornar_em as venc, b.pontuacao as nota,
      jsonb_build_object(
        'cnpj', b.cnpj, 'empresa', coalesce(nullif(btrim(b.nome_fantasia), ''), b.razao_social), 'razao_social', b.razao_social,
        'municipio', b.municipio, 'uf', b.uf, 'segmento', b.segmento_rbr, 'porte', b.porte, 'nota', b.pontuacao, 'classe', b.classe,
        'telefone', coalesce(nullif(btrim(b.telefone1), ''), nullif(btrim(b.telefone2), '')), 'whatsapp', nullif(btrim(b.whatsapp), ''),
        'email', coalesce(nullif(btrim(b.melhor_email), ''), nullif(btrim(b.email), '')), 'site', nullif(btrim(b.site_encontrado), ''),
        'veiculo', b.veiculo_provavel, 'status', t.status, 'retornar_em', t.retornar_em, 'tentativas', t.tentativas,
        'responsavel_id', t.responsavel_id, 'responsavel_nome', pe.nome,
        'ultima_anotacao', (select k.anotacao from public.prospeccao_toques k where k.cnpj = b.cnpj and k.anotacao is not null order by k.criado_em desc limit 1)
      ) as x
    from public.prospeccao_trabalho t
    join public.prospeccao_base b on b.cnpj = t.cnpj
    left join public.pessoas pe on pe.id = t.responsavel_id
    where t.status in ('reservada','atendeu','ligar_depois')
      and (t.responsavel_id = v_eu or (p_todos and v_papel = 'gestor'))
  ) s;

  select count(*) into v_abertas from public.prospeccao_trabalho t where t.responsavel_id = v_eu and t.status in ('reservada','atendeu','ligar_depois');

  select coalesce(jsonb_agg(x order by nota desc nulls last, cnpj), '[]'::jsonb) into v_livres from (
    select b.cnpj, b.pontuacao as nota,
      jsonb_build_object(
        'cnpj', b.cnpj, 'empresa', coalesce(nullif(btrim(b.nome_fantasia), ''), b.razao_social), 'razao_social', b.razao_social,
        'municipio', b.municipio, 'uf', b.uf, 'segmento', b.segmento_rbr, 'porte', b.porte, 'nota', b.pontuacao, 'classe', b.classe,
        'telefone', coalesce(nullif(btrim(b.telefone1), ''), nullif(btrim(b.telefone2), '')), 'whatsapp', nullif(btrim(b.whatsapp), ''),
        'email', coalesce(nullif(btrim(b.melhor_email), ''), nullif(btrim(b.email), '')), 'site', nullif(btrim(b.site_encontrado), ''),
        'veiculo', b.veiculo_provavel, 'status', 'livre') as x
    from public.prospeccao_base b
    where (p_uf is null or b.uf = upper(p_uf))
      and (p_cidade is null or b.municipio ilike btrim(p_cidade))
      and (p_segmento is null or b.segmento_rbr = p_segmento)
      and public.prospeccao_trab_elegivel(b.cnpj, v_dias)
    order by b.pontuacao desc nulls last, b.cnpj
    limit v_lim
  ) s;

  return jsonb_build_object('minhas', v_minhas, 'livres', v_livres, 'reservas_abertas', v_abertas, 'reservas_max', v_max, 'horario_ok', public.prospeccao_trab_horario_ok());
end $$;

-- Regra única de "pode entrar na fila" (a fila e o 'pegar' usam a mesma, para ninguém pegar o que a fila não mostraria).
create or replace function public.prospeccao_trab_elegivel(p_cnpj text, p_dias int) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.prospeccao_base b
    where b.cnpj = p_cnpj
      and b.ja_na_lista = false
      and b.restricao is null
      and (nullif(btrim(coalesce(b.telefone1, '')), '') is not null or nullif(btrim(coalesce(b.telefone2, '')), '') is not null or nullif(btrim(coalesce(b.whatsapp, '')), '') is not null)
      and not exists (select 1 from public.prospeccao_nao_contatar n where
            (n.tipo = 'cnpj' and n.valor = b.cnpj)
         or (n.tipo = 'telefone' and n.valor in (regexp_replace(coalesce(b.telefone1, ''), '\D', '', 'g'), regexp_replace(coalesce(b.telefone2, ''), '\D', '', 'g'), regexp_replace(coalesce(b.whatsapp, ''), '\D', '', 'g')))
         or (n.tipo = 'email' and n.valor in (lower(coalesce(b.melhor_email, '')), lower(coalesce(b.email, '')))))
      and not exists (select 1 from public.prospeccao_bloqueio bl where
            (bl.tipo = 'email' and bl.valor in (lower(coalesce(b.melhor_email, '')), lower(coalesce(b.email, ''))))
         or (bl.tipo = 'dominio' and bl.valor = lower(coalesce(b.dominio_email, ''))))
      and not exists (select 1 from public.clientes c where c.deleted_at is null and regexp_replace(coalesce(c.cnpj, ''), '\D', '', 'g') = b.cnpj)
      and not exists (select 1 from public.prospeccao_trabalho t where t.cnpj = b.cnpj and not (
            (t.status in ('reservada','atendeu','ligar_depois') and coalesce(t.ultimo_toque_em, t.reservada_em) < now() - make_interval(days => p_dias) and (t.retornar_em is null or t.retornar_em < now()))
         or (t.status = 'sem_resposta' and coalesce(t.ultimo_toque_em, t.reservada_em) < now() - interval '30 days')
         or (t.status = 'sem_interesse' and coalesce(t.ultimo_toque_em, t.reservada_em) < now() - interval '180 days')))
  );
$$;

-- ---------------------------------------------------------------------------------------------------------
-- 6) Pegar (reservar). Atômico: dois vendedores clicando juntos, só um leva.
-- ---------------------------------------------------------------------------------------------------------
create or replace function public.prospeccao_trab_pegar(p_cnpj text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_papel text := public.prospeccao_trab_papel(); v_eu uuid := public.current_pessoa_id();
  v_dias int := coalesce((select (valor #>> '{}')::int from public.parametros_sistema where chave = 'PROSPECCAO_TRAB_DIAS_RESERVA' and jsonb_typeof(valor) = 'number'), 7);
  v_max int := coalesce((select (valor #>> '{}')::int from public.parametros_sistema where chave = 'PROSPECCAO_TRAB_MAX_RESERVAS' and jsonb_typeof(valor) = 'number'), 30);
  v_abertas int;
begin
  if v_papel is null then raise exception 'Sem permissao.'; end if;
  if p_cnpj !~ '^[0-9]{14}$' then raise exception 'CNPJ invalido.'; end if;
  perform pg_advisory_xact_lock(hashtext('prospeccao_trab_pegar:' || p_cnpj));
  select count(*) into v_abertas from public.prospeccao_trabalho where responsavel_id = v_eu and status in ('reservada','atendeu','ligar_depois');
  if v_abertas >= v_max then return jsonb_build_object('ok', false, 'motivo', 'limite'); end if;
  if not public.prospeccao_trab_elegivel(p_cnpj, v_dias) then
    return jsonb_build_object('ok', false, 'motivo', 'indisponivel',
      'com', (select pe.nome from public.prospeccao_trabalho t join public.pessoas pe on pe.id = t.responsavel_id where t.cnpj = p_cnpj and t.status in ('reservada','atendeu','ligar_depois')));
  end if;
  insert into public.prospeccao_trabalho as t (cnpj, status, responsavel_id, reservada_em, retornar_em, tentativas, ultimo_toque_em, atualizado_em)
    values (p_cnpj, 'reservada', v_eu, now(), null, 0, null, now())
  on conflict (cnpj) do update set status = 'reservada', responsavel_id = v_eu, reservada_em = now(), retornar_em = null, tentativas = 0, ultimo_toque_em = null, atualizado_em = now();
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.prospeccao_trab_liberar(p_cnpj text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_papel text := public.prospeccao_trab_papel();
begin
  if v_papel is null then raise exception 'Sem permissao.'; end if;
  -- volta para a fila geral: apaga a reserva (o histórico de toques fica)
  delete from public.prospeccao_trabalho t
   where t.cnpj = p_cnpj and t.status in ('reservada','atendeu','ligar_depois') and (t.responsavel_id = public.current_pessoa_id() or v_papel = 'gestor');
end $$;

-- ---------------------------------------------------------------------------------------------------------
-- 7) Registrar um toque. Só o dono (ou o gestor). "nao_contatar" fecha a empresa para sempre e entra na lista de LGPD.
-- ---------------------------------------------------------------------------------------------------------
create or replace function public.prospeccao_trab_registrar(p_cnpj text, p_canal text, p_resultado text, p_anotacao text default null, p_retornar_em timestamptz default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_papel text := public.prospeccao_trab_papel(); v_eu uuid := public.current_pessoa_id();
  t public.prospeccao_trabalho%rowtype; b public.prospeccao_base%rowtype; v_novo text; v_tent int; v_ret timestamptz;
begin
  if v_papel is null then raise exception 'Sem permissao.'; end if;
  if p_canal not in ('ligacao','whatsapp','email','nota') then raise exception 'Canal invalido.'; end if;
  if p_resultado not in ('atendeu','sem_resposta','ligar_depois','sem_interesse','telefone_errado','nao_contatar','enviado','anotacao') then raise exception 'Resultado invalido.'; end if;
  if p_resultado = 'ligar_depois' and p_retornar_em is null then raise exception 'Diga quando ligar de novo.'; end if;
  select * into t from public.prospeccao_trabalho where cnpj = p_cnpj for update;
  if not found or t.status not in ('reservada','atendeu','ligar_depois') then raise exception 'Pegue a empresa antes de registrar.'; end if;
  if t.responsavel_id <> v_eu and v_papel <> 'gestor' then raise exception 'Esta empresa esta com outra pessoa.'; end if;
  select * into b from public.prospeccao_base where cnpj = p_cnpj;

  insert into public.prospeccao_toques (cnpj, pessoa_id, canal, resultado, anotacao) values (p_cnpj, v_eu, p_canal, p_resultado, nullif(btrim(coalesce(p_anotacao, '')), ''));

  v_tent := t.tentativas + case when p_resultado in ('atendeu','sem_resposta','telefone_errado','enviado') then 1 else 0 end;
  v_ret := null;
  v_novo := case p_resultado
    when 'atendeu' then 'atendeu'
    when 'ligar_depois' then 'ligar_depois'
    when 'sem_resposta' then case when v_tent >= 4 then 'sem_resposta' else 'ligar_depois' end   -- até 4 tentativas, depois a empresa descansa 30 dias
    when 'sem_interesse' then 'sem_interesse'
    when 'telefone_errado' then 'telefone_errado'
    when 'nao_contatar' then 'nao_contatar'
    else t.status end;
  if v_novo = 'ligar_depois' then v_ret := coalesce(p_retornar_em, now() + interval '2 days'); end if;

  if p_resultado = 'nao_contatar' then
    insert into public.prospeccao_nao_contatar (tipo, valor, motivo, pessoa_id) values ('cnpj', p_cnpj, 'pediu para nao ser contatado', v_eu) on conflict do nothing;
    insert into public.prospeccao_nao_contatar (tipo, valor, motivo, pessoa_id)
      select 'telefone', d, 'pediu para nao ser contatado', v_eu
        from unnest(array[regexp_replace(coalesce(b.telefone1, ''), '\D', '', 'g'), regexp_replace(coalesce(b.telefone2, ''), '\D', '', 'g'), regexp_replace(coalesce(b.whatsapp, ''), '\D', '', 'g')]) d
       where char_length(d) >= 8
    on conflict do nothing;
  end if;

  update public.prospeccao_trabalho set status = v_novo, tentativas = v_tent, retornar_em = v_ret, ultimo_toque_em = now(), atualizado_em = now() where cnpj = p_cnpj;
  return jsonb_build_object('ok', true, 'status', v_novo);
end $$;

-- Pedido avulso de "não me ligue" (chegou por e-mail, WhatsApp, telefone da recepção). Vale para a empresa mesmo sem reserva.
create or replace function public.prospeccao_trab_nao_contatar(p_tipo text, p_valor text, p_motivo text default null) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v text;
begin
  if public.prospeccao_trab_papel() is null then raise exception 'Sem permissao.'; end if;
  if p_tipo not in ('cnpj','telefone','email') then raise exception 'Tipo invalido.'; end if;
  v := case p_tipo when 'email' then lower(btrim(p_valor)) else regexp_replace(coalesce(p_valor, ''), '\D', '', 'g') end;
  if char_length(v) < 3 then raise exception 'Valor invalido.'; end if;
  insert into public.prospeccao_nao_contatar (tipo, valor, motivo, pessoa_id) values (p_tipo, v, nullif(btrim(coalesce(p_motivo, '')), ''), public.current_pessoa_id()) on conflict do nothing;
  if p_tipo = 'cnpj' and v ~ '^[0-9]{14}$' then
    update public.prospeccao_trabalho set status = 'nao_contatar', retornar_em = null, atualizado_em = now() where cnpj = v and status in ('reservada','atendeu','ligar_depois');
  end if;
end $$;

-- ---------------------------------------------------------------------------------------------------------
-- 8) Virar lead: só depois de uma conversa (um toque "atendeu"). Cria UM lead (origem 'prospeccao') com o vendedor como responsável.
--    Daí a cotação sai do lead com um clique (a tela leva para /cotacao).
-- ---------------------------------------------------------------------------------------------------------
create or replace function public.prospeccao_trab_virar_lead(p_cnpj text, p_contato text default null, p_obs text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_papel text := public.prospeccao_trab_papel(); v_eu uuid := public.current_pessoa_id();
  t public.prospeccao_trabalho%rowtype; b public.prospeccao_base%rowtype; v_lead uuid;
begin
  if v_papel is null then raise exception 'Sem permissao.'; end if;
  select * into t from public.prospeccao_trabalho where cnpj = p_cnpj for update;
  if not found or t.status not in ('reservada','atendeu','ligar_depois') then raise exception 'Pegue a empresa antes.'; end if;
  if t.responsavel_id <> v_eu and v_papel <> 'gestor' then raise exception 'Esta empresa esta com outra pessoa.'; end if;
  if not exists (select 1 from public.prospeccao_toques k where k.cnpj = p_cnpj and k.resultado = 'atendeu') then
    raise exception 'So vira lead depois de uma conversa. Registre "atendeu" primeiro.';
  end if;
  select * into b from public.prospeccao_base where cnpj = p_cnpj;
  insert into public.leads (nome, empresa, cnpj, tipo_pessoa, whatsapp, email, origem_cidade, origem_uf, origem, status, mensagem, responsavel_id, proxima_acao)
    values (coalesce(nullif(btrim(coalesce(p_contato, '')), ''), coalesce(nullif(btrim(b.nome_fantasia), ''), b.razao_social)), b.razao_social, b.cnpj, 'PJ',
            coalesce(nullif(btrim(b.whatsapp), ''), nullif(btrim(b.telefone1), '')), coalesce(nullif(btrim(b.melhor_email), ''), nullif(btrim(b.email), '')),
            b.municipio, case when char_length(coalesce(b.uf, '')) = 2 then b.uf end, 'prospeccao', 'em_contato', nullif(btrim(coalesce(p_obs, '')), ''), t.responsavel_id, 'Fazer a cotacao')
    returning id into v_lead;
  update public.prospeccao_trabalho set status = 'virou_lead', lead_id = v_lead, retornar_em = null, ultimo_toque_em = now(), atualizado_em = now() where cnpj = p_cnpj;
  return jsonb_build_object('ok', true, 'lead_id', v_lead);
end $$;

-- ---------------------------------------------------------------------------------------------------------
-- 9) Controle (só gestor): quanto cada um trabalhou nos últimos N dias e o funil. Sem dado pessoal além do nome do vendedor.
-- ---------------------------------------------------------------------------------------------------------
create or replace function public.prospeccao_trab_resumo(p_dias int default 7) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_d int := greatest(1, least(coalesce(p_dias, 7), 90)); v_dias int := coalesce((select (valor #>> '{}')::int from public.parametros_sistema where chave = 'PROSPECCAO_TRAB_DIAS_RESERVA' and jsonb_typeof(valor) = 'number'), 7);
begin
  if public.prospeccao_trab_papel() is distinct from 'gestor' then raise exception 'Sem permissao.'; end if;
  return jsonb_build_object(
    'dias', v_d,
    'por_pessoa', coalesce((
      select jsonb_agg(jsonb_build_object('pessoa_id', q.id, 'nome', q.nome, 'ligacoes', q.ligacoes, 'whatsapp', q.wpp, 'emails', q.emails,
               'atendeu', q.atendeu, 'sem_interesse', q.sem_interesse,
               'reservas_abertas', (select count(*) from public.prospeccao_trabalho t where t.responsavel_id = q.id and t.status in ('reservada','atendeu','ligar_depois')),
               'leads', (select count(*) from public.prospeccao_trabalho t where t.responsavel_id = q.id and t.status = 'virou_lead' and t.atualizado_em >= now() - make_interval(days => v_d)))
             order by q.nome)
      from (select pe.id, pe.nome, count(*) filter (where k.canal = 'ligacao') ligacoes, count(*) filter (where k.canal = 'whatsapp') wpp, count(*) filter (where k.canal = 'email') emails,
                   count(*) filter (where k.resultado = 'atendeu') atendeu, count(*) filter (where k.resultado = 'sem_interesse') sem_interesse
              from public.pessoas pe join public.prospeccao_toques k on k.pessoa_id = pe.id and k.criado_em >= now() - make_interval(days => v_d)
             group by pe.id, pe.nome) q), '[]'::jsonb),
    'funil', (select jsonb_object_agg(status, n) from (select status, count(*) n from public.prospeccao_trabalho group by status) s),
    'base', jsonb_build_object(
      'total', (select count(*) from public.prospeccao_base),
      'livres_agora', (select count(*) from public.prospeccao_base b where public.prospeccao_trab_elegivel(b.cnpj, v_dias)),
      'nao_contatar', (select count(*) from public.prospeccao_nao_contatar)));
end $$;

-- ---------------------------------------------------------------------------------------------------------
-- 10) Permissões das funções: só usuário logado; nada para anon. As funções conferem o papel por dentro.
-- ---------------------------------------------------------------------------------------------------------
revoke all on function public.prospeccao_trab_papel(), public.prospeccao_trab_acesso(), public.prospeccao_trab_horario_ok(),
  public.prospeccao_trab_elegivel(text, int), public.prospeccao_trab_fila(text, text, text, int, boolean), public.prospeccao_trab_pegar(text),
  public.prospeccao_trab_liberar(text), public.prospeccao_trab_registrar(text, text, text, text, timestamptz),
  public.prospeccao_trab_nao_contatar(text, text, text), public.prospeccao_trab_virar_lead(text, text, text), public.prospeccao_trab_resumo(int) from public, anon;
grant execute on function public.prospeccao_trab_acesso(), public.prospeccao_trab_horario_ok(), public.prospeccao_trab_fila(text, text, text, int, boolean),
  public.prospeccao_trab_pegar(text), public.prospeccao_trab_liberar(text), public.prospeccao_trab_registrar(text, text, text, text, timestamptz),
  public.prospeccao_trab_nao_contatar(text, text, text), public.prospeccao_trab_virar_lead(text, text, text), public.prospeccao_trab_resumo(int) to authenticated;
-- prospeccao_trab_papel e prospeccao_trab_elegivel ficam sem grant: só as outras funções (security definer) chamam.
