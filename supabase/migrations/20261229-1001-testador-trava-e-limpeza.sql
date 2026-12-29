-- Login 'testador' (Muse): grava SÓ registro de TESTE, nunca emite, envia nem paga. Passo 2 de 2 (o passo 1 criou o papel).
-- Regras, todas no banco (valem para qualquer caminho de gravação feito com o login dele):
--  1) só grava nas tabelas de tabelas_testador() (sem tabelas fiscais, de pagamento, fatura, baixa nem declaração de carga, que é imutável por lei) e só em linha de TESTE;
--  2) tudo que ele cria nasce eh_teste = true e criado_pelo_testador = true (a marca que a limpeza usa);
--  3) emitir, enviar e pagar continuam exigindo gestor_rbr nas Edge Functions: NADA em supabase/functions muda;
--  4) testador_limpeza_apagar() apaga só o que tem a marca, mostra a contagem antes e para se achar registro real pendurado.
-- O auditor (muse.teste, só leitura) continua como está.

alter table public.clientes add column if not exists eh_teste boolean not null default false;

create or replace function public.eh_testador() returns boolean language sql stable security definer set search_path to 'public' as $$
  select auth.uid() is not null and exists (select 1 from public.pessoas where auth_user_id = auth.uid() and papel::text = 'testador');
$$;
grant execute on function public.eh_testador() to authenticated;

create or replace function public.current_papel() returns papel_pessoa language sql stable security definer set search_path to 'public' as $$
  select case when papel::text in ('auditor', 'testador') then 'gestor_rbr'::papel_pessoa else papel end
    from pessoas where auth_user_id = auth.uid();
$$;

alter table public.pessoas drop constraint if exists pf_tem_cpf;
alter table public.pessoas add constraint pf_tem_cpf check (tipo_pessoa_doc <> 'PF'::tipo_pessoa_doc or cpf is not null or status = 'excluido'::status_ciclo_vida or (papel)::text in ('agente_central', 'auditor', 'testador'));
alter table public.pessoas drop constraint if exists pj_tem_cnpj;
alter table public.pessoas add constraint pj_tem_cnpj check (tipo_pessoa_doc <> 'PJ'::tipo_pessoa_doc or cnpj is not null or status = 'excluido'::status_ciclo_vida or (papel)::text in ('agente_central', 'auditor', 'testador'));

-- Tabelas que o testador grava DIRETO (pela tela). Fora da lista de propósito: documentacao_operacao(_versoes), eventos_fiscais_operacao
-- (documento fiscal), faturas, baixas_financeiras, pagamentos_motorista (dinheiro), notificacoes. Gravação induzida por gatilho (profundidade > 1) não entra na conta.
create or replace function public.tabelas_testador() returns text[] language sql immutable as $$
  select array['clientes','clientes_locais_entrega','cotacoes','cotacao_custos_adicionais','cotacao_destinos','pre_cotacoes','pre_cotacao_itens',
    'propostas_publicas','oportunidades','operacoes','operacao_alteracoes','operacao_nfes','operacao_reboques','operacao_fornecedores',
    'operacao_checklist_fotos','condicoes_pagamento_operacao','ordens_coleta','links_motorista','links_motorista_eventos','pessoas','veiculos',
    'documentos_pessoais_imagens','contatos_motoristas','lancamentos_financeiros','documentos_financeiros','lancamento_documentos','trilha_auditoria','pedagio_historico',
    'avisos_carga_motorista','incidentes_carga','auditoria_log','cadastro_auditoria']::text[];
$$;
create or replace function public.tabelas_testador_livres() returns text[] language sql immutable as $$
  select array['auditoria_log','cadastro_auditoria']::text[];
$$;

-- a marca da limpeza
do $$
declare t text;
begin
  foreach t in array public.tabelas_testador() loop
    if to_regclass('public.' || quote_ident(t)) is not null then
      execute format('alter table public.%I add column if not exists criado_pelo_testador boolean not null default false', t);
    end if;
  end loop;
end $$;

