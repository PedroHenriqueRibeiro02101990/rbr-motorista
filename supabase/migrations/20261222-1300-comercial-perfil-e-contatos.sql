-- Comercial: perfil de cada pessoa (assinatura do e-mail), contato editável da empresa e "telefone errado" que não joga a empresa fora - 22/12/2026.
-- NAO APLICADA: mostrar ao Pedro antes. Depende de 20261219-1100 (aplicada), 20261222-1100 e 20261222-1200. Só acrescenta; não apaga dado existente.
-- Rollback: supabase/rollback/rollback-20261222-1300-comercial-perfil-e-contatos.sql
set local lock_timeout = '8s';

-- 1) Perfil comercial -------------------------------------------------------------------------------------------
create table if not exists public.comercial_perfil (
  pessoa_id     uuid primary key references public.pessoas(id) on delete cascade,
  nome          text not null check (char_length(nome) between 2 and 80),
  cargo         text check (char_length(cargo) <= 80),
  telefone      text check (char_length(telefone) <= 30),
  whatsapp      text check (char_length(whatsapp) <= 30),
  email         text check (char_length(email) <= 120),
  frase         text check (char_length(frase) <= 160),
  atualizado_em timestamptz not null default now()
);
alter table public.comercial_perfil enable row level security;
revoke all on public.comercial_perfil from anon, authenticated;

-- A assinatura é montada aqui, num lugar só: a tela mostra e o envio usa a mesma.
create or replace function public.comercial_assinatura(p_pessoa uuid) returns text language sql stable security definer set search_path = public, pg_temp as $$
  select concat_ws(E'\n', p.nome, concat_ws(' | ', nullif(p.cargo, ''), 'RBR Cargo'),
      nullif(concat_ws(' | ', case when nullif(p.telefone, '') is not null then 'Tel. ' || p.telefone end, case when nullif(p.whatsapp, '') is not null then 'WhatsApp ' || p.whatsapp end), ''),
      nullif(p.email, ''), 'www.rbrcargo.com.br', nullif(p.frase, ''))
    from public.comercial_perfil p where p.pessoa_id = p_pessoa
$$;
create or replace function public.comercial_minha_assinatura() returns text language sql stable security definer set search_path = public, pg_temp as $$
  select public.comercial_assinatura(public.current_pessoa_id())
$$;
-- Cada um lê e edita o próprio; o gestor edita o de qualquer pessoa do comercial.
create or replace function public.comercial_perfil_ler(p_pessoa uuid default null) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_papel text := public.prospeccao_trab_papel(); v_eu uuid := public.current_pessoa_id(); v_id uuid := coalesce(p_pessoa, v_eu);
begin
  if v_papel is null or (v_id <> v_eu and v_papel <> 'gestor') then raise exception 'Sem permissão.'; end if;
  return (select jsonb_build_object('pessoa_id', q.id, 'nome', coalesce(p.nome, q.nome), 'cargo', coalesce(p.cargo, ''), 'telefone', coalesce(p.telefone, ''), 'whatsapp', coalesce(p.whatsapp, q.celular, ''),
      'email', coalesce(p.email, q.email, ''), 'frase', coalesce(p.frase, ''), 'preenchido', p.pessoa_id is not null, 'assinatura', public.comercial_assinatura(q.id),
      'equipe', case when v_papel = 'gestor' then (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'nome', e.nome) order by e.nome), '[]'::jsonb) from public.pessoas e where e.papel::text in ('gestor_rbr','comercial') and e.deleted_at is null) else '[]'::jsonb end)
    from public.pessoas q left join public.comercial_perfil p on p.pessoa_id = q.id where q.id = v_id);
end $$;
create or replace function public.comercial_perfil_salvar(p_pessoa uuid, p_dados jsonb) returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare v_papel text := public.prospeccao_trab_papel(); v_eu uuid := public.current_pessoa_id(); v_id uuid := coalesce(p_pessoa, v_eu);
  -- quebra de linha não entra: cada campo é uma linha da assinatura
  d jsonb := (select jsonb_object_agg(k, nullif(btrim(regexp_replace(coalesce(p_dados->>k, ''), '\s+', ' ', 'g')), '')) from unnest(array['nome','cargo','telefone','whatsapp','email','frase']) k);
