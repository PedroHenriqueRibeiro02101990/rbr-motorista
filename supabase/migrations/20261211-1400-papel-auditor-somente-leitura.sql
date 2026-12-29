-- Papel 'auditor': login de teste (Muse) que VÊ o Gestor igual ao gestor_rbr mas NÃO grava, emite nem envia nada.
-- Como funciona:
--  1) current_papel() devolve 'gestor_rbr' para o auditor: todas as políticas de LEITURA (RLS) valem igual ao gestor.
--  2) Gatilho de instrução (BEFORE INSERT/UPDATE/DELETE/TRUNCATE) em TODAS as tabelas do schema public recusa
--     qualquer gravação feita com o login de um auditor, inclusive dentro de funções SECURITY DEFINER (auth.uid()
--     continua sendo o do auditor). Service role, cron e robôs não têm auth.uid() e não são afetados.
--  3) storage.objects: política restritiva impede upload/troca/exclusão de arquivos pelo auditor.
--  4) Edge Functions de emissão (CT-e, MDF-e, NFS-e, CIOT, VPO, averbação, cancelamento, protesto, IA do financeiro)
--     leem pessoas.papel direto e exigem 'gestor_rbr': o auditor recebe 403. Radar/Central (e-mails) exigem o
--     usuário do Pedro (prospeccao_eh_pedro olha pessoas.papel real).
-- ATENÇÃO: tabela nova criada depois desta migration NÃO ganha o gatilho sozinha: rode de novo o bloco "aplicar"
-- (select public.aplicar_trava_somente_leitura();).
-- Rollback no fim do arquivo.

-- (rodar antes, em transação separada)
-- alter type public.papel_pessoa add value if not exists 'auditor';

create or replace function public.current_papel()
 returns papel_pessoa
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select case when papel = 'auditor' then 'gestor_rbr'::papel_pessoa else papel end
    from pessoas where auth_user_id = auth.uid();
$function$;

create or replace function public.eh_somente_leitura()
 returns boolean
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select auth.uid() is not null
     and exists (select 1 from public.pessoas where auth_user_id = auth.uid() and papel = 'auditor');
$function$;
grant execute on function public.eh_somente_leitura() to authenticated;

create or replace function public.trg_fn_bloqueia_somente_leitura()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if public.eh_somente_leitura() then
    raise exception 'MODO_SOMENTE_LEITURA: este login é só de teste; nada é salvo (% em %).', tg_op, tg_table_name
      using errcode = '42501';
  end if;
  return null;
end;
$function$;

create or replace function public.aplicar_trava_somente_leitura()
 returns integer
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare t record; n integer := 0;
begin
  for t in select c.relname from pg_class c join pg_namespace s on s.oid = c.relnamespace
            where s.nspname = 'public' and c.relkind in ('r','p')
              and not exists (select 1 from pg_trigger g where g.tgrelid = c.oid and g.tgname = 'a00_somente_leitura')
  loop
    execute format('create trigger a00_somente_leitura before insert or update or delete or truncate on public.%I for each statement execute function public.trg_fn_bloqueia_somente_leitura()', t.relname);
    n := n + 1;
  end loop;
  return n;
end;
$function$;
revoke all on function public.aplicar_trava_somente_leitura() from public, anon, authenticated;

select public.aplicar_trava_somente_leitura();

drop policy if exists somente_leitura_sem_upload on storage.objects;
create policy somente_leitura_sem_upload on storage.objects as restrictive for insert to authenticated with check (not public.eh_somente_leitura());
drop policy if exists somente_leitura_sem_alterar on storage.objects;
create policy somente_leitura_sem_alterar on storage.objects as restrictive for update to authenticated using (not public.eh_somente_leitura());
drop policy if exists somente_leitura_sem_apagar on storage.objects;
create policy somente_leitura_sem_apagar on storage.objects as restrictive for delete to authenticated using (not public.eh_somente_leitura());

-- ROLLBACK
-- do $$ declare t record; begin for t in select c.relname from pg_trigger g join pg_class c on c.oid=g.tgrelid where g.tgname='a00_somente_leitura' loop execute format('drop trigger a00_somente_leitura on public.%I', t.relname); end loop; end $$;
-- drop policy if exists somente_leitura_sem_upload on storage.objects; drop policy if exists somente_leitura_sem_alterar on storage.objects; drop policy if exists somente_leitura_sem_apagar on storage.objects;
-- create or replace function public.current_papel() returns papel_pessoa language sql stable security definer set search_path to 'public' as $f$ select papel from pessoas where auth_user_id = auth.uid(); $f$;
-- drop function public.trg_fn_bloqueia_somente_leitura(); drop function public.aplicar_trava_somente_leitura(); drop function public.eh_somente_leitura();
-- update public.pessoas set acesso_bloqueado = true where papel = 'auditor';  -- e/ou apagar o usuário do Muse em auth.users
