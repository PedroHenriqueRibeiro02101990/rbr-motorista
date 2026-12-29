-- Desliga a baixa automática. As baixas já feitas ficam (para desfazer uma, use "Estornar" no Financeiro).
drop trigger if exists trg_zz_baixa_ao_finalizar on public.operacoes;
drop trigger if exists trg_zz_baixa_ao_encerrar_mdfe on public.documentacao_operacao;
drop function if exists public.trg_fn_baixa_ao_finalizar();
drop function if exists public.fin_baixar_ao_finalizar(uuid);
