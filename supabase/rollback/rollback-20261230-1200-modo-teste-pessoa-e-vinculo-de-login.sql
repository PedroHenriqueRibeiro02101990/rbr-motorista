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
commit;
