-- 1) Modo teste separado: PROSPECCAO_MODO_TESTE fica só do robô; PROSPECCAO_MODO_TESTE_PESSOA vale para o que uma pessoa envia (ficha, Conversas, resposta escrita na tela).
--    A chave nova nasce em "sim" (teste). Nenhuma chave existente é alterada, e quem muda chave PROSPECCAO_* continua sendo só o Pedro (trg_prospeccao_flag_guarda).
-- 2) Vínculo de login: hoje qualquer gestor consegue gravar pessoas.auth_user_id direto na tabela e, trocando o vínculo, passar por outra pessoa.
--    Também conseguia rebaixar o papel de um gestor e então pedir um link de acesso no nome dele (acesso-app só gera link para motorista, condutor e agenciador).
--    A trava vale para gravação direta na tabela; as funções do sistema (convite, app do motorista, exclusão LGPD) seguem iguais.
begin;
set local lock_timeout = '8s';

insert into public.parametros_sistema (chave, valor, descricao)
  values ('PROSPECCAO_MODO_TESTE_PESSOA', '"sim"'::jsonb, 'E-mail enviado por pessoa (ficha e Conversas): "sim" = vai só para prospeccao_destinos_teste. Não muda o robô, que usa PROSPECCAO_MODO_TESTE.')
  on conflict (chave) do nothing;

-- A tela mostra "teste" conforme a chave das pessoas.
create or replace function public.prospeccao_trab_envio_estado() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare c public.prospeccao_caixas%rowtype;
begin
  if public.prospeccao_trab_papel() is null then raise exception 'Sem permissão.'; end if;
  select * into c from public.prospeccao_caixas where id = public.prospeccao_trab_caixa_envio();
  return jsonb_build_object(
    'ligado', coalesce((select valor #>> '{}' from public.parametros_sistema where chave = 'PROSPECCAO_ENVIO_FICHA_LIBERADO'), 'nao') = 'sim',
    'teste', coalesce((select valor #>> '{}' from public.parametros_sistema where chave = 'PROSPECCAO_MODO_TESTE_PESSOA'), 'sim') <> 'nao',
    'de', c.endereco,
    'tem_senha', c.id is not null and public.prospeccao_segredo(c.segredo_senha) is not null);
end $$;

-- SECURITY INVOKER de propósito: current_user é "authenticated" só quando a gravação vem direto da tela/API; dentro das funções do sistema é o dono da função.
create or replace function public.trg_fn_pessoas_vinculo_login() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if current_user not in ('authenticated', 'anon') or public.prospeccao_eh_pedro() then return new; end if;
  if tg_op = 'INSERT' then
    if new.auth_user_id is not null then raise exception 'O vínculo de login é feito pelo convite, não pelo cadastro.' using errcode = '42501'; end if;
    return new;
  end if;
  if new.id is distinct from old.id or new.auth_user_id is distinct from old.auth_user_id then
    raise exception 'O vínculo de login só o Pedro pode mudar.' using errcode = '42501';
  end if;
  if new.papel is distinct from old.papel and 'gestor_rbr' in (new.papel::text, old.papel::text) then
    raise exception 'Dar ou tirar o papel de gestor, só o Pedro.' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function public.trg_fn_pessoas_vinculo_login() from public, anon;
drop trigger if exists trg_pessoas_vinculo_login on public.pessoas;
create trigger trg_pessoas_vinculo_login before insert or update on public.pessoas for each row execute function public.trg_fn_pessoas_vinculo_login();
commit;