create or replace function public.trg_fn_bloqueia_somente_leitura() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if public.eh_somente_leitura() then
    raise exception 'MODO_SOMENTE_LEITURA: este login é só de teste; nada é salvo (% em %).', tg_op, tg_table_name using errcode = '42501';
  end if;
  if public.eh_testador() and pg_trigger_depth() = 1 and not (tg_table_name = any (public.tabelas_testador())) then
    raise exception 'MODO_TESTE: este login só grava registros de TESTE; a tabela % não é liberada (%).', tg_table_name, tg_op using errcode = '42501';
  end if;
  return null;
end;
$$;

create or replace function public.linha_eh_teste(j jsonb, tab text) returns boolean language plpgsql stable security definer set search_path to 'public' as $$
begin
  if tab = any (public.tabelas_testador_livres()) then return true; end if;
  if j ? 'eh_teste' then return coalesce((j->>'eh_teste')::boolean, false); end if;
  if j->>'operacao_id' is not null then return coalesce((select eh_teste from public.operacoes where id = (j->>'operacao_id')::uuid), false); end if;
  if j->>'cotacao_id' is not null then return coalesce((select eh_teste from public.cotacoes where id = (j->>'cotacao_id')::uuid), false); end if;
  if j->>'cliente_id' is not null then return coalesce((select eh_teste from public.clientes where id = (j->>'cliente_id')::uuid), false); end if;
  if j->>'lancamento_id' is not null then
    return coalesce((select public.op_eh_teste(l.operacao_id, l.cotacao_id) from public.lancamentos_financeiros l where l.id = (j->>'lancamento_id')::uuid), false);
  end if;
  if j->>'pessoa_id' is not null then return coalesce((select eh_teste from public.pessoas where id = (j->>'pessoa_id')::uuid), false); end if;
  if j->>'veiculo_id' is not null then return coalesce((select eh_teste from public.veiculos where id = (j->>'veiculo_id')::uuid), false); end if;
  return false;
end;
$$;

create or replace function public.trg_fn_testador_so_teste() returns trigger language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare v_tab text := tg_table_name; v_cli uuid; v_cot uuid;
begin
  if not public.eh_testador() or pg_trigger_depth() > 1 then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;
  if tg_op in ('UPDATE', 'DELETE') then
    if not public.linha_eh_teste(to_jsonb(old), v_tab) then
      raise exception 'MODO_TESTE: este login só mexe em registro de TESTE (% em %).', tg_op, v_tab using errcode = '42501';
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  new.criado_pelo_testador := true;
  if v_tab in ('clientes', 'cotacoes', 'operacoes', 'pessoas', 'veiculos') then new.eh_teste := true; end if;
  if v_tab in ('cotacoes', 'operacoes', 'pre_cotacoes', 'oportunidades') then
    v_cli := nullif(to_jsonb(new)->>'cliente_id', '')::uuid;
    -- o modo teste antigo troca o cliente pela RBR depois (gatilho trg_cotacao_0_modo_teste); aceita cliente de teste ou a própria RBR.
    if v_cli is not null and not coalesce((select eh_teste or razao_social ilike 'RBR%' from public.clientes where id = v_cli), false) then
      raise exception 'MODO_TESTE: % de teste só pode ser de um cliente de TESTE.', v_tab using errcode = '42501';
    end if;
  end if;
  if v_tab = 'operacoes' then
    v_cot := nullif(to_jsonb(new)->>'cotacao_id', '')::uuid;
    if v_cot is not null and not coalesce((select eh_teste from public.cotacoes where id = v_cot), false) then
      raise exception 'MODO_TESTE: operação de teste só nasce de cotação de TESTE.' using errcode = '42501';
    end if;
  end if;
  if v_tab = 'pessoas' then
    if to_jsonb(new)->>'papel' not in ('titular_motorista', 'condutor') then
      raise exception 'MODO_TESTE: este login só cria motorista/condutor de teste.' using errcode = '42501';
    end if;
  end if;
  if not public.linha_eh_teste(to_jsonb(new), v_tab) then
    raise exception 'MODO_TESTE: este login só grava registro ligado a cliente/cotação/operação de TESTE (% em %).', tg_op, v_tab using errcode = '42501';
  end if;
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array public.tabelas_testador() loop
    if to_regclass('public.' || quote_ident(t)) is not null then
      execute format('drop trigger if exists a01_testador_so_teste on public.%I', t);
      execute format('create trigger a01_testador_so_teste before insert or update or delete on public.%I for each row execute function public.trg_fn_testador_so_teste()', t);
    end if;
  end loop;
