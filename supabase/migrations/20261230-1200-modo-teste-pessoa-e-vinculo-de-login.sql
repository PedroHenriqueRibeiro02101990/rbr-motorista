-- 1) Modo teste separado: PROSPECCAO_MODO_TESTE fica só do robô; PROSPECCAO_MODO_TESTE_PESSOA vale para o que uma pessoa envia (ficha, Conversas, resposta escrita na tela).
--    A chave nova nasce em "sim" (teste). Nenhuma chave existente é alterada, e quem muda chave PROSPECCAO_* continua sendo só o Pedro (trg_prospeccao_flag_guarda).
-- 2) Vínculo de login: hoje qualquer gestor consegue gravar pessoas.auth_user_id direto na tabela e, trocando o vínculo, passar por outra pessoa.
--    Também conseguia rebaixar o papel de um gestor e então pedir um link de acesso no nome dele (acesso-app só gera link para motorista, condutor e agenciador).
--    A trava vale para gravação direta na tabela; as funções do sistema (convite, app do motorista, exclusão LGPD) seguem iguais.
-- 3) Cada caixa assina com o nome do dono (vem do cadastro; nenhum nome escrito aqui). A do Pedro, que é a do robô, não muda.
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

-- Remetente e assinatura: comercial@ usa o nome do cadastro; operacional@ usa só o último nome, que é como a pessoa é chamada.
do $$
declare r record; v_nome text; v_n int := 0;
begin
  for r in select c.id, split_part(c.endereco, '@', 1) as caixa, btrim(regexp_replace(p.nome, '\s+', ' ', 'g')) as nome
             from public.prospeccao_caixas c join public.comercial_caixa_pessoas cp on cp.caixa_id = c.id join public.pessoas p on p.id = cp.pessoa_id
            where split_part(c.endereco, '@', 1) in ('comercial', 'operacional')
              and p.id::text is distinct from (select valor #>> '{}' from public.parametros_sistema where chave = 'PROSPECCAO_ADMIN_PESSOA_ID') loop
    if r.nome !~ '^[^ |]+ [^ |]+$' then raise exception 'O nome no cadastro da caixa % não tem duas palavras. Confira antes de aplicar.', r.caixa; end if;
    v_nome := case when r.caixa = 'operacional' then split_part(r.nome, ' ', 2) else r.nome end;
    update public.prospeccao_caixas set nome_exibicao = v_nome || ' | RBR Cargo', assinatura = v_nome || ' | RBR Cargo' where id = r.id;
    v_n := v_n + 1;
  end loop;
  if v_n <> 2 then raise exception 'Esperava um dono para comercial@ e um para operacional@, achei %.', v_n; end if;
end $$;
alter table public.prospeccao_caixas alter column assinatura set default 'RBR Cargo';   -- caixa nova não nasce assinando pelo Pedro

-- Sem perfil preenchido, a tela mostra a mesma assinatura que o envio usa: a da caixa da pessoa.
create or replace function public.comercial_assinatura(p_pessoa uuid) returns text language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(
    (select concat_ws(E'\n', p.nome, concat_ws(' | ', nullif(p.cargo, ''), 'RBR Cargo'),
        nullif(concat_ws(' | ', case when nullif(p.telefone, '') is not null then 'Tel. ' || p.telefone end, case when nullif(p.whatsapp, '') is not null then 'WhatsApp ' || p.whatsapp end), ''),
        nullif(p.email, ''), 'www.rbrcargo.com.br', nullif(p.frase, ''))
      from public.comercial_perfil p where p.pessoa_id = p_pessoa),
    (select concat_ws(E'\n', c.assinatura, c.endereco, 'www.rbrcargo.com.br')
      from public.comercial_caixa_pessoas cp join public.prospeccao_caixas c on c.id = cp.caixa_id where cp.pessoa_id = p_pessoa order by c.endereco limit 1))
$$;
-- Meu perfil: o e-mail sugerido passa a ser o da caixa da pessoa, não o e-mail particular do login.
create or replace function public.comercial_perfil_ler(p_pessoa uuid default null) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_papel text := public.prospeccao_trab_papel(); v_eu uuid := public.current_pessoa_id(); v_id uuid := coalesce(p_pessoa, v_eu);
begin
  if v_papel is null or (v_id <> v_eu and v_papel <> 'gestor') then raise exception 'Sem permissão.'; end if;
  return (select jsonb_build_object('pessoa_id', q.id, 'nome', coalesce(p.nome, q.nome), 'cargo', coalesce(p.cargo, ''), 'telefone', coalesce(p.telefone, ''), 'whatsapp', coalesce(p.whatsapp, q.celular, ''),
      'email', coalesce(p.email, (select c.endereco from public.comercial_caixa_pessoas cp join public.prospeccao_caixas c on c.id = cp.caixa_id where cp.pessoa_id = q.id order by c.endereco limit 1), q.email, ''), 'frase', coalesce(p.frase, ''), 'preenchido', p.pessoa_id is not null, 'assinatura', public.comercial_assinatura(q.id),
      'equipe', case when v_papel = 'gestor' then (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'nome', e.nome) order by e.nome), '[]'::jsonb) from public.pessoas e where e.papel::text in ('gestor_rbr','comercial') and e.deleted_at is null) else '[]'::jsonb end)
    from public.pessoas q left join public.comercial_perfil p on p.pessoa_id = q.id where q.id = v_id);
end $$;
commit;
