-- PASSO 2 do FreeLLM no Muse. NAO esta em supabase/migrations de proposito:
-- o valor 'agente_muse' (migration 20261223-0100) so pode ser USADO depois de gravado, e o ensaio do Actions roda tudo numa transacao so.
-- Depois que o passo 1 estiver aplicado: copiar este arquivo para supabase/migrations/AAAAMMDD-HHMM-agente-muse-pessoa.sql (e o rollback ao lado) e seguir o fluxo Actions > banco.
-- Antes: o Pedro cria o usuario em Supabase > Authentication > Add user (e-mail abaixo, "Auto Confirm User", senha so no cofre de senhas do Muse).
do $$
declare v_uid uuid;
begin
  select id into v_uid from auth.users where lower(email) = 'muse.freellm@rbrcargo.com.br';
  if v_uid is null then raise exception 'Crie primeiro o usuario muse.freellm@rbrcargo.com.br em Authentication > Add user.'; end if;
  if exists (select 1 from public.pessoas where auth_user_id = v_uid) then return; end if;
  insert into public.pessoas (nome, email, papel, auth_user_id)
  values ('Ponte FreeLLM (Muse)', 'muse.freellm@rbrcargo.com.br', 'agente_muse'::public.papel_pessoa, v_uid);
end $$;
-- Rollback: delete from public.pessoas where papel::text = 'agente_muse' and email = 'muse.freellm@rbrcargo.com.br'; (e apagar o usuario em Authentication)