end $$;

-- Storage: o testador sobe arquivo mas não troca nem apaga arquivo existente.
drop policy if exists testador_sem_alterar on storage.objects;
drop policy if exists testador_sem_apagar on storage.objects;
create policy testador_sem_alterar on storage.objects as restrictive for update to authenticated using (not public.eh_testador());
create policy testador_sem_apagar  on storage.objects as restrictive for delete to authenticated using (not public.eh_testador());

select public.aplicar_trava_somente_leitura();

-- ---------------------------------------------------------------------------------------------------------
-- LIMPEZA. Só service_role / postgres executam (nunca o login do Muse).
--   select * from public.testador_limpeza_apagar();                      -- só mostra o que sairia (nada é apagado)
--   select * from public.testador_limpeza_apagar(true);                  -- apaga de verdade
--   select * from public.testador_limpeza_apagar(true, true);            -- apaga e devolve a numeração S-xxxx ao maior número que sobrou
--   select * from public.testador_limpeza_arquivos();                    -- arquivos no Storage a apagar pela API (SQL não apaga o arquivo físico)
-- Só apaga a partir de linhas com criado_pelo_testador = true e desce pelas chaves estrangeiras. Se achar, no caminho, linha REAL
-- (de tabela com a marca e sem ela), PARA com erro e lista o que achou. Não toca registro real.
-- ---------------------------------------------------------------------------------------------------------
create or replace function public.testador_limpeza_arquivos() returns table(bucket text, nome text, tamanho bigint) language sql security definer set search_path to 'public', 'storage' as $$
  select o.bucket_id::text, o.name::text, nullif((o.metadata->>'size'), '')::bigint
    from storage.objects o where o.owner in (select auth_user_id from public.pessoas where papel::text = 'testador' and auth_user_id is not null)
   order by 1, 2;
$$;

create or replace function public.testador_limpeza_apagar(p_confirmar boolean default false, p_reajustar_numeracao boolean default false)
returns table(tabela text, linhas bigint) language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare
  v_raizes text[] := array['clientes','cotacoes','operacoes','pessoas','veiculos','pre_cotacoes','oportunidades'];
  r text; ids text[]; v_n bigint; v_msg text; v_erro text;
  v_max int;