begin
  if v_papel is null or (v_id <> v_eu and v_papel <> 'gestor') then raise exception 'Sem permissão.'; end if;
  if not exists (select 1 from public.pessoas where id = v_id and papel::text in ('gestor_rbr','comercial') and deleted_at is null) then raise exception 'Pessoa não encontrada.'; end if;
  if coalesce(char_length(d->>'nome'), 0) < 2 then raise exception 'Escreva o nome.'; end if;
  if d->>'email' is not null and d->>'email' !~ '^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$' then raise exception 'Confira o e-mail.'; end if;
  insert into public.comercial_perfil (pessoa_id, nome, cargo, telefone, whatsapp, email, frase) values (v_id, d->>'nome', d->>'cargo', d->>'telefone', d->>'whatsapp', lower(d->>'email'), d->>'frase')
    on conflict (pessoa_id) do update set nome = excluded.nome, cargo = excluded.cargo, telefone = excluded.telefone, whatsapp = excluded.whatsapp, email = excluded.email, frase = excluded.frase, atualizado_em = now();
  return public.comercial_assinatura(v_id);
end $$;

-- 2) Contato da empresa corrigido pelo vendedor ------------------------------------------------------------------
-- Fica fora de prospeccao_base porque a importação diária regrava aquela tabela; o que a pessoa escreveu vale mais que a Receita.
create table if not exists public.prospeccao_contato (
  cnpj              text primary key,
  nome              text, cargo text, telefone text, whatsapp text, email text, info text,
  telefones_errados text[] not null default '{}',     -- só dígitos, sem o 55
  atualizado_por    uuid references public.pessoas(id) on delete set null,
  atualizado_em     timestamptz not null default now()
);
alter table public.prospeccao_contato enable row level security;
revoke all on public.prospeccao_contato from anon, authenticated;

create or replace function public.prospeccao_fone(p text) returns text language sql immutable set search_path = pg_catalog as $$
  select case when char_length(d) in (12, 13) and left(d, 2) = '55' then substr(d, 3) when char_length(d) in (10, 11) then d end from (select regexp_replace(coalesce(p, ''), '\D', '', 'g') as d) x
$$;
-- Números conhecidos da empresa que ninguém marcou como errado, na ordem em que vale tentar.
create or replace function public.prospeccao_fones_bons(p_cnpj text) returns text[] language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(array_agg(n order by o), '{}') from (
    select n, min(o) as o from (
      select public.prospeccao_fone(c.telefone) n, 1 o from public.prospeccao_contato c where c.cnpj = p_cnpj
      union all select public.prospeccao_fone(c.whatsapp), 2 from public.prospeccao_contato c where c.cnpj = p_cnpj
      union all select public.prospeccao_fone(b.telefone1), 3 from public.prospeccao_base b where b.cnpj = p_cnpj
      union all select public.prospeccao_fone(b.telefone2), 4 from public.prospeccao_base b where b.cnpj = p_cnpj
      union all select public.prospeccao_fone(b.whatsapp), 5 from public.prospeccao_base b where b.cnpj = p_cnpj
      union all select public.prospeccao_fone(x), 6 from public.prospeccao_base b, regexp_split_to_table(coalesce(b.telefones_site::text, ''), '[;,|\[\]"]+') x where b.cnpj = p_cnpj
    ) t where n is not null and not exists (select 1 from public.prospeccao_contato c where c.cnpj = p_cnpj and t.n = any(c.telefones_errados)) group by n) u
$$;
create or replace function public.prospeccao_trab_minha(p_cnpj text) returns void language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_papel text := public.prospeccao_trab_papel(); t public.prospeccao_trabalho%rowtype;
begin
  if v_papel is null then raise exception 'Sem permissão.'; end if;
  select * into t from public.prospeccao_trabalho where cnpj = p_cnpj;
  if not found or t.status not in ('reservada','atendeu','ligar_depois') then raise exception 'Pegue a empresa antes.'; end if;
  if t.responsavel_id is distinct from public.current_pessoa_id() and v_papel <> 'gestor' then raise exception 'Esta empresa está com outra pessoa.'; end if;
