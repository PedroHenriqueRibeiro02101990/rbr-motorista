-- Volta a sincronização como era. Contas de INSS já criadas ficam (cancele à mão se quiser).
create or replace function public.fin_sincronizar_operacao_interno(p_op uuid)
returns void
language plpgsql security definer
set search_path to 'public', 'pg_temp'
as $$
begin
  if coalesce((select eh_teste from operacoes where id = p_op), false) then
    delete from lancamentos_financeiros
     where operacao_id = p_op and origem = 'operacao' and status in ('previsto','aberto') and coalesce(valor_pago, 0) = 0
       and not exists (select 1 from baixas_financeiras b where b.lancamento_id = lancamentos_financeiros.id);
    return;
  end if;
  perform fin_sincronizar_operacao_interno_base(p_op);
end $$;
drop trigger if exists trg_zz_inss_na_entrega on public.operacoes;
drop function if exists public.trg_fn_inss_na_entrega();
drop function if exists public.fin_lancar_inss_retido(uuid);
drop function if exists public.fin_dia_util_anterior(date);
update public.parametros_sistema set valor = valor - 'financeiro_desde' where chave = 'retencoes_parceiro';
