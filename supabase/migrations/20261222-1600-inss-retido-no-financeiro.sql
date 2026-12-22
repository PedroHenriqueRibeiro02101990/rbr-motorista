-- INSS retido do motorista autônomo no contas a pagar (pedido do Pedro, 22/12/2026).
-- Hoje o sistema calcula a retenção, mas o financeiro lança o frete BRUTO para o motorista e nenhuma conta para o INSS.
-- Com isto, em cada viagem com retenção: o saldo (ou o frete à vista) sai já com o INSS descontado e nasce uma conta
-- "INSS retido", com vencimento no dia 20 do mês seguinte (antecipado para o dia útil anterior). A soma continua igual ao frete bruto.
-- Vale só para operações criadas a partir de retencoes_parceiro.financeiro_desde: nada do que já existe muda.

create or replace function public.fin_dia_util_anterior(p date)
returns date
language plpgsql stable
set search_path to 'public', 'pg_temp'
as $$
begin
  while extract(isodow from p) > 5 or exists (select 1 from feriados f where f.data = p) loop p := p - 1; end loop;
  return p;
end $$;

create or replace function public.fin_lancar_inss_retido(p_op uuid)
returns void
language plpgsql security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  o record; c record; v_desde date; v_adi numeric; v_bruto numeric;
  v_chave text := 'op:' || p_op || ':inss';
begin
  select nullif(valor->>'financeiro_desde', '')::date into v_desde from parametros_sistema where chave = 'retencoes_parceiro';
  select id, status, created_at, entregue_em, deleted_at into o from operacoes where id = p_op;
  if v_desde is null or o.id is null or o.created_at::date < v_desde then return; end if;
  select * into c from condicoes_pagamento_operacao where operacao_id = p_op;

  if o.status = 'cancelada' or o.deleted_at is not null or c.id is null or not c.retencao_aplica or coalesce(c.inss_retido, 0) <= 0 then
    update lancamentos_financeiros set status = 'cancelado', cancelado_motivo = 'Automático: sem retenção de INSS nesta operação'
     where origem_chave = v_chave and status in ('previsto', 'aberto') and valor_pago = 0;
    return;
  end if;

  v_bruto := c.valor_total_contrato;
  select coalesce(sum(valor), 0) into v_adi from lancamentos_financeiros
   where origem_chave = 'op:' || p_op || ':motorista:adiantamento' and status <> 'cancelado';
  -- Valor sempre calculado do zero (nunca "valor atual menos INSS"), para poder repetir sem descontar duas vezes.
  update lancamentos_financeiros
     set valor = round(case when origem_chave like '%:avista' then v_bruto else v_bruto - v_adi end - c.inss_retido, 2)
   where origem_chave in ('op:' || p_op || ':motorista:saldo', 'op:' || p_op || ':motorista:avista')
     and status in ('previsto', 'aberto') and valor_pago = 0 and not coalesce(ajustado_manualmente, false)
     and case when origem_chave like '%:avista' then v_bruto else v_bruto - v_adi end - c.inss_retido > 0;

  perform fin_upsert_auto(jsonb_build_object(
    'tipo', 'pagar', 'origem', 'imposto', 'origem_chave', v_chave,
    'status', case when o.entregue_em is null then 'previsto' else 'aberto' end,
    'descricao', 'INSS retido do motorista — ' || to_char(c.inss_competencia, 'MM/YYYY'),
    -- Mesma categoria do frete: o INSS é parte do frete bruto, não um custo a mais no resultado.
    'categoria_id', (select id from categorias_financeiras where codigo = 'frete_motorista'),
    'contraparte_nome', 'Receita Federal (INSS retido)',
    'operacao_id', p_op, 'valor', c.inss_retido, 'data_emissao', current_date, 'competencia', c.inss_competencia,
    'data_vencimento', fin_dia_util_anterior(c.inss_vencimento_recolhimento), 'vencimento_estimado', o.entregue_em is null));
end $$;
revoke all on function public.fin_lancar_inss_retido(uuid) from public, anon, authenticated;

create or replace function public.fin_sincronizar_operacao_interno(p_op uuid)
returns void
language plpgsql security definer
set search_path to 'public', 'pg_temp'
as $$
begin
  if coalesce((select eh_teste from operacoes where id = p_op), false) then
    -- Nada de contas a pagar/receber, comissão ou giro para teste: limpa o que a operação gerou e ainda não foi
    -- pago. Lançamento feito à mão (outra origem) fica.
    delete from lancamentos_financeiros
     where operacao_id = p_op and (origem = 'operacao' or origem_chave = 'op:' || p_op || ':inss') and status in ('previsto','aberto') and coalesce(valor_pago, 0) = 0
       and not exists (select 1 from baixas_financeiras b where b.lancamento_id = lancamentos_financeiros.id);
    return;
  end if;
  perform fin_sincronizar_operacao_interno_base(p_op);
  perform fin_lancar_inss_retido(p_op);
end $$;

-- A competência é o mês da entrega: quando a carga é entregue, a condição recalcula o mês e o vencimento do INSS.
create or replace function public.trg_fn_inss_na_entrega()
returns trigger
language plpgsql security definer
set search_path to 'public', 'pg_temp'
as $$
begin
  update condicoes_pagamento_operacao set updated_at = now()
   where operacao_id = new.id and retencao_aplica
     and new.created_at::date >= (select nullif(valor->>'financeiro_desde', '')::date from parametros_sistema where chave = 'retencoes_parceiro');
  return null;
end $$;
revoke all on function public.trg_fn_inss_na_entrega() from public, anon, authenticated;
drop trigger if exists trg_zz_inss_na_entrega on public.operacoes;
create trigger trg_zz_inss_na_entrega after update of entregue_em on public.operacoes
  for each row when (new.entregue_em is distinct from old.entregue_em) execute function public.trg_fn_inss_na_entrega();

update public.parametros_sistema
   set valor = valor || jsonb_build_object('financeiro_desde', current_date)
 where chave = 'retencoes_parceiro' and valor->>'financeiro_desde' is null;
