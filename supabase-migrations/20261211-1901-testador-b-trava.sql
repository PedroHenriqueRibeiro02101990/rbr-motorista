-- Passo B: trava do login 'testador' (Muse, teste de ponta a ponta, 11/12/2026). Idempotente. NÃO rodar com o passo A junto.
-- Regras (todas no banco, valem para qualquer caminho de gravação):
--  1) testador só grava em tabelas da lista tabelas_testador() e, nelas, só em linhas de TESTE (eh_teste ou filha de operação/cotação/cliente de teste);
--  2) tudo que ele cria nasce eh_teste = true e homologacao = true (cotação/operação) e não vira real depois;
--  3) operação com homologacao = true usa SEMPRE ambiente fiscal 'homologacao' (view v_checklist_prontidao), mesmo com parametros_fiscais em produção;
--  4) pessoas criadas por ele só podem ser motorista/condutor; nunca gestor.
-- O auditor (muse.teste, só leitura) continua exatamente como está.

begin;

alter table public.cotacoes  add column if not exists homologacao boolean not null default false;
alter table public.operacoes add column if not exists homologacao boolean not null default false;
alter table public.clientes  add column if not exists eh_teste    boolean not null default false;

create or replace function public.eh_testador() returns boolean language sql stable security definer set search_path to 'public' as $$
  select auth.uid() is not null and exists (select 1 from public.pessoas where auth_user_id = auth.uid() and papel::text = 'testador');
$$;

-- testador lê e age como gestor (RLS); quem barra a escrita fora do teste são os gatilhos abaixo.
create or replace function public.current_papel() returns papel_pessoa language sql stable security definer set search_path to 'public' as $$
  select case when papel::text in ('auditor', 'testador') then 'gestor_rbr'::papel_pessoa else papel end
    from pessoas where auth_user_id = auth.uid();
$$;

alter table public.pessoas drop constraint if exists pf_tem_cpf;
alter table public.pessoas add constraint pf_tem_cpf check (tipo_pessoa_doc <> 'PF'::tipo_pessoa_doc or cpf is not null or status = 'excluido'::status_ciclo_vida or (papel)::text in ('agente_central', 'auditor', 'testador'));
alter table public.pessoas drop constraint if exists pj_tem_cnpj;
alter table public.pessoas add constraint pj_tem_cnpj check (tipo_pessoa_doc <> 'PJ'::tipo_pessoa_doc or cnpj is not null or status = 'excluido'::status_ciclo_vida or (papel)::text in ('agente_central', 'auditor', 'testador'));

-- Tabelas que o testador pode gravar DIRETO (pela tela). Gravações induzidas por gatilhos (profundidade > 1) não entram nesta conta.
create or replace function public.tabelas_testador() returns text[] language sql immutable as $$
  select array['clientes','clientes_locais_entrega','cotacoes','cotacao_custos_adicionais','cotacao_destinos','pre_cotacoes','pre_cotacao_itens',
    'propostas_publicas','oportunidades','declaracoes_carga','operacoes','operacao_alteracoes','operacao_nfes','operacao_reboques','operacao_fornecedores',
    'operacao_checklist_fotos','condicoes_pagamento_operacao','ordens_coleta','links_motorista','links_motorista_eventos','pessoas','veiculos',
    'documentos_pessoais_imagens','contatos_motoristas','documentacao_operacao','documentacao_operacao_versoes','eventos_fiscais_operacao',
    'lancamentos_financeiros','documentos_financeiros','lancamento_documentos','faturas','pagamentos_motorista','trilha_auditoria','pedagio_historico',
    'avisos_carga_motorista','incidentes_carga','auditoria_log','cadastro_auditoria','notificacoes']::text[];
$$;
create or replace function public.tabelas_testador_livres() returns text[] language sql immutable as $$
  select array['auditoria_log','cadastro_auditoria','notificacoes']::text[];
$$;

-- a00 (já existe em todas as tabelas): além do auditor, barra o testador fora da lista (só gravação direta).
create or replace function public.trg_fn_bloqueia_somente_leitura() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if public.eh_somente_leitura() then
    raise exception 'MODO_SOMENTE_LEITURA: este login é só de teste; nada é salvo (% em %).', tg_op, tg_table_name using errcode = '42501';
  end if;
  if public.eh_testador() and pg_trigger_depth() = 1 and not (tg_table_name = any (public.tabelas_testador())) then
    raise exception 'MODO_TESTE: este login só grava registros de TESTE; a tabela % não é liberada (% ).', tg_table_name, tg_op using errcode = '42501';
  end if;
  return null;
end;
$$;

-- a linha (em json) é de teste?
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