end $$;
create or replace function public.prospeccao_trab_contato(p_cnpj text) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public.prospeccao_trab_minha(p_cnpj);
  return (select jsonb_build_object('nome', c.nome, 'cargo', c.cargo, 'info', c.info, 'email', coalesce(c.email, nullif(btrim(b.melhor_email), ''), nullif(btrim(b.email), '')),
      'whatsapp', (select w from (select coalesce(public.prospeccao_fone(c.whatsapp), public.prospeccao_fone(b.whatsapp)) w) q where w = any(f.l)),
      'telefone', f.l[1], 'outros', to_jsonb(f.l[2:]), 'errados', to_jsonb(coalesce(c.telefones_errados, '{}')))
    from public.prospeccao_base b left join public.prospeccao_contato c on c.cnpj = b.cnpj cross join lateral (select public.prospeccao_fones_bons(p_cnpj) l) f where b.cnpj = p_cnpj);
end $$;
create or replace function public.prospeccao_trab_contato_salvar(p_cnpj text, p_dados jsonb) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare d jsonb := (select jsonb_object_agg(k, nullif(left(btrim(coalesce(p_dados->>k, '')), case when k = 'info' then 500 else 120 end), '')) from unnest(array['nome','cargo','telefone','whatsapp','email','info']) k); k text;
begin
  perform public.prospeccao_trab_minha(p_cnpj);
  foreach k in array array['telefone','whatsapp'] loop
    if d->>k is not null and public.prospeccao_fone(d->>k) is null then raise exception 'Confira o %: use DDD e número.', k; end if;
  end loop;
  if d->>'email' is not null and d->>'email' !~ '^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$' then raise exception 'Confira o e-mail.'; end if;
  insert into public.prospeccao_contato as c (cnpj, nome, cargo, telefone, whatsapp, email, info, atualizado_por)
    values (p_cnpj, d->>'nome', d->>'cargo', public.prospeccao_fone(d->>'telefone'), public.prospeccao_fone(d->>'whatsapp'), lower(d->>'email'), d->>'info', public.current_pessoa_id())
    on conflict (cnpj) do update set nome = excluded.nome, cargo = excluded.cargo, telefone = excluded.telefone, whatsapp = excluded.whatsapp, email = excluded.email, info = excluded.info,
      -- a pessoa digitou o número de novo: ele deixa de ser "errado"
      telefones_errados = array(select x from unnest(c.telefones_errados) x where x is distinct from excluded.telefone and x is distinct from excluded.whatsapp), atualizado_por = excluded.atualizado_por, atualizado_em = now();
  return public.prospeccao_trab_contato(p_cnpj);
end $$;

-- 3) Telefone errado: marca o número (nunca mais aparece) e segue com o próximo contato que existir. Sem nenhum outro, a empresa descansa
--    e volta sozinha para a fila quando a pesquisa diária do PC trouxer um número diferente.
create or replace function public.prospeccao_trab_telefone_errado(p_cnpj text, p_numero text, p_certo text default null) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_num text := public.prospeccao_fone(p_numero); v_certo text := public.prospeccao_fone(p_certo); v_eu uuid := public.current_pessoa_id(); r jsonb; v_fica boolean;
begin
  perform 1 from public.prospeccao_trabalho where cnpj = p_cnpj for update;
  perform public.prospeccao_trab_minha(p_cnpj);
  if v_num is null then raise exception 'Diga qual número está errado.'; end if;
  if nullif(btrim(coalesce(p_certo, '')), '') is not null and v_certo is null then raise exception 'Confira o número certo: use DDD e número.'; end if;
  if v_certo = v_num then raise exception 'O número certo é igual ao errado.'; end if;
  insert into public.prospeccao_contato as c (cnpj, telefone, telefones_errados, atualizado_por) values (p_cnpj, v_certo, array[v_num], v_eu)
    on conflict (cnpj) do update set telefone = coalesce(v_certo, case when public.prospeccao_fone(c.telefone) = v_num then null else c.telefone end), whatsapp = case when public.prospeccao_fone(c.whatsapp) = v_num then null else c.whatsapp end,
      telefones_errados = array(select distinct x from unnest(c.telefones_errados || v_num) x where x is distinct from v_certo), atualizado_por = v_eu, atualizado_em = now();
  insert into public.prospeccao_toques (cnpj, pessoa_id, canal, resultado, anotacao) values (p_cnpj, v_eu, 'ligacao', 'telefone_errado', 'Número errado: ' || v_num || coalesce('. Certo: ' || v_certo, ''));
  r := public.prospeccao_trab_contato(p_cnpj);
  v_fica := r->>'telefone' is not null or r->>'email' is not null;
  update public.prospeccao_trabalho set status = case when v_fica then status else 'telefone_errado' end, retornar_em = case when v_fica then retornar_em end, ultimo_toque_em = now(), atualizado_em = now() where cnpj = p_cnpj;
  return jsonb_build_object('fica', v_fica, 'contato', r);
