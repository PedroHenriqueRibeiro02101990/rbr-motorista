-- Importação automática da base da Receita com todos os campos (08/12/2026, pedido do Pedro: "isso deve ser automatico").
-- Rollback: supabase/rollback/rollback-20261208-1900-importacao-auto-base-completa.sql
--
-- Problema: o agente do PC importa pela central_importar_base, que só gravava as colunas básicas do CSV
-- (site, WhatsApp, melhor e-mail, verificação etc. eram descartados) e não calculava a nota. Só o botão
-- do Radar (radar_importar_base) gravava tudo. Além disso, nada criava o comando importar_base quando a
-- LISTAS terminava, mesmo com CENTRAL_IMPORTAR_AUTO = sim.
--
-- 1) radar_gravar_linhas_base: gravação única (mesma regra do botão do Radar), sem checagem de permissão,
--    sem EXECUTE para ninguém além do dono. As duas portas (Radar e agente) checam a permissão e chamam esta.
-- 2) prospeccao_base.nota_pendente: a nota é calculada fora da chamada do agente (5000 linhas + nota não
--    cabem nos 8 s do PostgREST). Job radar-nota-pendente (a cada 3 min) calcula até 8000 por vez.
-- 3) Job central-importar-auto (a cada 10 min): com CENTRAL_IMPORTAR_AUTO = sim, se a LISTAS terminou "ok"
--    depois do último importar_base e não há importação aberta, cria o comando importar_base para o agente.
-- Nada é apagado. Nenhuma flag de envio/leitura muda.

alter table public.prospeccao_base add column if not exists nota_pendente boolean not null default false;
create index if not exists prospeccao_base_nota_pendente_idx on public.prospeccao_base (cnpj) where nota_pendente;

