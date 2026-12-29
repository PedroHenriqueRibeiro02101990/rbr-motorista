-- Volta o link do motorista ao que era antes da 20261222-1800. As linhas só dispensadas saem: para a tela antiga, linha = link enviado.
begin;
drop function if exists public.dispensar_link_motorista(uuid);
drop policy if exists links_motorista_equipe_le on public.links_motorista;
drop policy if exists links_motorista_eventos_equipe_le on public.links_motorista_eventos;
create or replace function public.obter_link_motorista(p_operacao_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_codigo text;
begin
  if public.current_papel() is distinct from 'gestor_rbr' then
    raise exception 'Só a RBR pode gerar o link do motorista.';
  end if;
  if not exists (select 1 from operacoes where id = p_operacao_id and deleted_at is null) then
    raise exception 'Operação não encontrada.';
  end if;
  insert into links_motorista (operacao_id) values (p_operacao_id)
    on conflict (operacao_id) do nothing;
  update links_motorista set revogado_em = null where operacao_id = p_operacao_id and revogado_em is not null;
  select codigo into v_codigo from links_motorista where operacao_id = p_operacao_id;
  return v_codigo;
end;
$$;
delete from public.links_motorista where dispensado_em is not null and enviado_em is null;
alter table public.links_motorista drop column if exists dispensado_em;
alter table public.links_motorista drop column if exists enviado_em;
commit;