end $$;
create or replace function public.prospeccao_numero_novo(p_cnpj text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select cardinality(public.prospeccao_fones_bons(p_cnpj)) > 0 and exists (select 1 from public.prospeccao_contato c where c.cnpj = p_cnpj and cardinality(c.telefones_errados) > 0)
$$;

-- "Não contatar" também vale para o telefone e o e-mail que a pessoa digitou.
create or replace function public.prospeccao_nao_contatar_manual() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.prospeccao_nao_contatar (tipo, valor, motivo, pessoa_id)
    select v.tipo, v.valor, 'pediu para nao ser contatado', new.pessoa_id from public.prospeccao_contato c
      cross join lateral (values ('telefone', public.prospeccao_fone(c.telefone)), ('telefone', public.prospeccao_fone(c.whatsapp)), ('email', lower(c.email))) v(tipo, valor) where c.cnpj = new.cnpj and v.valor is not null
    on conflict do nothing;
  return null;
end $$;
drop trigger if exists prospeccao_nao_contatar_manual on public.prospeccao_toques;
create trigger prospeccao_nao_contatar_manual after insert on public.prospeccao_toques for each row when (new.resultado = 'nao_contatar') execute function public.prospeccao_nao_contatar_manual();

-- Mesmas funções da 20261219-1100 e da 20261222-1200, com UMA linha a mais: telefone errado volta para a fila quando aparece outro número.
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
         or (t.status = 'sem_interesse' and coalesce(t.ultimo_toque_em, t.reservada_em) < now() - interval '180 days')
         or (t.status = 'telefone_errado' and public.prospeccao_numero_novo(t.cnpj))))
  );
