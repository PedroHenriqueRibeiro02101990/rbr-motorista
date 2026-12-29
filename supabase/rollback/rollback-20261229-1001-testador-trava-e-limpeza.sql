-- Desfaz o login testador. Antes: rode testador_limpeza_apagar(true) e apague os arquivos de testador_limpeza_arquivos(), senão as marcas se perdem.
begin;
do $$
declare t text;
begin
  foreach t in array public.tabelas_testador() loop
    if to_regclass('public.' || quote_ident(t)) is not null then
      execute format('drop trigger if exists a01_testador_so_teste on public.%I', t);
      execute format('alter table public.%I drop column if exists criado_pelo_testador', t);
    end if;
  end loop;
end $$;
drop policy if exists testador_sem_alterar on storage.objects;
drop policy if exists testador_sem_apagar on storage.objects;
create or replace function public.trg_fn_bloqueia_somente_leitura() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if public.eh_somente_leitura() then
    raise exception 'MODO_SOMENTE_LEITURA: este login é só de teste; nada é salvo (% em %).', tg_op, tg_table_name using errcode = '42501';
  end if;
  return null;
end;
$$;
create or replace function public.current_papel() returns papel_pessoa language sql stable security definer set search_path to 'public' as $$
  select case when papel = 'auditor' then 'gestor_rbr'::papel_pessoa else papel end from pessoas where auth_user_id = auth.uid();
$$;
update public.pessoas set status = 'excluido' where papel::text = 'testador';
alter table public.pessoas drop constraint if exists pf_tem_cpf;
alter table public.pessoas add constraint pf_tem_cpf check (tipo_pessoa_doc <> 'PF'::tipo_pessoa_doc or cpf is not null or status = 'excluido'::status_ciclo_vida or (papel)::text in ('agente_central', 'auditor'));
alter table public.pessoas drop constraint if exists pj_tem_cnpj;
alter table public.pessoas add constraint pj_tem_cnpj check (tipo_pessoa_doc <> 'PJ'::tipo_pessoa_doc or cnpj is not null or status = 'excluido'::status_ciclo_vida or (papel)::text in ('agente_central', 'auditor'));
drop function if exists public.testador_limpeza_arquivos_chamar();
drop function if exists public.testador_limpeza_apagar(boolean, boolean);
drop function if exists public.testador_limpeza_arquivos();
drop function if exists public._testador_apagar_rec(regclass, text, text[], int);
drop function if exists public.trg_fn_testador_so_teste();
drop function if exists public.linha_eh_teste(jsonb, text);
drop function if exists public.tabelas_testador_livres();
drop function if exists public.tabelas_testador_filhas();
drop function if exists public.tabelas_testador();
drop function if exists public.eh_testador();
alter table public.clientes drop column if exists eh_teste;
commit;
-- O valor 'testador' do enum fica (Postgres não remove). O usuário do Muse em auth.users: apague à mão, se quiser.
