-- Corrige o registro manual da Repom: eventos_fiscais_operacao.origem so aceita 'manual' ou 'automatico' (a 1400 gravava 'manual_repom' e falharia).
-- ADITIVA: so substitui a funcao. Aplicada logo apos a 1400.

create or replace function public.registrar_emissao_manual_repom(
  p_operacao uuid, p_tipo text, p_idvpo text default null, p_codigo_viagem text default null, p_valor numeric default null,
  p_ciot text default null, p_comprovante_path text default null, p_data_pagamento date default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_pessoa uuid := public.fornecedor_fiscal_gate(); v_id uuid; v_ciot text := regexp_replace(coalesce(p_ciot, ''), '\D', '', 'g'); v_idvpo text := regexp_replace(coalesce(p_idvpo, ''), '\D', '', 'g');
begin
  if p_tipo not in ('vpo', 'ciot', 'pagamento') then raise exception 'Tipo de registro inválido.'; end if;
  if p_tipo = 'vpo' and (v_idvpo !~ '^[0-9]{20}$' or coalesce(trim(p_codigo_viagem), '') = '' or p_valor is null or p_valor < 0) then raise exception 'Informe IDVPO (20 dígitos), código da viagem e valor.'; end if;
  if p_tipo = 'ciot' and v_ciot !~ '^[0-9]{16}$' then raise exception 'O CIOT tem 16 dígitos (12 + 4 do verificador).'; end if;
  if p_tipo = 'pagamento' and (p_data_pagamento is null or p_valor is null or p_valor < 0 or coalesce(p_comprovante_path, '') = '') then raise exception 'Informe data, valor e anexe o comprovante do pagamento.'; end if;
  if p_tipo in ('vpo', 'ciot') and coalesce(p_comprovante_path, '') = '' then raise exception 'Anexe o PDF do comprovante do portal da Repom.'; end if;
  if not exists (select 1 from public.operacoes where id = p_operacao) then raise exception 'Operação não encontrada.'; end if;

  if p_tipo in ('vpo', 'ciot') then
    insert into public.operacao_ciot_vpo (operacao_id, origem) values (p_operacao, 'manual') on conflict (operacao_id) do nothing;
    if p_tipo = 'vpo' then
      update public.operacao_ciot_vpo set vpo_idvpo = v_idvpo, vpo_valor = p_valor, updated_at = now() where operacao_id = p_operacao;
    else
      update public.operacao_ciot_vpo set ciot = left(v_ciot, 12), ciot_verificador = right(v_ciot, 4), ciot_status = 'emitido', ciot_origem = 'rbr_repom', ciot_emitido_em = now(), updated_at = now() where operacao_id = p_operacao;
    end if;
  end if;
  insert into public.repom_registros_manuais (operacao_id, tipo, idvpo, codigo_viagem, valor, ciot, data_pagamento, comprovante_path, registrado_por)
  values (p_operacao, p_tipo, nullif(v_idvpo, ''), nullif(trim(coalesce(p_codigo_viagem, '')), ''), p_valor, nullif(v_ciot, ''), p_data_pagamento, p_comprovante_path, v_pessoa)
  returning id into v_id;
  insert into public.eventos_fiscais_operacao (operacao_id, tipo_documento, evento, origem, sucesso, mensagem, ator_id, requisicao)
  values (p_operacao, case p_tipo when 'ciot' then 'ciot' when 'vpo' then 'vpo' else 'pagamento' end, 'registro_manual_portal_repom', 'manual', true,
          'Registrado a partir do portal da Repom (' || p_tipo || ')', v_pessoa, jsonb_build_object('registro_id', v_id, 'tipo', p_tipo, 'valor', p_valor));
  insert into public.auditoria_log (pessoa_id_ator, papel, acao, entidade, entidade_id, dado_depois)
  values (v_pessoa, public.current_papel()::text, 'repom_registro_manual_' || p_tipo, 'operacoes', p_operacao, jsonb_build_object('registro_id', v_id, 'tipo', p_tipo, 'valor', p_valor));
  return v_id;
end $$;

revoke all on function public.registrar_emissao_manual_repom(uuid, text, text, text, numeric, text, text, date) from public, anon;
grant execute on function public.registrar_emissao_manual_repom(uuid, text, text, text, numeric, text, text, date) to authenticated;