begin
  if current_user not in ('postgres', 'service_role', 'supabase_admin') and coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Só o dono do banco ou o service_role roda a limpeza do testador.';
  end if;
  create temp table if not exists apagados_tmp (tab text, chave text, n bigint) on commit drop;
  truncate apagados_tmp;
  create temp table if not exists ids_tmp (tab text, id text) on commit drop;
  truncate ids_tmp;

  begin  -- bloco interno: no ensaio (p_confirmar = false) tudo é desfeito no fim, mas as contagens ficam em tabela temporária? Não: o desfazer leva junto. Por isso a contagem é copiada para o texto da exceção.
    foreach r in array v_raizes loop
      if to_regclass('public.' || quote_ident(r)) is null then continue; end if;
      execute format('select array_agg(id::text) from public.%I where criado_pelo_testador', r) into ids;
      if ids is not null then perform public._testador_apagar_rec(r::regclass, 'id', ids, 0); end if;
    end loop;
    -- tabelas sem chave estrangeira que apontam para o que saiu (e o que os gatilhos de auditoria escreveram ao apagar)
    delete from public.auditoria_financeira x where x.registro_id::text in (select id from ids_tmp);
    get diagnostics v_n = row_count; if v_n > 0 then insert into apagados_tmp values ('auditoria_financeira', 'registro_id', v_n); end if;
    delete from public.auditoria_log x where x.criado_pelo_testador or x.entidade_id::text in (select id from ids_tmp);
    get diagnostics v_n = row_count; if v_n > 0 then insert into apagados_tmp values ('auditoria_log', 'entidade_id', v_n); end if;
    delete from public.cadastro_auditoria x where x.criado_pelo_testador or x.entidade_id::text in (select id from ids_tmp);
    get diagnostics v_n = row_count; if v_n > 0 then insert into apagados_tmp values ('cadastro_auditoria', 'entidade_id', v_n); end if;
    delete from public.notificacoes x where x.referencia_id::text in (select id from ids_tmp);
    get diagnostics v_n = row_count; if v_n > 0 then insert into apagados_tmp values ('notificacoes', 'referencia_id', v_n); end if;
    delete from public.aprovacoes_lancamento x where x.referencia_id::text in (select id from ids_tmp);
    get diagnostics v_n = row_count; if v_n > 0 then insert into apagados_tmp values ('aprovacoes_lancamento', 'referencia_id', v_n); end if;
    delete from public.nfse_comissao x where x.referencia_id::text in (select id from ids_tmp);
    get diagnostics v_n = row_count; if v_n > 0 then insert into apagados_tmp values ('nfse_comissao', 'referencia_id', v_n); end if;
    delete from public.documentacao_operacao_versoes x where x.operacao_id::text in (select id from ids_tmp where tab = 'operacoes');
    get diagnostics v_n = row_count; if v_n > 0 then insert into apagados_tmp values ('documentacao_operacao_versoes', 'operacao_id', v_n); end if;
    delete from public.giro_aportes x where x.operacao_id::text in (select id from ids_tmp where tab = 'operacoes');
    get diagnostics v_n = row_count; if v_n > 0 then insert into apagados_tmp values ('giro_aportes', 'operacao_id', v_n); end if;

    if p_confirmar and p_reajustar_numeracao then
      -- trava inserção de cotação enquanto ajusta: ninguém pega número no meio (sem risco de repetir).
      lock table public.cotacoes in share row exclusive mode;
      select max(numero_servico) into v_max from public.cotacoes;
      if v_max is null then perform setval('public.cotacoes_numero_servico_seq', 1, false); else perform setval('public.cotacoes_numero_servico_seq', v_max, true); end if;
    end if;

    select string_agg(a.tab || '=' || a.n, ', ' order by a.tab) into v_msg from (select tab as tab, sum(n) as n from apagados_tmp group by tab) a;
    if not p_confirmar then raise exception using errcode = 'P0A01', message = coalesce(v_msg, 'nada de teste para apagar'); end if;
    tabela := '(total apagado)'; linhas := coalesce((select sum(n) from apagados_tmp), 0); return next;
    for tabela, linhas in select a.tab, sum(a.n) from apagados_tmp a group by a.tab order by 1 loop return next; end loop;
    return;
  exception when sqlstate 'P0A01' then
    get stacked diagnostics v_erro = message_text;
    tabela := 'ENSAIO (nada foi apagado)'; linhas := 0; return next;
    for tabela, linhas in select split_part(x, '=', 1), split_part(x, '=', 2)::bigint from unnest(string_to_array(v_erro, ', ')) x where x like '%=%' loop return next; end loop;
    if v_erro not like '%=%' then tabela := v_erro; linhas := 0; return next; end if;
    return;
  end;
end;
$$;

-- Tabelas que a limpeza pode apagar quando pendurados num registro de teste: as que o testador grava + as que os gatilhos do fluxo criam.
-- Qualquer OUTRA tabela com linha pendurada em teste faz a limpeza PARAR (não dá para saber se é de teste), sem apagar nada.
create or replace function public.tabelas_testador_filhas() returns text[] language sql immutable as $$
  select public.tabelas_testador() || array['parcelas_pagamento_motorista','operacao_ciot_vpo','ciot_registros','alertas_conformidade_revisoes','saude_fiscal_achados',
    'pontuacao_eventos','posicoes_gps','rntrc_consultas','funcoes_pessoa','comercial_perfil','assinaturas_motorista','bloqueios_acesso_veiculo','operacao_cancelamento_passos']::text[];
$$;

