-- Link do motorista: guarda quando foi enviado, deixa dispensar o link numa viagem e libera ver/mandar para Operação e Fiscal.
-- Pedido do Pedro em 22/12/2026: o sistema pedia o link para sempre quando ele não tinha saído pelo botão.
-- Operação e Fiscal só LEEM as tabelas; gerar e dispensar passa sempre pelas funções abaixo.
begin;

alter table public.links_motorista add column if not exists enviado_em timestamptz;
alter table public.links_motorista add column if not exists dispensado_em timestamptz;
update public.links_motorista set enviado_em = criado_em where enviado_em is null and dispensado_em is null;

drop policy if exists links_motorista_equipe_le on public.links_motorista;
create policy links_motorista_equipe_le on public.links_motorista for select to authenticated
  using (public.tem_funcao('operacao') or public.tem_funcao('fiscal'));
drop policy if exists links_motorista_eventos_equipe_le on public.links_motorista_eventos;
create policy links_motorista_eventos_equipe_le on public.links_motorista_eventos for select to authenticated
  using (public.tem_funcao('operacao') or public.tem_funcao('fiscal'));

create or replace function public.obter_link_motorista(p_operacao_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_codigo text;
begin
  if not coalesce(public.current_papel() = 'gestor_rbr' or public.tem_funcao('operacao') or public.tem_funcao('fiscal'), false) then
    raise exception 'Só a RBR pode gerar o link do motorista.';
  end if;
  if not exists (select 1 from operacoes where id = p_operacao_id and deleted_at is null) then
    raise exception 'Operação não encontrada.';
  end if;
  insert into links_motorista (operacao_id) values (p_operacao_id)
    on conflict (operacao_id) do nothing;
  -- Um link por viagem: a data é a do primeiro envio. Mandar depois de dispensar volta a valer.
  update links_motorista
     set revogado_em = null, dispensado_em = null, enviado_em = coalesce(enviado_em, now())
   where operacao_id = p_operacao_id
     and (revogado_em is not null or dispensado_em is not null or enviado_em is null);
  select codigo into v_codigo from links_motorista where operacao_id = p_operacao_id;
  return v_codigo;
end;
$$;
revoke execute on function public.obter_link_motorista(uuid) from public, anon;
grant execute on function public.obter_link_motorista(uuid) to authenticated;

create or replace function public.dispensar_link_motorista(p_operacao_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not coalesce(public.current_papel() = 'gestor_rbr' or public.tem_funcao('operacao') or public.tem_funcao('fiscal'), false) then
    raise exception 'Só a RBR pode dispensar o link do motorista.';
  end if;
  if not exists (select 1 from operacoes where id = p_operacao_id and deleted_at is null) then
    raise exception 'Operação não encontrada.';
  end if;
  -- Link que já foi enviado continua valendo: aqui só se tira o pedido de quem ainda não mandou.
  insert into links_motorista (operacao_id, dispensado_em) values (p_operacao_id, now())
    on conflict (operacao_id) do update set dispensado_em = now() where links_motorista.enviado_em is null;
end;
$$;
revoke execute on function public.dispensar_link_motorista(uuid) from public, anon;
grant execute on function public.dispensar_link_motorista(uuid) to authenticated;

commit;
