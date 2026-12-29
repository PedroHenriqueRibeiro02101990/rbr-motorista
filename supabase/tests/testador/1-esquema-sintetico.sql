do $$ begin create role anon nologin; exception when others then null; end $$; do $$ begin create role authenticated nologin; exception when others then null; end $$; do $$ begin create role service_role nologin bypassrls; exception when others then null; end $$;
create schema auth; create schema storage;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
create function auth.role() returns text language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claim.role', true),''),'') $$;
create table storage.objects (id uuid default gen_random_uuid() primary key, bucket_id text, name text, owner uuid, metadata jsonb);
create type papel_pessoa as enum ('titular_motorista','condutor','agenciador','gestor_rbr','comercial','auditor');
create type tipo_pessoa_doc as enum ('PF','PJ'); create type status_ciclo_vida as enum ('ativo','excluido');
create table pessoas (id uuid primary key default gen_random_uuid(), auth_user_id uuid, papel papel_pessoa not null, tipo_pessoa_doc tipo_pessoa_doc not null default 'PF', cpf text, cnpj text, status status_ciclo_vida not null default 'ativo', nome text, eh_teste boolean not null default false);
create table clientes (id uuid primary key default gen_random_uuid(), razao_social text, cnpj text);
create table veiculos (id uuid primary key default gen_random_uuid(), placa text, eh_teste boolean not null default false);
create sequence cotacoes_numero_servico_seq;
create table cotacoes (id uuid primary key default gen_random_uuid(), cliente_id uuid references clientes(id), eh_teste boolean not null default false, numero_servico int default nextval('cotacoes_numero_servico_seq'), valor numeric);
create table operacoes (id uuid primary key default gen_random_uuid(), cotacao_id uuid references cotacoes(id), cliente_id uuid references clientes(id), eh_teste boolean not null default false);
create table operacao_nfes (id uuid primary key default gen_random_uuid(), operacao_id uuid not null references operacoes(id) on delete cascade);
create table lancamentos_financeiros (id uuid primary key default gen_random_uuid(), operacao_id uuid references operacoes(id), cotacao_id uuid references cotacoes(id), cliente_id uuid references clientes(id), valor numeric);
create table baixas_financeiras (id uuid primary key default gen_random_uuid(), lancamento_id uuid not null references lancamentos_financeiros(id));
create table lancamento_documentos (id uuid primary key default gen_random_uuid(), lancamento_id uuid not null references lancamentos_financeiros(id));
create table trilha_auditoria (id uuid primary key default gen_random_uuid(), operacao_id uuid references operacoes(id));
create table cotacao_destinos (id uuid primary key default gen_random_uuid(), cotacao_id uuid not null references cotacoes(id));
create table propostas_publicas (id uuid primary key default gen_random_uuid(), cotacao_id uuid not null references cotacoes(id));
create table links_motorista (id uuid primary key default gen_random_uuid(), operacao_id uuid not null references operacoes(id));
create table links_motorista_eventos (id uuid primary key default gen_random_uuid(), link_id uuid not null references links_motorista(id), operacao_id uuid references operacoes(id));
create table auditoria_financeira (id uuid primary key default gen_random_uuid(), registro_id uuid, tabela_origem text);
create table auditoria_log (id uuid primary key default gen_random_uuid(), entidade_id uuid, acao text);
create table cadastro_auditoria (id uuid primary key default gen_random_uuid(), entidade_id uuid);
create table notificacoes (id uuid primary key default gen_random_uuid(), referencia_id uuid);
create table aprovacoes_lancamento (id uuid primary key default gen_random_uuid(), referencia_id uuid);
create table nfse_comissao (id uuid primary key default gen_random_uuid(), referencia_id uuid);
create table documentacao_operacao_versoes (id uuid primary key default gen_random_uuid(), operacao_id uuid);
create table giro_aportes (id uuid primary key default gen_random_uuid(), operacao_id uuid);
create table pre_cotacoes(id uuid primary key default gen_random_uuid(), cliente_id uuid references clientes(id));
create table oportunidades(id uuid primary key default gen_random_uuid(), cliente_id uuid references clientes(id), cotacao_id uuid references cotacoes(id));
create function op_eh_teste(p_op uuid, p_cot uuid) returns boolean language sql stable as $$ select coalesce((select o.eh_teste from operacoes o where o.id = p_op),(select c.eh_teste from cotacoes c where c.id = p_cot),false) $$;
create function eh_somente_leitura() returns boolean language sql stable as $$ select auth.uid() is not null and exists (select 1 from public.pessoas where auth_user_id = auth.uid() and papel = 'auditor') $$;
create function current_papel() returns papel_pessoa language sql stable as $$ select papel from pessoas where auth_user_id=auth.uid() $$;
create function trg_fn_bloqueia_somente_leitura() returns trigger language plpgsql as $$ begin return null; end $$;
create function aplicar_trava_somente_leitura() returns integer language plpgsql as $f$
declare t record; n integer := 0; begin
 for t in select c.relname from pg_class c join pg_namespace s on s.oid=c.relnamespace where s.nspname='public' and c.relkind='r' and not exists (select 1 from pg_trigger g where g.tgrelid=c.oid and g.tgname='a00_somente_leitura') loop
  execute format('create trigger a00_somente_leitura before insert or update or delete or truncate on public.%I for each statement execute function public.trg_fn_bloqueia_somente_leitura()', t.relname); n:=n+1; end loop; return n; end $f$;
-- gatilhos parecidos com os reais
create function trg_fn_lancamento_protege_delete() returns trigger language plpgsql as $$ begin if exists (select 1 from baixas_financeiras where lancamento_id = old.id) then raise exception 'Lançamento com pagamento registrado não pode ser apagado'; end if; return old; end $$;
create trigger trg_lancamento_protege_delete before delete on lancamentos_financeiros for each row execute function trg_fn_lancamento_protege_delete();
create function trg_fn_auditoria_financeira_generica() returns trigger language plpgsql security definer as $$ begin insert into auditoria_financeira(tabela_origem, registro_id) values (tg_table_name, coalesce(new.id, old.id)); return null; end $$;
create trigger trg_auditoria_financeira after insert or update or delete on lancamentos_financeiros for each row execute function trg_fn_auditoria_financeira_generica();
create function trg_op_gera() returns trigger language plpgsql as $$ begin insert into auditoria_log(entidade_id, acao) values (new.id,'op_criada'); insert into notificacoes(referencia_id) values (new.id); insert into documentacao_operacao_versoes(operacao_id) values (new.id); return new; end $$;
create trigger trg_op_gera after insert on operacoes for each row execute function trg_op_gera();
grant usage on schema public, auth to authenticated, service_role; grant all on all tables in schema public to authenticated, service_role; grant all on all sequences in schema public to authenticated, service_role; grant usage on schema storage to authenticated; grant all on storage.objects to authenticated;
