-- Rollback de 20261208-1900-importacao-auto-base-completa.sql: volta central_importar_base e radar_importar_base
-- ao que estava em produção em 08/12/2026, tira os 2 jobs e as funções novas. Os dados gravados ficam (nada é apagado).

select cron.unschedule('radar-nota-pendente') where exists (select 1 from cron.job where jobname = 'radar-nota-pendente');
select cron.unschedule('central-importar-auto') where exists (select 1 from cron.job where jobname = 'central-importar-auto');

CREATE OR REPLACE FUNCTION public.central_importar_base(p_linhas jsonb, p_lote text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare r jsonb; v_cnpj text; v_novo boolean; v_n int := 0; v_u int := 0; v_i int := 0; v_lote text := left(nullif(btrim(p_lote), ''), 80);
begin
  if not (public.central_eh_agente() or public.central_eh_admin()) then raise exception 'Sem permissao.'; end if;
  if jsonb_typeof(p_linhas) <> 'array' or jsonb_array_length(p_linhas) > 5000 then raise exception 'Lote invalido (maximo 5000 linhas).'; end if;
  for r in select * from jsonb_array_elements(p_linhas) loop
    v_cnpj := regexp_replace(coalesce(r->>'cnpj', r->>'cnpj_formatado', ''), '\D', '', 'g');
    if v_cnpj !~ '^[0-9]{14}$' or coalesce(btrim(r->>'razao_social'), '') = '' or upper(coalesce(r->>'porte','')) = 'MEI' then v_i := v_i + 1; continue; end if;
    insert into public.prospeccao_base as b (cnpj, prioridade, cnpj_formatado, razao_social, nome_fantasia, segmento_rbr, cnae_principal, cnae_descricao, porte, capital_social,
      matriz_filial, gigante, data_inicio, logradouro, numero, complemento, bairro, municipio, uf, cep, distancia_km, telefone1, telefone2, email, dominio_email,
      dominio_valido, tem_site, motivo, origem, restricao, importado_em, lote_importacao)
    values (v_cnpj, r->>'prioridade', r->>'cnpj_formatado', btrim(r->>'razao_social'), nullif(r->>'nome_fantasia',''), r->>'segmento_rbr', r->>'cnae_principal', r->>'cnae_descricao',
      r->>'porte', nullif(replace(coalesce(r->>'capital_social',''), ',', '.'), '')::numeric, r->>'matriz_filial', lower(coalesce(r->>'gigante','')) in ('sim','true','1','s'),
      r->>'data_inicio', r->>'logradouro', r->>'numero', r->>'complemento', r->>'bairro', r->>'municipio', upper(r->>'uf'), r->>'cep',
      nullif(replace(coalesce(r->>'distancia_km',''), ',', '.'), '')::numeric, r->>'telefone1', r->>'telefone2', lower(nullif(btrim(r->>'email'),'')), lower(nullif(r->>'dominio_email','')),
      lower(coalesce(r->>'dominio_valido','')) in ('sim','true','1','s'), lower(coalesce(r->>'tem_site','')) in ('sim','true','1','s'), r->>'motivo', r->>'origem',
      public.radar_restricao_cnae(r->>'cnae_principal'), now(), v_lote)
    on conflict (cnpj) do update set prioridade = excluded.prioridade, cnpj_formatado = excluded.cnpj_formatado, razao_social = excluded.razao_social, nome_fantasia = excluded.nome_fantasia,
      segmento_rbr = excluded.segmento_rbr, cnae_principal = excluded.cnae_principal, cnae_descricao = excluded.cnae_descricao, porte = excluded.porte, capital_social = excluded.capital_social,
      matriz_filial = excluded.matriz_filial, gigante = excluded.gigante, data_inicio = excluded.data_inicio, logradouro = excluded.logradouro, numero = excluded.numero,
      complemento = excluded.complemento, bairro = excluded.bairro, municipio = excluded.municipio, uf = excluded.uf, cep = excluded.cep, distancia_km = excluded.distancia_km,
      telefone1 = excluded.telefone1, telefone2 = excluded.telefone2, email = excluded.email, dominio_email = excluded.dominio_email, dominio_valido = excluded.dominio_valido,
      tem_site = excluded.tem_site, motivo = excluded.motivo, origem = excluded.origem, restricao = excluded.restricao, importado_em = now()
    returning (xmax = 0) into v_novo;
    if v_novo then v_n := v_n + 1; else v_u := v_u + 1; end if;
  end loop;
  update public.prospeccao_base b set ja_na_lista = true
   where not b.ja_na_lista and exists (select 1 from public.prospeccao_empresas e where e.cnpj = b.cnpj)
     and b.cnpj in (select regexp_replace(coalesce(x->>'cnpj', x->>'cnpj_formatado', ''), '\D', '', 'g') from jsonb_array_elements(p_linhas) x);
  return jsonb_build_object('novos', v_n, 'repetidos', v_u, 'ignorados', v_i);
end $function$;

create or replace function public.radar_importar_base(p_linhas jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare r jsonb; v_cnpj text; v_novo boolean; v_n int := 0; v_u int := 0; v_i int := 0; v_porte text; v_seg text;
  v_email_rec text; v_melhor text; v_mx boolean; v_contador boolean; v_email text; v_motivo text; v_dom_ok boolean; v_cnpjs text[] := '{}';
begin
  if public.current_papel() is distinct from 'gestor_rbr' then raise exception 'Sem permissao.'; end if;
  if jsonb_typeof(p_linhas) <> 'array' or jsonb_array_length(p_linhas) > 1000 then raise exception 'Lote invalido (maximo 1000 linhas).'; end if;
  for r in select * from jsonb_array_elements(p_linhas) loop
    v_cnpj := regexp_replace(coalesce(r->>'cnpj', r->>'cnpj_formatado', ''), '\D', '', 'g');
    v_porte := public.radar_porte_texto(r->>'porte');
    v_seg := coalesce(public.radar_segmento_slug(r->>'segmento_rbr'), r->>'segmento_rbr');
    if v_cnpj !~ '^[0-9]{14}$' or coalesce(btrim(r->>'razao_social'), '') = '' or v_porte = 'MEI' then v_i := v_i + 1; continue; end if;

    v_email_rec := lower(nullif(btrim(r->>'email'), ''));
    v_melhor := lower(nullif(btrim(r->>'melhor_email'), ''));
    v_mx := public.radar_sim(r->>'melhor_email_mx');
    v_contador := coalesce(public.radar_sim(r->>'email_contador'), false);
    v_dom_ok := lower(coalesce(r->>'dominio_valido','')) in ('sim','true','1','s');
    v_motivo := null;
    -- e-mail de contato: o melhor do site (com MX) > o da Receita (se nao for de contador)
    if lower(coalesce(r->>'email_verificado','')) = 'invalido' then v_melhor := null; end if;
    if v_melhor is not null and coalesce(v_mx, false) then
      v_email := v_melhor; v_dom_ok := true;
    elsif v_email_rec is not null and not v_contador then
      v_email := v_email_rec;
    else
      v_email := null;
      v_motivo := case when v_contador then 'e-mail da Receita e do contador' else 'sem e-mail' end;
    end if;

    insert into public.prospeccao_base as b (cnpj, prioridade, cnpj_formatado, razao_social, nome_fantasia, segmento_rbr, cnae_principal, cnae_descricao, porte, capital_social,
      matriz_filial, gigante, data_inicio, logradouro, numero, complemento, bairro, municipio, uf, cep, distancia_km, telefone1, telefone2, email, dominio_email,
      dominio_valido, tem_site, motivo, origem, restricao, importado_em,
      email_receita, cnpjs_no_dominio, email_contador, spf, site_no_ar, site_cita_empresa, site_atualizado, site_titulo, melhor_email, melhor_email_mx,
      emails_site, telefones_site, whatsapp, instagram, facebook, linkedin, cep_site, endereco_site, unidades_sp, interestadual, exporta,
      mais_de_uma_unidade, vende_b2b, frota_propria, vagas_logistica, veiculo_provavel, sem_email_motivo, site_encontrado, site_confianca, email_verificado)
    values (v_cnpj, r->>'prioridade', r->>'cnpj_formatado', btrim(r->>'razao_social'), nullif(r->>'nome_fantasia',''), v_seg, r->>'cnae_principal', r->>'cnae_descricao',
      v_porte, nullif(replace(coalesce(r->>'capital_social',''), ',', '.'), '')::numeric, r->>'matriz_filial', lower(coalesce(r->>'gigante','')) in ('sim','true','1','s'),
      r->>'data_inicio', r->>'logradouro', r->>'numero', r->>'complemento', r->>'bairro', r->>'municipio', upper(r->>'uf'), r->>'cep',
      nullif(replace(coalesce(r->>'distancia_km',''), ',', '.'), '')::numeric, r->>'telefone1', r->>'telefone2', v_email, lower(nullif(r->>'dominio_email','')),
      v_dom_ok, coalesce(public.radar_sim(r->>'site_no_ar'), lower(coalesce(r->>'tem_site','')) in ('sim','true','1','s')), r->>'motivo', r->>'origem',
      public.radar_restricao_cnae(r->>'cnae_principal'), now(),
      v_email_rec, nullif(regexp_replace(coalesce(r->>'cnpjs_no_dominio',''), '\D', '', 'g'), '')::int, v_contador, public.radar_sim(r->>'spf'),
      public.radar_sim(r->>'site_no_ar'), public.radar_sim(r->>'site_cita_empresa'), public.radar_sim(r->>'site_atualizado'), nullif(left(r->>'site_titulo', 200), ''),
      v_melhor, v_mx, nullif(r->>'emails_site',''), nullif(r->>'telefones_site',''), nullif(coalesce(nullif(r->>'whatsapp',''), r->>'provavel_whatsapp'), ''),
      nullif(r->>'instagram',''), nullif(r->>'facebook',''), nullif(r->>'linkedin',''), nullif(r->>'cep_site',''), nullif(left(r->>'endereco_site', 300), ''),
      nullif(regexp_replace(coalesce(r->>'unidades_sp',''), '\D', '', 'g'), '')::int, public.radar_sim(r->>'interestadual'), public.radar_sim(r->>'exporta'),
      public.radar_sim(r->>'mais_de_uma_unidade'), public.radar_sim(r->>'vende_b2b'), public.radar_sim(r->>'frota_propria'), public.radar_sim(r->>'vagas_logistica'),
      nullif(r->>'veiculo_provavel',''), v_motivo, nullif(r->>'site_encontrado',''), nullif(r->>'site_confianca',''), nullif(r->>'email_verificado',''))
    on conflict (cnpj) do update set prioridade = excluded.prioridade, cnpj_formatado = excluded.cnpj_formatado, razao_social = excluded.razao_social, nome_fantasia = excluded.nome_fantasia,
      segmento_rbr = excluded.segmento_rbr, cnae_principal = excluded.cnae_principal, cnae_descricao = excluded.cnae_descricao, porte = excluded.porte, capital_social = excluded.capital_social,
      matriz_filial = excluded.matriz_filial, gigante = excluded.gigante, data_inicio = excluded.data_inicio, logradouro = excluded.logradouro, numero = excluded.numero,
      complemento = excluded.complemento, bairro = excluded.bairro, municipio = excluded.municipio, uf = excluded.uf, cep = excluded.cep, distancia_km = excluded.distancia_km,
      telefone1 = excluded.telefone1, telefone2 = excluded.telefone2, email = excluded.email, dominio_email = excluded.dominio_email, dominio_valido = excluded.dominio_valido,
      tem_site = excluded.tem_site, motivo = excluded.motivo, origem = excluded.origem, restricao = excluded.restricao, importado_em = now(),
      email_receita = excluded.email_receita, cnpjs_no_dominio = excluded.cnpjs_no_dominio, email_contador = excluded.email_contador, spf = excluded.spf,
      site_no_ar = excluded.site_no_ar, site_cita_empresa = excluded.site_cita_empresa, site_atualizado = excluded.site_atualizado, site_titulo = excluded.site_titulo,
      melhor_email = excluded.melhor_email, melhor_email_mx = excluded.melhor_email_mx, emails_site = excluded.emails_site, telefones_site = excluded.telefones_site,
      whatsapp = excluded.whatsapp, instagram = excluded.instagram, facebook = excluded.facebook, linkedin = excluded.linkedin, cep_site = excluded.cep_site,
      endereco_site = excluded.endereco_site, unidades_sp = excluded.unidades_sp, interestadual = excluded.interestadual, exporta = excluded.exporta,
      mais_de_uma_unidade = excluded.mais_de_uma_unidade, vende_b2b = excluded.vende_b2b, frota_propria = excluded.frota_propria, vagas_logistica = excluded.vagas_logistica,
      veiculo_provavel = excluded.veiculo_provavel, sem_email_motivo = excluded.sem_email_motivo, site_encontrado = excluded.site_encontrado, site_confianca = excluded.site_confianca, email_verificado = excluded.email_verificado
    returning (xmax = 0) into v_novo;
    v_cnpjs := v_cnpjs || v_cnpj;
    if v_novo then v_n := v_n + 1; else v_u := v_u + 1; end if;
  end loop;
  perform public.radar_recalcular_nota(v_cnpjs);
  update public.prospeccao_base b set ja_na_lista = true
   where not b.ja_na_lista and b.cnpj = any(v_cnpjs) and exists (select 1 from public.prospeccao_empresas e where e.cnpj = b.cnpj);
  return jsonb_build_object('novos', v_n, 'atualizados', v_u, 'ignorados', v_i);
end $function$;

drop function if exists public.central_importar_auto();
drop function if exists public.radar_recalcular_nota_pendentes(int);
drop function if exists public.radar_gravar_linhas_base(jsonb, text);
drop index if exists public.prospeccao_base_nota_pendente_idx;
alter table public.prospeccao_base drop column if exists nota_pendente;