$$;
create or replace function public.prospeccao_radar_buscar(p_filtros jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  f jsonb := coalesce(p_filtros, '{}'::jsonb);
  v_dias int := coalesce((select (valor #>> '{}')::int from public.parametros_sistema where chave = 'PROSPECCAO_TRAB_DIAS_RESERVA' and jsonb_typeof(valor) = 'number'), 7);
  v_max int := coalesce((select (valor #>> '{}')::int from public.parametros_sistema where chave = 'PROSPECCAO_TRAB_MAX_RESERVAS' and jsonb_typeof(valor) = 'number'), 30);
  v_raio numeric := coalesce((f->>'raio')::numeric, 150);
  v_nota int := coalesce((f->>'nota')::int, 0);
  v_segs text[] := array(select jsonb_array_elements_text(coalesce(f->'segmentos', '[]'::jsonb)));
  v_cids text[] := array(select jsonb_array_elements_text(coalesce(f->'cidades', '[]'::jsonb)));
  v_q text := replace(replace(replace(lower(btrim(coalesce(f->>'q', ''))), '\', '\\'), '%', '\%'), '_', '\_');
  v_email boolean := coalesce((f->>'email')::boolean, false);
  v_zap boolean := coalesce((f->>'whatsapp')::boolean, false);
  v_fora boolean := coalesce((f->>'fora_sp')::boolean, false);
  v_exp boolean := coalesce((f->>'exporta')::boolean, false);
  v_pag int := least(greatest(coalesce((f->>'pagina')::int, 1), 1), 400);
  v_clientes text[] := array(select regexp_replace(c.cnpj, '\D', '', 'g') from public.clientes c where c.deleted_at is null and c.cnpj is not null);
  v_res jsonb;
begin
  if public.prospeccao_trab_papel() is null then raise exception 'Sem permissao.'; end if;
  with livre as materialized (
    select b.cnpj, b.municipio, b.segmento_rbr, b.pontuacao, b.distancia_km
      from public.prospeccao_base b
     where b.ja_na_lista = false and b.restricao is null
       and (b.distancia_km is null or b.distancia_km <= v_raio)
       and (v_nota = 0 or b.pontuacao >= v_nota)
       and (not v_email or coalesce(nullif(btrim(b.melhor_email), ''), nullif(btrim(b.email), '')) is not null)
       and (not v_zap or nullif(btrim(b.whatsapp), '') is not null)
       and (not v_fora or b.interestadual) and (not v_exp or b.exporta)
       and (v_q = '' or lower(concat_ws(' ', b.razao_social, b.nome_fantasia, b.municipio, b.cnae_descricao)) like '%' || v_q || '%')
       and (nullif(btrim(coalesce(b.telefone1, '')), '') is not null or nullif(btrim(coalesce(b.telefone2, '')), '') is not null or nullif(btrim(coalesce(b.whatsapp, '')), '') is not null)
       and not exists (select 1 from public.prospeccao_nao_contatar n where n.tipo = 'cnpj' and n.valor = b.cnpj)
       and not exists (select 1 from public.prospeccao_nao_contatar n where n.tipo = 'telefone' and n.valor = regexp_replace(coalesce(b.telefone1, ''), '\D', '', 'g'))
       and not exists (select 1 from public.prospeccao_nao_contatar n where n.tipo = 'telefone' and n.valor = regexp_replace(coalesce(b.telefone2, ''), '\D', '', 'g'))
       and not exists (select 1 from public.prospeccao_nao_contatar n where n.tipo = 'telefone' and n.valor = regexp_replace(coalesce(b.whatsapp, ''), '\D', '', 'g'))
       and not exists (select 1 from public.prospeccao_nao_contatar n where n.tipo = 'email' and n.valor = lower(b.melhor_email))
       and not exists (select 1 from public.prospeccao_nao_contatar n where n.tipo = 'email' and n.valor = lower(b.email))
       and not exists (select 1 from public.prospeccao_bloqueio x where x.tipo = 'email' and x.valor = lower(b.melhor_email))
       and not exists (select 1 from public.prospeccao_bloqueio x where x.tipo = 'email' and x.valor = lower(b.email))
       and not exists (select 1 from public.prospeccao_bloqueio x where x.tipo = 'dominio' and x.valor = lower(b.dominio_email))
       and b.cnpj <> all(v_clientes)
       and not exists (select 1 from public.prospeccao_trabalho t where t.cnpj = b.cnpj and not (
             (t.status in ('reservada','atendeu','ligar_depois') and coalesce(t.ultimo_toque_em, t.reservada_em) < now() - make_interval(days => v_dias) and (t.retornar_em is null or t.retornar_em < now()))
          or (t.status = 'sem_resposta' and coalesce(t.ultimo_toque_em, t.reservada_em) < now() - interval '30 days')
          or (t.status = 'sem_interesse' and coalesce(t.ultimo_toque_em, t.reservada_em) < now() - interval '180 days')
         or (t.status = 'telefone_errado' and public.prospeccao_numero_novo(t.cnpj))))
  ), alvo as (
    select * from livre l where (cardinality(v_segs) = 0 or l.segmento_rbr = any(v_segs)) and (cardinality(v_cids) = 0 or l.municipio = any(v_cids))
  ), pagina as (
    select cnpj, pontuacao, distancia_km from alvo order by pontuacao desc nulls last, distancia_km nulls last, cnpj offset (v_pag - 1) * 20 limit 20
  )
  select jsonb_build_object(
    'total', (select count(*) from alvo),
    -- o mapa mostra todas as cidades (a marcada continua no lugar); os segmentos contam dentro das cidades marcadas
    'cidades', coalesce((select jsonb_agg(jsonb_build_object('cidade', c.municipio, 'km', c.km, 'n', c.n)) from (
        select municipio, round(min(distancia_km))::int km, count(*) n from livre
         where municipio is not null and (cardinality(v_segs) = 0 or segmento_rbr = any(v_segs)) group by municipio) c), '[]'::jsonb),
    'segmentos', coalesce((select jsonb_object_agg(s.segmento_rbr, s.n) from (
        select segmento_rbr, count(*) n from livre where segmento_rbr is not null and (cardinality(v_cids) = 0 or municipio = any(v_cids)) group by segmento_rbr) s), '{}'::jsonb),
    'vagas', greatest(0, v_max - (select count(*) from public.prospeccao_trabalho t where t.responsavel_id = public.current_pessoa_id() and t.status in ('reservada','atendeu','ligar_depois'))),
    'vagas_max', v_max,
    'itens', coalesce((select jsonb_agg(jsonb_build_object(
        'cnpj', b.cnpj, 'empresa', coalesce(nullif(btrim(b.nome_fantasia), ''), b.razao_social), 'municipio', b.municipio, 'uf', b.uf, 'km', round(b.distancia_km),
        'segmento', b.segmento_rbr, 'atividade', b.cnae_descricao, 'porte', b.porte, 'gigante', coalesce(b.gigante, false), 'nota', b.pontuacao, 'veiculo', b.veiculo_provavel,
        'tem_email', coalesce(nullif(btrim(b.melhor_email), ''), nullif(btrim(b.email), '')) is not null, 'tem_whatsapp', nullif(btrim(b.whatsapp), '') is not null,
        'site', coalesce(b.site_no_ar, false), 'fora_sp', coalesce(b.interestadual, false), 'exporta', coalesce(b.exporta, false),
        'frota_propria', coalesce(b.frota_propria, false), 'vaga_logistica', coalesce(b.vagas_logistica, false), 'unidades', b.unidades_sp)
        order by p.pontuacao desc nulls last, p.distancia_km nulls last, p.cnpj)
      from pagina p join public.prospeccao_base b on b.cnpj = p.cnpj), '[]'::jsonb))
  into v_res;
  return v_res;
end $$;

-- Mesma função da 20261219-1100; o lead nasce com o contato corrigido pela pessoa.
create or replace function public.prospeccao_trab_virar_lead(p_cnpj text, p_contato text default null, p_obs text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_papel text := public.prospeccao_trab_papel(); v_eu uuid := public.current_pessoa_id();
  t public.prospeccao_trabalho%rowtype; b public.prospeccao_base%rowtype; c public.prospeccao_contato%rowtype; v_lead uuid;
begin
  if v_papel is null then raise exception 'Sem permissao.'; end if;
  select * into t from public.prospeccao_trabalho where cnpj = p_cnpj for update;
  if not found or t.status not in ('reservada','atendeu','ligar_depois') then raise exception 'Pegue a empresa antes.'; end if;
  if t.responsavel_id <> v_eu and v_papel <> 'gestor' then raise exception 'Esta empresa esta com outra pessoa.'; end if;
  if not exists (select 1 from public.prospeccao_toques k where k.cnpj = p_cnpj and k.resultado = 'atendeu') then
    raise exception 'So vira lead depois de uma conversa. Registre "atendeu" primeiro.';
  end if;
  select * into b from public.prospeccao_base where cnpj = p_cnpj;
  select * into c from public.prospeccao_contato where cnpj = p_cnpj; -- o que a pessoa corrigiu vale mais que a Receita
  insert into public.leads (nome, empresa, cnpj, tipo_pessoa, whatsapp, email, origem_cidade, origem_uf, origem, status, mensagem, responsavel_id, proxima_acao)
    values (coalesce(nullif(btrim(coalesce(p_contato, '')), ''), c.nome, coalesce(nullif(btrim(b.nome_fantasia), ''), b.razao_social)), b.razao_social, b.cnpj, 'PJ',
            coalesce(c.whatsapp, c.telefone, nullif(btrim(b.whatsapp), ''), nullif(btrim(b.telefone1), '')), coalesce(c.email, nullif(btrim(b.melhor_email), ''), nullif(btrim(b.email), '')),
            b.municipio, case when char_length(coalesce(b.uf, '')) = 2 then b.uf end, 'prospeccao', 'em_contato', nullif(btrim(coalesce(p_obs, '')), ''), t.responsavel_id, 'Fazer a cotacao')
    returning id into v_lead;
  update public.prospeccao_trabalho set status = 'virou_lead', lead_id = v_lead, retornar_em = null, ultimo_toque_em = now(), atualizado_em = now() where cnpj = p_cnpj;
  return jsonb_build_object('ok', true, 'lead_id', v_lead);
end $$;

-- 5) Um registro só, sem cartão em dobro no Quadro (Pedro, 22/12).
-- a) A empresa respondeu por e-mail: sai da Prospecção e passa para Conversas (mesmo estado de quem atendeu a ligação).
create or replace function public.prospeccao_respondeu() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.prospeccao_trabalho set status = 'atendeu', retornar_em = null, ultimo_toque_em = now(), atualizado_em = now()
    where cnpj = new.cnpj and status in ('reservada','ligar_depois');
  return null;
end $$;
drop trigger if exists prospeccao_respondeu on public.prospeccao_caixa_mensagens;
-- a classe chega depois, quando a IA lê: até lá só vale se não parecer resposta automática
create trigger prospeccao_respondeu after insert or update of classe on public.prospeccao_caixa_mensagens for each row
  when (new.direcao = 'entrada' and new.cnpj is not null and new.pasta = 'entrada' and coalesce(new.classe, '') not in ('devolucao','sair','promocao','agora_nao')
    and coalesce(new.assunto, '') !~* '(resposta autom|automatic reply|auto.?reply|out of office|fora do escrit|aus[eê]ncia|undeliver|delivery status)')
  execute function public.prospeccao_respondeu();
-- b) Fez a cotação: o lead e a empresa de mesmo CNPJ saem de "Em conversa", porque quem representa o cliente agora é o cartão da cotação.
create or replace function public.comercial_cotacao_fecha_lead() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_cnpj text;
begin
  select nullif(regexp_replace(coalesce(cnpj, ''), '\D', '', 'g'), '') into v_cnpj from public.clientes where id = new.cliente_id;
  if v_cnpj is null then return null; end if;
  update public.leads set status = 'cotando', cliente_id = new.cliente_id, atualizado_em = now()
    where status in ('novo','em_contato','qualificado') and regexp_replace(coalesce(cnpj, ''), '\D', '', 'g') = v_cnpj;
  update public.prospeccao_trabalho set status = 'virou_lead', retornar_em = null, atualizado_em = now()
    where cnpj = v_cnpj and status in ('reservada','atendeu','ligar_depois');
  return null;
exception when others then
  raise warning 'comercial_cotacao_fecha_lead: %', sqlerrm; return null; -- arrumar o Quadro nunca impede de salvar a cotação
end $$;
drop trigger if exists comercial_cotacao_fecha_lead on public.cotacoes;
create trigger comercial_cotacao_fecha_lead after insert or update of cliente_id on public.cotacoes for each row when (new.cliente_id is not null and not coalesce(new.eh_teste, false)) execute function public.comercial_cotacao_fecha_lead();

revoke all on function public.comercial_assinatura(uuid), public.comercial_minha_assinatura(), public.comercial_perfil_ler(uuid), public.comercial_perfil_salvar(uuid, jsonb), public.prospeccao_fone(text), public.prospeccao_fones_bons(text), public.prospeccao_trab_minha(text),
  public.prospeccao_trab_contato(text), public.prospeccao_trab_contato_salvar(text, jsonb), public.prospeccao_trab_telefone_errado(text, text, text), public.prospeccao_numero_novo(text), public.prospeccao_nao_contatar_manual(), public.prospeccao_respondeu(), public.comercial_cotacao_fecha_lead() from public, anon, authenticated;
grant execute on function public.comercial_minha_assinatura(), public.comercial_perfil_ler(uuid), public.comercial_perfil_salvar(uuid, jsonb), public.prospeccao_trab_contato(text), public.prospeccao_trab_contato_salvar(text, jsonb), public.prospeccao_trab_telefone_errado(text, text, text) to authenticated;
