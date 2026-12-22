-- Radar do vendedor (22/12/2026, pedido do Pedro: "integre ela para o vendedor"). ADITIVA: só cria funções novas; não muda tabela nem dado.
-- Depende de 20261219-1100 (aplicada) e de 20261222-0900 (prospeccao_trab_pedir_sugestao).
-- Rollback: supabase/rollback/rollback-20261222-1200-prospeccao-radar-vendedor.sql
-- STATUS: NAO APLICADA. Só com o OK do Pedro. A flag PROSPECCAO_TRAB_LIBERADA continua "nao" (só o Pedro vê).
set local lock_timeout = '8s';

-- 1) Buscar nas empresas livres. Telefone, e-mail e WhatsApp NÃO saem aqui (só se existem): o contato aparece depois de pegar a empresa.
--    A regra de "livre" é a mesma de prospeccao_trab_elegivel, escrita em conjunto porque linha a linha não aguenta 66 mil empresas.
--    Quem confere de verdade na hora de reservar continua sendo prospeccao_trab_pegar.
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

-- 2) Pegar várias de uma vez (até 30). Usa as mesmas funções de pegar e de pedir sugestão: mesmas travas, uma regra só.
create or replace function public.prospeccao_radar_pegar(p_cnpjs text[], p_ia boolean default true) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_c text; r jsonb; v_pegas int := 0; v_ocupadas int := 0; v_ia int := 0; v_limite boolean := false;
begin
  if public.prospeccao_trab_papel() is null then raise exception 'Sem permissao.'; end if;
  if coalesce(cardinality(p_cnpjs), 0) = 0 then raise exception 'Escolha pelo menos uma empresa.'; end if;
  if cardinality(p_cnpjs) > 30 then raise exception 'No maximo 30 empresas por vez.'; end if;
  foreach v_c in array p_cnpjs loop
    r := public.prospeccao_trab_pegar(v_c);
    if (r->>'ok')::boolean then
      v_pegas := v_pegas + 1;
      if p_ia and exists (select 1 from public.prospeccao_base b where b.cnpj = v_c and coalesce(nullif(btrim(b.melhor_email), ''), nullif(btrim(b.email), '')) is not null) then
        perform public.prospeccao_trab_pedir_sugestao(v_c, 'primeiro_contato', null);
        v_ia := v_ia + 1;
      end if;
    elsif r->>'motivo' = 'limite' then v_limite := true; exit;
    else v_ocupadas := v_ocupadas + 1;
    end if;
  end loop;
  return jsonb_build_object('pegas', v_pegas, 'ocupadas', v_ocupadas, 'limite', v_limite, 'ia', v_ia);
end $$;

-- 3) Minhas empresas: em que pé está cada uma, inclusive as que viraram lead ou foram encerradas, e os números da pessoa nos últimos 7 dias.
create or replace function public.prospeccao_radar_minhas(p_todos boolean default false) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_papel text := public.prospeccao_trab_papel(); v_eu uuid := public.current_pessoa_id(); v_todos boolean;
begin
  if v_papel is null then raise exception 'Sem permissao.'; end if;
  v_todos := coalesce(p_todos, false) and v_papel = 'gestor';
  return jsonb_build_object(
    'itens', coalesce((select jsonb_agg(x.j order by x.em desc) from (
      select t.atualizado_em as em, jsonb_build_object(
          'cnpj', b.cnpj, 'empresa', coalesce(nullif(btrim(b.nome_fantasia), ''), b.razao_social), 'razao_social', b.razao_social, 'municipio', b.municipio, 'uf', b.uf,
          'segmento', b.segmento_rbr, 'porte', b.porte, 'nota', b.pontuacao, 'classe', b.classe,
          'telefone', coalesce(nullif(btrim(b.telefone1), ''), nullif(btrim(b.telefone2), '')), 'whatsapp', nullif(btrim(b.whatsapp), ''),
          'email', coalesce(nullif(btrim(b.melhor_email), ''), nullif(btrim(b.email), '')), 'site', nullif(btrim(b.site_encontrado), ''), 'veiculo', b.veiculo_provavel,
          'status', t.status, 'retornar_em', t.retornar_em, 'tentativas', t.tentativas, 'lead_id', t.lead_id, 'responsavel_id', t.responsavel_id, 'responsavel_nome', pe.nome,
          'meu', t.responsavel_id = v_eu, 'ultimo_canal', k.canal, 'ultimo_em', k.criado_em, 'ultima_anotacao', k.anotacao) as j
        from public.prospeccao_trabalho t
        join public.prospeccao_base b on b.cnpj = t.cnpj
        left join public.pessoas pe on pe.id = t.responsavel_id
        left join lateral (select canal, criado_em, anotacao from public.prospeccao_toques q where q.cnpj = t.cnpj order by q.criado_em desc limit 1) k on true
       where v_todos or t.responsavel_id = v_eu
       order by (t.status in ('reservada','atendeu','ligar_depois')) desc, t.atualizado_em desc limit 500) x), '[]'::jsonb),
    'numeros', (select jsonb_build_object(
        'contatos', count(*) filter (where canal <> 'nota'), 'hoje', count(*) filter (where canal <> 'nota' and (criado_em at time zone 'America/Sao_Paulo')::date = (now() at time zone 'America/Sao_Paulo')::date),
        'conversas', count(*) filter (where resultado = 'atendeu'),
        'leads', (select count(*) from public.prospeccao_trabalho t where t.status = 'virou_lead' and t.atualizado_em >= now() - interval '7 days' and (v_todos or t.responsavel_id = v_eu)))
      from public.prospeccao_toques where criado_em >= now() - interval '7 days' and (v_todos or pessoa_id = v_eu)));
end $$;

revoke all on function public.prospeccao_radar_buscar(jsonb), public.prospeccao_radar_pegar(text[], boolean), public.prospeccao_radar_minhas(boolean) from public, anon;
grant execute on function public.prospeccao_radar_buscar(jsonb), public.prospeccao_radar_pegar(text[], boolean), public.prospeccao_radar_minhas(boolean) to authenticated;