-- recursão: apaga os filhos (por chave estrangeira) antes do pai. Linha REAL pendurada num registro de teste: PARA.
create or replace function public._testador_apagar_rec(p_tab regclass, p_col text, p_vals text[], p_nivel int) returns void language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare fk record; v_filhos text[]; n bigint; v_reais text; tem_marca boolean; tem_id boolean; v_ids text[];
begin
  if p_vals is null or cardinality(p_vals) = 0 then return; end if;
  if p_nivel > 8 then raise exception 'PAROU: cascata funda demais em %', p_tab; end if;
  select exists (select 1 from pg_attribute where attrelid = p_tab and attname = 'criado_pelo_testador' and not attisdropped) into tem_marca;
  select exists (select 1 from pg_attribute where attrelid = p_tab and attname = 'id' and not attisdropped) into tem_id;
  if p_nivel > 0 and not (regexp_replace(p_tab::text, '^public\.', '') = any (public.tabelas_testador_filhas())) then
    execute format('select count(*) from %s where %I::text = any($1)', p_tab, p_col) into n using p_vals;
    if n > 0 then raise exception 'PAROU: % linha(s) de % penduradas em registro de teste, e essa tabela não é de teste. Nada foi apagado.', n, p_tab; end if;
  end if;
  if tem_marca and p_nivel > 0 then
    execute format('select string_agg(distinct %I::text, '','') from %s where %I::text = any($1) and not criado_pelo_testador', case when tem_id then 'id' else p_col end, p_tab, p_col) into v_reais using p_vals;
    if v_reais is not null then raise exception 'PAROU: registro REAL pendurado em teste (% ids %). Nada foi apagado.', p_tab, left(v_reais, 300); end if;
  end if;
  for fk in
    select c.conrelid::regclass as filho, af.attname as col_filho, ap.attname as col_pai
      from pg_constraint c
      join pg_attribute af on af.attrelid = c.conrelid and af.attnum = c.conkey[1]
      join pg_attribute ap on ap.attrelid = c.confrelid and ap.attnum = c.confkey[1]
     where c.contype = 'f' and c.confrelid = p_tab and cardinality(c.conkey) = 1 and c.confdeltype not in ('n', 'd')
  loop
    if fk.filho = p_tab then continue; end if;
    execute format('select array_agg(distinct %I::text) from %s where %I::text = any($1)', fk.col_pai, p_tab, p_col) into v_filhos using p_vals;
    perform public._testador_apagar_rec(fk.filho, fk.col_filho, v_filhos, p_nivel + 1);
  end loop;
  if tem_id then
    execute format('select array_agg(id::text) from %s where %I::text = any($1)', p_tab, p_col) into v_ids using p_vals;
    insert into ids_tmp select split_part(p_tab::text, '.', array_length(string_to_array(p_tab::text, '.'), 1)), unnest(v_ids);
  end if;
  execute format('delete from %s where %I::text = any($1)', p_tab, p_col) using p_vals;
  get diagnostics n = row_count;
  if n > 0 then insert into apagados_tmp values (regexp_replace(p_tab::text, '^public\.', ''), p_col, n); end if;
end $$;

revoke all on function public.testador_limpeza_apagar(boolean, boolean) from public, anon, authenticated;
revoke all on function public.testador_limpeza_arquivos() from public, anon, authenticated;
grant execute on function public.tabelas_testador_filhas() to service_role;
revoke all on function public._testador_apagar_rec(regclass, text, text[], int) from public, anon, authenticated;
grant execute on function public.testador_limpeza_apagar(boolean, boolean) to service_role;
grant execute on function public.testador_limpeza_arquivos() to service_role;
grant execute on function public._testador_apagar_rec(regclass, text, text[], int) to service_role;

-- Apagar os ARQUIVOS no Storage sem chave de serviço no GitHub: o banco chama a Edge Function limpar-arquivos-teste (mesmo padrão do validar-emails),
-- que lista os arquivos do testador pelo banco e os remove pela API do Storage. A resposta fica em net._http_response (conferir com testador_limpeza_arquivos()).
create or replace function public.testador_limpeza_arquivos_chamar() returns bigint language sql security definer set search_path to 'public', 'net', 'vault' as $$
  select net.http_post(
    url := 'https://kwscmegsfbtvlnyxougt.supabase.co/functions/v1/limpar-arquivos-teste',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-sync-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'sync_documentos_secret')),
    body := '{"apagar": true}'::jsonb, timeout_milliseconds := 120000);
$$;
revoke all on function public.testador_limpeza_arquivos_chamar() from public, anon, authenticated;
grant execute on function public.testador_limpeza_arquivos_chamar() to service_role;
