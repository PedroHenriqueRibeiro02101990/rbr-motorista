-- Volta ao estado de produção de 02/12/2026 antes da 20261202-2300.
create or replace function public.confirmar_ciot_vpo_manual(p_operacao uuid, p_dados jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_papel papel_pessoa := (select current_papel()); v_ator uuid := (select current_pessoa_id()); v_id uuid;
begin
  if v_papel is null or v_papel not in ('gestor_rbr'::papel_pessoa, 'operacao'::papel_pessoa, 'fiscal'::papel_pessoa) then
    raise exception 'Sem permissao.' using errcode = '42501';
  end if;
  if p_dados ? 'vpo_valor' and nullif(p_dados->>'vpo_valor', '') is not null and (p_dados->>'vpo_valor')::numeric <= 0 then
    raise exception 'Valor do vale-pedagio deve ser maior que zero.' using errcode = '22023';
  end if;
  if p_dados ? 'ciot' and nullif(p_dados->>'ciot', '') is not null and (p_dados->>'ciot' !~ '^[0-9]{12}$') then
    raise exception 'CIOT deve ter 12 digitos (o verificador vai separado).' using errcode = '22023';
  end if;
  insert into operacao_ciot_vpo (operacao_id, origem) values (p_operacao, 'manual') on conflict do nothing;
  update operacao_ciot_vpo set
    vpo_idvpo = coalesce(nullif(p_dados->>'vpo_idvpo', ''), vpo_idvpo),
    vpo_valor = coalesce(nullif(p_dados->>'vpo_valor', '')::numeric, vpo_valor),
    vpo_cnpj_fornecedora = coalesce(nullif(p_dados->>'vpo_cnpj_fornecedora', ''), vpo_cnpj_fornecedora),
    vpo_categoria_combinacao = coalesce(nullif(p_dados->>'vpo_categoria_combinacao', ''), vpo_categoria_combinacao),
    ciot = coalesce(nullif(p_dados->>'ciot', ''), ciot),
    ciot_verificador = coalesce(nullif(p_dados->>'ciot_verificador', ''), ciot_verificador),
    ciot_origem = coalesce(nullif(p_dados->>'ciot_origem', ''), ciot_origem, 'rbr_repom'),
    ciot_status = case when nullif(p_dados->>'ciot', '') is not null then 'emitido' else ciot_status end,
    ciot_ambiente = case when nullif(p_dados->>'ciot', '') is not null then 'producao' else ciot_ambiente end,
    ciot_emitido_em = case when nullif(p_dados->>'ciot', '') is not null then coalesce(nullif(p_dados->>'ciot_emitido_em', '')::timestamptz, ciot_emitido_em, now()) else ciot_emitido_em end,
    ciot_cnpj_responsavel = coalesce(nullif(p_dados->>'ciot_cnpj_responsavel', ''), ciot_cnpj_responsavel),
    pagto_cnpj_ipef = coalesce(nullif(p_dados->>'pagto_cnpj_ipef', ''), pagto_cnpj_ipef),
    origem = 'manual', updated_at = now()
  where operacao_id = p_operacao returning id into v_id;
  if nullif(p_dados->>'valor_total_contrato', '') is not null then
    update condicoes_pagamento_operacao set
      valor_total_contrato = (p_dados->>'valor_total_contrato')::numeric,
      valor_adiantamento = coalesce(nullif(p_dados->>'valor_adiantamento', '')::numeric, valor_adiantamento),
      updated_at = now()
    where operacao_id = p_operacao;
  end if;
  insert into eventos_fiscais_operacao (operacao_id, tipo_documento, evento, origem, ator_id, sucesso, mensagem, origem_acao)
    values (p_operacao, 'ciot', 'confirmacao', 'manual', v_ator, true, 'CIOT e vale-pedagio confirmados manualmente', 'manual');
  return jsonb_build_object('id', v_id);
end; $$;
revoke all on function public.confirmar_ciot_vpo_manual(uuid, jsonb) from public, anon;
grant execute on function public.confirmar_ciot_vpo_manual(uuid, jsonb) to authenticated, service_role;

drop policy if exists cotacao_destinos_all on public.cotacao_destinos;
create policy cotacao_destinos_all on public.cotacao_destinos for all to public using (true) with check (true);
grant all on public.cotacao_destinos to anon;
grant execute on function public.radar_recalcular_nota(text[]) to anon;
grant execute on function public.trg_fn_interacao_primeiro_contato() to anon;
