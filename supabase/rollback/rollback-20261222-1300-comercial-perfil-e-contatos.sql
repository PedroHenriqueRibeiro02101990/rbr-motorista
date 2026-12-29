-- Desfaz 20261222-1300. Primeiro volta as funções antigas (textos originais), depois tira o que era novo. Perfis e contatos digitados são apagados.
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
          or (t.status = 'sem_interesse' and coalesce(t.ultimo_toque_em, t.reservada_em) < now() - interval '180 days')))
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
drop trigger if exists prospeccao_nao_contatar_manual on public.prospeccao_toques;
drop function if exists public.prospeccao_nao_contatar_manual(), public.prospeccao_numero_novo(text), public.prospeccao_trab_telefone_errado(text, text, text), public.prospeccao_trab_contato_salvar(text, jsonb), public.prospeccao_trab_contato(text),
  public.prospeccao_trab_minha(text), public.prospeccao_fones_bons(text), public.prospeccao_fone(text), public.comercial_perfil_salvar(uuid, jsonb), public.comercial_perfil_ler(uuid), public.comercial_minha_assinatura(), public.comercial_assinatura(uuid);
drop table if exists public.prospeccao_contato;
drop table if exists public.comercial_perfil;
drop trigger if exists prospeccao_respondeu on public.prospeccao_caixa_mensagens;
drop trigger if exists comercial_cotacao_fecha_lead on public.cotacoes;
drop function if exists public.prospeccao_respondeu(), public.comercial_cotacao_fecha_lead();
