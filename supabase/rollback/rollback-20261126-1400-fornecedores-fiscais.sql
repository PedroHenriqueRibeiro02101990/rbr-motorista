-- Desfaz 20261126-1400 (so objetos novos; nao toca nos dados do efrete/NSPEDAGIO nem em operacao_ciot_vpo ja gravada).
drop function if exists public.registrar_emissao_manual_repom(uuid, text, text, text, numeric, text, text, date);
drop function if exists public.definir_fornecedor_padrao(text, text);
drop function if exists public.fornecedor_efetivo(uuid, text);
drop function if exists public.escolher_fornecedor_fiscal(uuid, text, text);
drop function if exists public.fornecedor_fiscal_gate();
drop table if exists public.repom_registros_manuais;
drop table if exists public.operacao_fornecedores;
drop table if exists public.fornecedores_fiscais;
delete from public.parametros_sistema where chave in ('fornecedor_padrao_vpo', 'fornecedor_padrao_ciot_frete');
