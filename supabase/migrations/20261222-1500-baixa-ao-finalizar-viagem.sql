-- Baixa sozinha no contas a pagar quando a viagem termina (pedido do Pedro, 22/12/2026).
-- Termina de dois jeitos, e os dois valem: a operação vira "finalizada" (ou "fechada"), ou o MDF-e é encerrado com a carga já
-- entregue (o encerramento automático na entrega não muda o status da operação).
-- Dá baixa no que sai ANTES da viagem: adiantamento, frete à vista e vale-pedágio.
-- NÃO mexe no saldo do motorista (a tela "Finalizar viagem" pergunta se já foi pago) nem no contas a receber do cliente.
-- A baixa é a normal do Financeiro: aparece no extrato do lançamento e pode ser estornada. Só cria funções e gatilhos.
-- Viagem que já estava finalizada antes desta regra não é tocada, nem se mudar para "fechada" ou tiver o MDF-e encerrado depois.

create or replace function public.fin_baixar_ao_finalizar(p_op uuid)
returns integer
language plpgsql security definer
set search_path to 'public', 'pg_temp'
as $$
declare l record; v_n integer := 0;
begin
  if coalesce((select eh_teste from operacoes where id = p_op), true) then return 0; end if;
  for l in
    select id, valor - valor_pago - desconto as saldo, data_vencimento
      from lancamentos_financeiros
     where operacao_id = p_op and tipo = 'pagar' and origem = 'operacao' and status in ('previsto', 'aberto')
       and origem_chave in ('op:' || p_op || ':motorista:adiantamento', 'op:' || p_op || ':motorista:avista', 'op:' || p_op || ':pedagio')
       for update
  loop
    -- Baixa estornada à mão manda: não repete.
    continue when l.saldo <= 0 or exists (select 1 from baixas_financeiras b where b.lancamento_id = l.id and b.estornada);
    begin
      insert into baixas_financeiras (lancamento_id, data, valor, observacao)
      values (l.id, least(l.data_vencimento, current_date), l.saldo, 'Baixa automática: viagem finalizada');
      v_n := v_n + 1;
    exception when others then
      -- Uma conta travada (ex.: pagamento retido) fica em aberto; a viagem finaliza do mesmo jeito.
      raise warning 'baixa automática do lançamento %: %', l.id, sqlerrm;
    end;
  end loop;
  return v_n;
end $$;
revoke all on function public.fin_baixar_ao_finalizar(uuid) from public, anon, authenticated;

create or replace function public.trg_fn_baixa_ao_finalizar()
returns trigger
language plpgsql security definer
set search_path to 'public', 'pg_temp'
as $$
declare v_op uuid := case when tg_table_name = 'operacoes' then (to_jsonb(new)->>'id')::uuid else (to_jsonb(new)->>'operacao_id')::uuid end;
begin
  if exists (
    select 1 from operacoes o
     where o.id = v_op
       -- MDF-e encerrado depois de a viagem já estar finalizada não faz nada: ou a baixa já saiu na finalização,
       -- ou é viagem de antes desta regra, que fica como está.
       and ((tg_table_name = 'operacoes' and o.status in ('finalizada', 'fechada'))
            or (o.status not in ('finalizada', 'fechada') and (o.entregue_em is not null or o.status in ('entregue', 'finalizando'))
                and exists (select 1 from documentacao_operacao d where d.operacao_id = o.id and d.tipo = 'mdfe' and d.encerrado_em is not null)))
  ) then
    perform fin_baixar_ao_finalizar(v_op);
  end if;
  return null;
end $$;
revoke all on function public.trg_fn_baixa_ao_finalizar() from public, anon, authenticated;

-- O nome com "zz" faz rodar depois de trg_fin_sync_operacao, que atualiza os lançamentos da operação.
drop trigger if exists trg_zz_baixa_ao_finalizar on public.operacoes;
create trigger trg_zz_baixa_ao_finalizar after update of status, entregue_em on public.operacoes
  for each row when (old.status::text not in ('finalizada', 'fechada') and (old.status is distinct from new.status or (old.entregue_em is null and new.entregue_em is not null)))
  execute function public.trg_fn_baixa_ao_finalizar();

drop trigger if exists trg_zz_baixa_ao_encerrar_mdfe on public.documentacao_operacao;
create trigger trg_zz_baixa_ao_encerrar_mdfe after update of encerrado_em on public.documentacao_operacao
  for each row when (new.tipo = 'mdfe' and new.encerrado_em is not null and old.encerrado_em is null)
  execute function public.trg_fn_baixa_ao_finalizar();