create or replace function public.radar_gravar_linhas_base(p_linhas jsonb, p_lote text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare v_n int := 0; v_u int := 0; v_tot int; v_cnpjs text[] := '{}';
  v_lote text := left(nullif(btrim(p_lote), ''), 80);
begin
  if jsonb_typeof(p_linhas) <> 'array' then raise exception 'Lote invalido.'; end if;
  v_tot := jsonb_array_length(p_linhas);
  -- As regras de radar_sim, radar_porte_texto, radar_restricao_cnae e radar_segmento_slug estão escritas aqui dentro:
  -- chamar essas funções (têm SET search_path, o banco não as embute) custava ~80 µs por chamada, ~7 s por 5000 linhas.
  -- Mesma regra do botão do Radar, em uma única instrução (rápido o bastante para 5000 linhas dentro dos 8 s).
  -- e-mail de contato: o melhor do site (com MX, não "invalido") > o da Receita (se não for de contador).
  with brutas as (
    select r, ord,
           regexp_replace(coalesce(r->>'cnpj', r->>'cnpj_formatado', ''), '\D', '', 'g') as cnpj,
           (case btrim(coalesce(r->>'porte',''))
             when '01' then 'ME' when '1' then 'ME' when '03' then 'EPP' when '3' then 'EPP' when '05' then 'Demais' when '5' then 'Demais'
             when '00' then null when '' then null
             else case upper(btrim(r->>'porte')) when 'ME' then 'ME' when 'EPP' then 'EPP' when 'DEMAIS' then 'Demais' when 'MEI' then 'MEI' else btrim(r->>'porte') end end) as porte
           , regexp_replace(coalesce(r->>'cnae_principal',''), '\D', '', 'g') as cnae_dig
           , lower(translate(coalesce(r->>'segmento_rbr',''), 'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ', 'aaaaaeeeeiiiiooooouuuucAAAAAEEEEIIIIOOOOOUUUUC')) as seg_txt
      from jsonb_array_elements(p_linhas) with ordinality as t(r, ord)
  ), validas as (
    select distinct on (cnpj) * from brutas
     where cnpj ~ '^[0-9]{14}$' and coalesce(btrim(r->>'razao_social'), '') <> '' and porte is distinct from 'MEI'
     order by cnpj, ord desc
  ), e as (
    select v.*,
           lower(nullif(btrim(r->>'email'), '')) as email_rec,
           case when lower(coalesce(r->>'email_verificado','')) = 'invalido' then null else lower(nullif(btrim(r->>'melhor_email'), '')) end as melhor,
           (case when lower(btrim(coalesce(r->>'melhor_email_mx',''))) in ('sim','s','true','1','yes') then true when lower(btrim(coalesce(r->>'melhor_email_mx',''))) in ('nao','não','n','false','0','no') then false end) as mx,
           coalesce((case when lower(btrim(coalesce(r->>'email_contador',''))) in ('sim','s','true','1','yes') then true when lower(btrim(coalesce(r->>'email_contador',''))) in ('nao','não','n','false','0','no') then false end), false) as contador,
           lower(coalesce(r->>'dominio_valido','')) in ('sim','true','1','s') as dom_ok
      from validas v
  ), f as (
    select e.*,
           case when melhor is not null and coalesce(mx, false) then melhor
                when email_rec is not null and not contador then email_rec end as email_final,
           case when melhor is not null and coalesce(mx, false) then null
                when email_rec is not null and not contador then null
                when contador then 'e-mail da Receita e do contador' else 'sem e-mail' end as motivo_sem
      from e
  ), gravadas as (
    insert into public.prospeccao_base as b (cnpj, prioridade, cnpj_formatado, razao_social, nome_fantasia, segmento_rbr, cnae_principal, cnae_descricao, porte, capital_social,
      matriz_filial, gigante, data_inicio, logradouro, numero, complemento, bairro, municipio, uf, cep, distancia_km, telefone1, telefone2, email, dominio_email,
      dominio_valido, tem_site, motivo, origem, restricao, importado_em, lote_importacao, nota_pendente,
      email_receita, cnpjs_no_dominio, email_contador, spf, site_no_ar, site_cita_empresa, site_atualizado, site_titulo, melhor_email, melhor_email_mx,
      emails_site, telefones_site, whatsapp, instagram, facebook, linkedin, cep_site, endereco_site, unidades_sp, interestadual, exporta,
      mais_de_uma_unidade, vende_b2b, frota_propria, vagas_logistica, veiculo_provavel, sem_email_motivo, site_encontrado, site_confianca, email_verificado)
    select cnpj, r->>'prioridade', r->>'cnpj_formatado', btrim(r->>'razao_social'), nullif(r->>'nome_fantasia',''),
      coalesce(case
        when seg_txt ~ 'evento|show' then 'eventos_shows' when seg_txt ~ 'estrutura|galpo' then 'estruturas_galpoes'
        when seg_txt ~ 'papel|embalagem' then 'papel_embalagens' when seg_txt ~ 'atacad' then 'atacadistas'
        when seg_txt ~ 'autopeca|auto peca' then 'autopecas' when seg_txt ~ 'movel|moveis|colchoe' then 'moveis_colchoes'
        when seg_txt ~ 'eletrodomestic|eletronic' then 'eletro_eletronicos' when seg_txt ~ 'locacao' then 'locacao_maquinas'
        when seg_txt ~ 'agricola' then 'maquinas_agricolas' when seg_txt ~ 'recicla|sucata' then 'reciclagem_sucata'
        when seg_txt ~ 'pneu|borracha' then 'pneus_borracha' when seg_txt ~ 'ceramic' then 'ceramica'
        when seg_txt ~ 'cimento' then 'cimento' when seg_txt ~ 'aliment' then 'alimentos' when seg_txt ~ 'bebida' then 'bebidas'
        when seg_txt ~ 'plastic' then 'plasticos' when seg_txt ~ 'metalurg' then 'metalurgia' when seg_txt ~ 'maquina' then 'maquinas'
      end, r->>'segmento_rbr'), r->>'cnae_principal', r->>'cnae_descricao',
      porte, nullif(replace(coalesce(r->>'capital_social',''), ',', '.'), '')::numeric, r->>'matriz_filial', lower(coalesce(r->>'gigante','')) in ('sim','true','1','s'),
      r->>'data_inicio', r->>'logradouro', r->>'numero', r->>'complemento', r->>'bairro', r->>'municipio', upper(r->>'uf'), r->>'cep',
      nullif(replace(coalesce(r->>'distancia_km',''), ',', '.'), '')::numeric, r->>'telefone1', r->>'telefone2', email_final, lower(nullif(r->>'dominio_email','')),
      (dom_ok or (melhor is not null and coalesce(mx, false))), coalesce((case when lower(btrim(coalesce(r->>'site_no_ar',''))) in ('sim','s','true','1','yes') then true when lower(btrim(coalesce(r->>'site_no_ar',''))) in ('nao','não','n','false','0','no') then false end), lower(coalesce(r->>'tem_site','')) in ('sim','true','1','s')), r->>'motivo', r->>'origem',
      (case when cnae_dig like '2013%' then 'fertilizante' when cnae_dig like '2063%' then 'cosmetico'
                 when cnae_dig like '21%' then 'medicamento' when cnae_dig like '20%' then 'quimico' end), now(), v_lote, true,
      email_rec, nullif(regexp_replace(coalesce(r->>'cnpjs_no_dominio',''), '\D', '', 'g'), '')::int, contador, (case when lower(btrim(coalesce(r->>'spf',''))) in ('sim','s','true','1','yes') then true when lower(btrim(coalesce(r->>'spf',''))) in ('nao','não','n','false','0','no') then false end),
      (case when lower(btrim(coalesce(r->>'site_no_ar',''))) in ('sim','s','true','1','yes') then true when lower(btrim(coalesce(r->>'site_no_ar',''))) in ('nao','não','n','false','0','no') then false end), (case when lower(btrim(coalesce(r->>'site_cita_empresa',''))) in ('sim','s','true','1','yes') then true when lower(btrim(coalesce(r->>'site_cita_empresa',''))) in ('nao','não','n','false','0','no') then false end), (case when lower(btrim(coalesce(r->>'site_atualizado',''))) in ('sim','s','true','1','yes') then true when lower(btrim(coalesce(r->>'site_atualizado',''))) in ('nao','não','n','false','0','no') then false end), nullif(left(r->>'site_titulo', 200), ''),
      melhor, mx, nullif(r->>'emails_site',''), nullif(r->>'telefones_site',''), nullif(coalesce(nullif(r->>'whatsapp',''), r->>'provavel_whatsapp'), ''),
      nullif(r->>'instagram',''), nullif(r->>'facebook',''), nullif(r->>'linkedin',''), nullif(r->>'cep_site',''), nullif(left(r->>'endereco_site', 300), ''),
      nullif(regexp_replace(coalesce(r->>'unidades_sp',''), '\D', '', 'g'), '')::int, (case when lower(btrim(coalesce(r->>'interestadual',''))) in ('sim','s','true','1','yes') then true when lower(btrim(coalesce(r->>'interestadual',''))) in ('nao','não','n','false','0','no') then false end), (case when lower(btrim(coalesce(r->>'exporta',''))) in ('sim','s','true','1','yes') then true when lower(btrim(coalesce(r->>'exporta',''))) in ('nao','não','n','false','0','no') then false end),
      (case when lower(btrim(coalesce(r->>'mais_de_uma_unidade',''))) in ('sim','s','true','1','yes') then true when lower(btrim(coalesce(r->>'mais_de_uma_unidade',''))) in ('nao','não','n','false','0','no') then false end), (case when lower(btrim(coalesce(r->>'vende_b2b',''))) in ('sim','s','true','1','yes') then true when lower(btrim(coalesce(r->>'vende_b2b',''))) in ('nao','não','n','false','0','no') then false end), (case when lower(btrim(coalesce(r->>'frota_propria',''))) in ('sim','s','true','1','yes') then true when lower(btrim(coalesce(r->>'frota_propria',''))) in ('nao','não','n','false','0','no') then false end), (case when lower(btrim(coalesce(r->>'vagas_logistica',''))) in ('sim','s','true','1','yes') then true when lower(btrim(coalesce(r->>'vagas_logistica',''))) in ('nao','não','n','false','0','no') then false end),
      nullif(r->>'veiculo_provavel',''), motivo_sem, nullif(r->>'site_encontrado',''), nullif(r->>'site_confianca',''), nullif(r->>'email_verificado','')
    from f
    on conflict (cnpj) do update set prioridade = excluded.prioridade, cnpj_formatado = excluded.cnpj_formatado, razao_social = excluded.razao_social, nome_fantasia = excluded.nome_fantasia,
      segmento_rbr = excluded.segmento_rbr, cnae_principal = excluded.cnae_principal, cnae_descricao = excluded.cnae_descricao, porte = excluded.porte, capital_social = excluded.capital_social,
      matriz_filial = excluded.matriz_filial, gigante = excluded.gigante, data_inicio = excluded.data_inicio, logradouro = excluded.logradouro, numero = excluded.numero,
      complemento = excluded.complemento, bairro = excluded.bairro, municipio = excluded.municipio, uf = excluded.uf, cep = excluded.cep, distancia_km = excluded.distancia_km,
      telefone1 = excluded.telefone1, telefone2 = excluded.telefone2, email = excluded.email, dominio_email = excluded.dominio_email, dominio_valido = excluded.dominio_valido,
      tem_site = excluded.tem_site, motivo = excluded.motivo, origem = excluded.origem, restricao = excluded.restricao, importado_em = now(),
      lote_importacao = coalesce(excluded.lote_importacao, b.lote_importacao), nota_pendente = true,
      email_receita = excluded.email_receita, cnpjs_no_dominio = excluded.cnpjs_no_dominio, email_contador = excluded.email_contador, spf = excluded.spf,
      site_no_ar = excluded.site_no_ar, site_cita_empresa = excluded.site_cita_empresa, site_atualizado = excluded.site_atualizado, site_titulo = excluded.site_titulo,
      melhor_email = excluded.melhor_email, melhor_email_mx = excluded.melhor_email_mx, emails_site = excluded.emails_site, telefones_site = excluded.telefones_site,
      whatsapp = excluded.whatsapp, instagram = excluded.instagram, facebook = excluded.facebook, linkedin = excluded.linkedin, cep_site = excluded.cep_site,
      endereco_site = excluded.endereco_site, unidades_sp = excluded.unidades_sp, interestadual = excluded.interestadual, exporta = excluded.exporta,
      mais_de_uma_unidade = excluded.mais_de_uma_unidade, vende_b2b = excluded.vende_b2b, frota_propria = excluded.frota_propria, vagas_logistica = excluded.vagas_logistica,
      veiculo_provavel = excluded.veiculo_provavel, sem_email_motivo = excluded.sem_email_motivo, site_encontrado = excluded.site_encontrado, site_confianca = excluded.site_confianca, email_verificado = excluded.email_verificado
    returning b.cnpj, (xmax = 0) as novo
  )
  select coalesce(array_agg(cnpj), '{}'), count(*) filter (where novo), count(*) filter (where not novo)
    into v_cnpjs, v_n, v_u from gravadas;
  update public.prospeccao_base b set ja_na_lista = true
   where not b.ja_na_lista and b.cnpj = any(v_cnpjs) and exists (select 1 from public.prospeccao_empresas e where e.cnpj = b.cnpj);
  return jsonb_build_object('novos', v_n, 'atualizados', v_u, 'ignorados', v_tot - v_n - v_u, 'cnpjs', to_jsonb(v_cnpjs));
end $function$;
revoke all on function public.radar_gravar_linhas_base(jsonb, text) from public, anon, authenticated;

-- Porta do agente do PC: mesma assinatura e mesmo retorno de antes (novos, repetidos, ignorados); até 5000 linhas.
create or replace function public.central_importar_base(p_linhas jsonb, p_lote text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare v jsonb;
begin
  if not (public.central_eh_agente() or public.central_eh_admin()) then raise exception 'Sem permissao.'; end if;
  if jsonb_typeof(p_linhas) <> 'array' or jsonb_array_length(p_linhas) > 5000 then raise exception 'Lote invalido (maximo 5000 linhas).'; end if;
  v := public.radar_gravar_linhas_base(p_linhas, p_lote);
  return jsonb_build_object('novos', v->'novos', 'repetidos', v->'atualizados', 'ignorados', v->'ignorados');
end $function$;

-- Porta do botão do Radar: até 1000 linhas, nota calculada na hora (como antes).
create or replace function public.radar_importar_base(p_linhas jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare v jsonb; v_cnpjs text[];
begin
  if public.current_papel() is distinct from 'gestor_rbr' then raise exception 'Sem permissao.'; end if;
  if jsonb_typeof(p_linhas) <> 'array' or jsonb_array_length(p_linhas) > 1000 then raise exception 'Lote invalido (maximo 1000 linhas).'; end if;
  v := public.radar_gravar_linhas_base(p_linhas, null);
  select coalesce(array_agg(x), '{}') into v_cnpjs from jsonb_array_elements_text(v->'cnpjs') x;
  perform public.radar_recalcular_nota(v_cnpjs);
  update public.prospeccao_base set nota_pendente = false where cnpj = any(v_cnpjs);
  return jsonb_build_object('novos', v->'novos', 'atualizados', v->'atualizados', 'ignorados', v->'ignorados');
end $function$;

-- Nota das linhas pendentes, em blocos (roda pelo pg_cron, sem o limite de 8 s).
create or replace function public.radar_recalcular_nota_pendentes(p_max int default 8000)
returns integer
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare v_cnpjs text[]; v_n int;
begin
  select coalesce(array_agg(cnpj), '{}') into v_cnpjs from (select cnpj from public.prospeccao_base where nota_pendente limit greatest(1, least(p_max, 20000))) s;
  if cardinality(v_cnpjs) = 0 then return 0; end if;
  v_n := public.radar_recalcular_nota(v_cnpjs);
  update public.prospeccao_base set nota_pendente = false where cnpj = any(v_cnpjs);
  return v_n;
end $function$;
revoke all on function public.radar_recalcular_nota_pendentes(int) from public, anon, authenticated;

-- Cria o importar_base sozinho quando a LISTAS termina (CENTRAL_IMPORTAR_AUTO = sim).
create or replace function public.central_importar_auto()
returns text
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare v_robo public.central_robos; v_ult timestamptz; v_lista jsonb; v_lote text;
begin
  if coalesce((select valor #>> '{}' from public.parametros_sistema where chave = 'CENTRAL_IMPORTAR_AUTO'), 'nao') <> 'sim' then return 'desligado'; end if;
  select * into v_robo from public.central_robos where id = 'garimpo_listas';
  if v_robo.ultimo_fim is null or coalesce(v_robo.ultimo_resultado, '') !~* '^ok' then return 'listas sem rodada ok'; end if;
  if exists (select 1 from public.central_comandos where comando = 'importar_base' and status in ('pendente','executando')) then return 'importacao aberta'; end if;
  select max(criado_em) into v_ult from public.central_comandos where comando = 'importar_base' and status = 'feito';
  if v_ult is not null and v_ult >= v_robo.ultimo_fim then return 'em dia'; end if;
  -- erro recente: espera 1 h antes de tentar de novo
  if exists (select 1 from public.central_comandos where comando = 'importar_base' and status = 'erro' and criado_em > greatest(v_robo.ultimo_fim, now() - interval '1 hour')) then return 'aguardando apos erro'; end if;
  select resumo_json->'lista' into v_lista from public.central_heartbeat order by ultimo_batimento desc limit 1;
  v_lote := 'auto-' || to_char(v_robo.ultimo_fim at time zone 'America/Sao_Paulo', 'YYYYMMDD-HH24MI');
  insert into public.central_comandos (robo_id, comando, parametros)
  values ('garimpo_listas', 'importar_base', jsonb_build_object('lote', v_lote, 'total_empresas', v_lista->'empresas', 'total_contatos', v_lista->'contatos', 'automatico', true));
  insert into public.central_registro (o_que, antes, depois, desfazivel)
  values ('Importacao automatica pedida ao agente (lote ' || v_lote || ')', null, jsonb_build_object('lote', v_lote), false);
  return 'pedido ' || v_lote;
end $function$;
revoke all on function public.central_importar_auto() from public, anon, authenticated;

-- Tudo que já está na base entra na fila da nota (nunca foi calculada para o lote de 26/11).
update public.prospeccao_base set nota_pendente = true where pontuacao is null;

select cron.schedule('radar-nota-pendente', '*/3 * * * *', 'select public.radar_recalcular_nota_pendentes(8000)');
select cron.schedule('central-importar-auto', '*/10 * * * *', 'select public.central_importar_auto()');
