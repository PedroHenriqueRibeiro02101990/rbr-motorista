-- Desfaz a 20261230-1200-modo-teste-pessoa-e-vinculo-de-login. Sem a chave, as funções novas ficam em teste para as pessoas (padrão seguro).
begin;
set local lock_timeout = '8s';
drop trigger if exists trg_pessoas_vinculo_login on public.pessoas;
drop function if exists public.trg_fn_pessoas_vinculo_login();
create or replace function public.prospeccao_trab_envio_estado() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare c public.prospeccao_caixas%rowtype;
begin
  if public.prospeccao_trab_papel() is null then raise exception 'Sem permissão.'; end if;
  select * into c from public.prospeccao_caixas where id = public.prospeccao_trab_caixa_envio();
  return jsonb_build_object(
    'ligado', coalesce((select valor #>> '{}' from public.parametros_sistema where chave = 'PROSPECCAO_ENVIO_FICHA_LIBERADO'), 'nao') = 'sim',
    'teste', coalesce((select valor #>> '{}' from public.parametros_sistema where chave = 'PROSPECCAO_MODO_TESTE'), 'sim') = 'sim',
    'de', c.endereco,
    'tem_senha', c.id is not null and public.prospeccao_segredo(c.segredo_senha) is not null);
end $$;
delete from public.parametros_sistema where chave = 'PROSPECCAO_MODO_TESTE_PESSOA';
-- Remetente e assinatura das caixas ficam com o nome do dono: voltar faria a comercial@ assinar como Pedro.
create or replace function public.comercial_assinatura(p_pessoa uuid) returns text language sql stable security definer set search_path = public, pg_temp as $$
  select concat_ws(E'\n', p.nome, concat_ws(' | ', nullif(p.cargo, ''), 'RBR Cargo'),
      nullif(concat_ws(' | ', case when nullif(p.telefone, '') is not null then 'Tel. ' || p.telefone end, case when nullif(p.whatsapp, '') is not null then 'WhatsApp ' || p.whatsapp end), ''),
      nullif(p.email, ''), 'www.rbrcargo.com.br', nullif(p.frase, ''))
    from public.comercial_perfil p where p.pessoa_id = p_pessoa
$$;
create or replace function public.comercial_perfil_ler(p_pessoa uuid default null) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_papel text := public.prospeccao_trab_papel(); v_eu uuid := public.current_pessoa_id(); v_id uuid := coalesce(p_pessoa, v_eu);
begin
  if v_papel is null or (v_id <> v_eu and v_papel <> 'gestor') then raise exception 'Sem permissão.'; end if;
  return (select jsonb_build_object('pessoa_id', q.id, 'nome', coalesce(p.nome, q.nome), 'cargo', coalesce(p.cargo, ''), 'telefone', coalesce(p.telefone, ''), 'whatsapp', coalesce(p.whatsapp, q.celular, ''),
      'email', coalesce(p.email, q.email, ''), 'frase', coalesce(p.frase, ''), 'preenchido', p.pessoa_id is not null, 'assinatura', public.comercial_assinatura(q.id),
      'equipe', case when v_papel = 'gestor' then (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'nome', e.nome) order by e.nome), '[]'::jsonb) from public.pessoas e where e.papel::text in ('gestor_rbr','comercial') and e.deleted_at is null) else '[]'::jsonb end)
    from public.pessoas q left join public.comercial_perfil p on p.pessoa_id = q.id where q.id = v_id);
end $$;
commit;
