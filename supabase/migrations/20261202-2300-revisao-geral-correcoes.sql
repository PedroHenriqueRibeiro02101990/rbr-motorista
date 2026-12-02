-- Revisão geral de 02/12/2026. NÃO APLICADA: aplicar só com o OK do Pedro (de preferência depois da OP-9187).
-- Rollback: supabase/rollback/rollback-20261202-2300-revisao-geral-correcoes.sql
--
-- 1) confirmar_ciot_vpo_manual: a versão que está em produção NÃO marca os documentos CIOT e Vale-pedágio como emitidos
--    (a migration 20261119-1000, decisão do Pedro de 19/11, nunca foi aplicada). Resultado: depois de lançar o CIOT/IDVPO
--    à mão, a operação continua presa em "Documentos ainda não conferidos: CIOT, Vale-pedágio" na hora de liberar, e alguém
--    precisa "Aceitar manualmente" cada um. Aqui: com número informado, o documento vira 'emitido', com número, data e
--    ambiente produção (qualquer status que não seja emitido/cancelado, não só 'pendente').
-- 2) cotacao_destinos: a policy era "true" para todo mundo, inclusive sem login (anon). Agora só quem enxerga a cotação.
-- 3) radar_recalcular_nota e trg_fn_interacao_primeiro_contato: tira a execução sem login (anon).

create or replace function public.confirmar_ciot_vpo_manual(p_operacao uuid, p_dados jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_papel papel_pessoa := (select current_papel());
  v_ator uuid := (select current_pessoa_id());
  v_id uuid;
  v_ciot text := nullif(p_dados->>'ciot', '');
  v_idvpo text := nullif(p_dados->>'vpo_idvpo', '');
begin
  if v_papel is null or v_papel not in ('gestor_rbr'::papel_pessoa, 'operacao'::papel_pessoa, 'fiscal'::papel_pessoa) then
    raise exception 'Sem permissao.' using errcode = '42501';
  end if;
  if p_dados ? 'vpo_valor' and nullif(p_dados->>'vpo_valor', '') is not null and (p_dados->>'vpo_valor')::numeric <= 0 then
    raise exception 'Valor do vale-pedagio deve ser maior que zero.' using errcode = '22023';
  end if;
  if v_ciot is not null and v_ciot !~ '^[0-9]{12}$' then
    raise exception 'CIOT deve ter 12 digitos (o verificador vai separado).' using errcode = '22023';
  end if;
  insert into operacao_ciot_vpo (operacao_id, origem) values (p_operacao, 'manual') on conflict do nothing;
  update operacao_ciot_vpo set
    vpo_idvpo = coalesce(v_idvpo, vpo_idvpo),
    vpo_valor = coalesce(nullif(p_dados->>'vpo_valor', '')::numeric, vpo_valor),
    vpo_cnpj_fornecedora = coalesce(nullif(p_dados->>'vpo_cnpj_fornecedora', ''), vpo_cnpj_fornecedora),
    vpo_categoria_combinacao = coalesce(nullif(p_dados->>'vpo_categoria_combinacao', ''), vpo_categoria_combinacao),
    ciot = coalesce(v_ciot, ciot),
    ciot_verificador = coalesce(nullif(p_dados->>'ciot_verificador', ''), ciot_verificador),
    ciot_origem = coalesce(nullif(p_dados->>'ciot_origem', ''), ciot_origem, 'rbr_repom'),
    ciot_status = case when v_ciot is not null then 'emitido' else ciot_status end,
    ciot_ambiente = case when v_ciot is not null then 'producao' else ciot_ambiente end,
    ciot_emitido_em = case when v_ciot is not null then coalesce(nullif(p_dados->>'ciot_emitido_em', '')::timestamptz, ciot_emitido_em, now()) else ciot_emitido_em end,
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
  -- Com número, o documento está cumprido: é o que a trava de "Liberar para coleta" olha.
  if v_ciot is not null then
    update documentacao_operacao set status = 'emitido', numero_documento = coalesce(numero_documento, v_ciot),
           emitido_em = coalesce(emitido_em, now()), ambiente = 'producao', origem_acao = 'manual', atualizado_em = now()
     where operacao_id = p_operacao and tipo = 'ciot' and status not in ('emitido', 'cancelado');
  end if;
  if v_idvpo is not null then
    update documentacao_operacao set status = 'emitido', numero_documento = coalesce(numero_documento, v_idvpo),
           emitido_em = coalesce(emitido_em, now()), ambiente = 'producao', origem_acao = 'manual', atualizado_em = now()
     where operacao_id = p_operacao and tipo = 'vpo' and status not in ('emitido', 'cancelado');
  end if;
  insert into eventos_fiscais_operacao (operacao_id, tipo_documento, evento, origem, ator_id, sucesso, mensagem, origem_acao)
    values (p_operacao, 'ciot', 'confirmacao', 'manual', v_ator, true, 'CIOT e vale-pedagio confirmados manualmente', 'manual');
  return jsonb_build_object('id', v_id);
end;
$$;
revoke all on function public.confirmar_ciot_vpo_manual(uuid, jsonb) from public, anon;
grant execute on function public.confirmar_ciot_vpo_manual(uuid, jsonb) to authenticated, service_role;

-- 2) cotacao_destinos: herda a visibilidade da cotação (a subconsulta respeita o RLS de cotacoes).
drop policy if exists cotacao_destinos_all on public.cotacao_destinos;
create policy cotacao_destinos_all on public.cotacao_destinos for all to authenticated
  using (exists (select 1 from public.cotacoes c where c.id = cotacao_destinos.cotacao_id))
  with check (exists (select 1 from public.cotacoes c where c.id = cotacao_destinos.cotacao_id));
revoke all on public.cotacao_destinos from anon;

-- 3) funções sem login
revoke execute on function public.radar_recalcular_nota(text[]) from public, anon;
revoke execute on function public.trg_fn_interacao_primeiro_contato() from public, anon;