-- por linha: testador só cria/altera/apaga linha de teste; o que ele cria nasce de teste e em homologação.
create or replace function public.trg_fn_testador_so_teste() returns trigger language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare v_tab text := tg_table_name;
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

  if v_tab in ('clientes', 'cotacoes', 'operacoes', 'pessoas', 'veiculos') then new.eh_teste := true; end if;
  if v_tab in ('cotacoes', 'operacoes') then new.homologacao := true; end if;
  if v_tab in ('cotacoes', 'operacoes') then
    if new.cliente_id is not null and not coalesce((select eh_teste from public.clientes where id = new.cliente_id), false) then
      raise exception 'MODO_TESTE: % de teste só pode ser de um cliente de TESTE.', v_tab using errcode = '42501';
    end if;
  end if;
  if v_tab = 'operacoes' then
    if new.cotacao_id is not null and not coalesce((select eh_teste from public.cotacoes where id = new.cotacao_id), false) then
      raise exception 'MODO_TESTE: operação de teste só nasce de cotação de TESTE.' using errcode = '42501';
    end if;
  end if;
  if v_tab = 'pessoas' then
    if new.papel::text not in ('titular_motorista', 'condutor') then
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
    if exists (select 1 from pg_class c join pg_namespace s on s.oid = c.relnamespace where s.nspname = 'public' and c.relname = t and c.relkind in ('r', 'p')) then
      execute format('drop trigger if exists a01_testador_so_teste on public.%I', t);
      execute format('create trigger a01_testador_so_teste before insert or update or delete on public.%I for each row execute function public.trg_fn_testador_so_teste()', t);
    end if;
  end loop;
end $$;

-- Storage: testador sobe arquivo (CNH, CRLV, NF-e) mas não troca nem apaga arquivo existente.
drop policy if exists testador_sem_alterar on storage.objects;
drop policy if exists testador_sem_apagar on storage.objects;
create policy testador_sem_alterar on storage.objects as restrictive for update to authenticated using (not public.eh_testador());
create policy testador_sem_apagar  on storage.objects as restrictive for delete to authenticated using (not public.eh_testador());

-- Modo teste em homologação: a cotação/operação com homologacao = true NÃO é reescrita para a RBR / R$ 1,00 (isso é do teste em produção)
-- e o ambiente fiscal dela é sempre homologação. Cada trecho é conferido; se não achar, PARA sem gravar nada.
do $$
declare d text; n text;
begin
  -- 1) cotação: gatilho que reescreve cliente/valores no modo teste
  select pg_get_functiondef('public.trg_fn_cotacao_modo_teste()'::regprocedure) into d;
  n := regexp_replace(d, 'v_cliente uuid;(\s*)begin', 'v_cliente uuid;\1begin if coalesce(new.homologacao, false) then return new; end if;');
  if n = d then raise exception 'trecho nao achado em trg_fn_cotacao_modo_teste (nada gravado)'; end if;
  execute n;
  -- 2) cotação (pós): não mexe em operação/condição de pagamento
  select pg_get_functiondef('public.trg_fn_cotacao_modo_teste_pos()'::regprocedure) into d;
  n := replace(d, 'if new.eh_teste is distinct from old.eh_teste then', 'if new.eh_teste is distinct from old.eh_teste and not coalesce(new.homologacao, false) then');
  if n = d then raise exception 'trecho nao achado em trg_fn_cotacao_modo_teste_pos (nada gravado)'; end if;
  execute n;
  -- 3) trava fiscal de teste (R$ 5 / RBR) só vale para o teste em produção
  select pg_get_functiondef('public.trava_teste_fiscal(uuid,text)'::regprocedure) into d;
  n := replace(d, 'v_teste := c.eh_teste or', 'v_teste := (c.eh_teste and not coalesce(c.homologacao, false)) or');
  if n = d then raise exception 'trecho nao achado em trava_teste_fiscal (nada gravado)'; end if;
  execute n;
  -- 4) operação herda homologacao da cotação
  select pg_get_functiondef('public.trg_fn_operacao_herda_teste()'::regprocedure) into d;
  n := replace(d, 'new.eh_teste := coalesce((select eh_teste from cotacoes where id = new.cotacao_id), false);',
    'new.eh_teste := coalesce((select eh_teste from cotacoes where id = new.cotacao_id), false); new.homologacao := coalesce((select homologacao from cotacoes where id = new.cotacao_id), false);');
  if n = d then raise exception 'trecho nao achado em trg_fn_operacao_herda_teste (nada gravado)'; end if;
  execute n;
  -- 5) ambiente fiscal da operação
  select pg_get_viewdef('public.v_checklist_prontidao'::regclass) into d;
  n := replace(d, 'pf.ambiente AS ambiente_fiscal', 'CASE WHEN o.homologacao THEN ''homologacao''::text ELSE pf.ambiente END AS ambiente_fiscal');
  if n = d then raise exception 'trecho nao achado em v_checklist_prontidao (nada gravado)'; end if;
  n := rtrim(n, E'; \n\r');
  execute 'create or replace view public.v_checklist_prontidao with (security_invoker = true) as ' || n;
end $$;

select public.aplicar_trava_somente_leitura() as tabelas_novas_travadas;
commit;
