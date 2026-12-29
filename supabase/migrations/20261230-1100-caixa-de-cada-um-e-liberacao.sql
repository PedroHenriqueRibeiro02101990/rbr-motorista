-- 20261230-1100: cada um vê só a sua caixa em Conversas; Prospecção e Conversas liberadas por pessoa; chaves e aprovação do robô só do Pedro.
-- Não liga chave nenhuma, não ativa caixa, não envia nada. Depende da 20261222-1900. Pode rodar de novo.
-- Sem nome nem e-mail pessoal aqui: as pessoas são achadas por regra (ver o bloco 3).

-- Troca um trecho de uma função que já existe, exigindo que ele apareça uma vez só (se o banco mudou, para tudo em vez de adivinhar).
create or replace function pg_temp.trocar(p_f regprocedure, p_de text, p_para text) returns void language plpgsql as $t$
declare d text := pg_get_functiondef(p_f); n int;
begin
  if p_para <> '' and position(p_para in d) > 0 then return; end if;   -- já trocado
  if p_para = '' and position(p_de in d) = 0 then return; end if;
  n := (length(d) - length(replace(d, p_de, ''))) / length(p_de);
  if n <> 1 then raise exception '%: esperava o trecho 1 vez, achei %: %', p_f, n, left(p_de, 80); end if;
  execute replace(d, p_de, p_para);
end $t$;

-- 1) Tabelas: quem está liberado e de quem é cada caixa. Só o Pedro lê e muda pela API.
create table if not exists public.prospeccao_liberados (
  pessoa_id uuid primary key references public.pessoas(id) on delete cascade,
  prospeccao boolean not null default true,          -- false = só Conversas (o menu passa a respeitar na próxima versão das telas)
  criado_em timestamptz not null default now()
);
create table if not exists public.comercial_caixa_pessoas (
  caixa_id uuid not null references public.prospeccao_caixas(id) on delete cascade,
  pessoa_id uuid not null references public.pessoas(id) on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (caixa_id, pessoa_id)
);
create index if not exists comercial_caixa_pessoas_pessoa_idx on public.comercial_caixa_pessoas (pessoa_id);
alter table public.prospeccao_liberados enable row level security;
alter table public.comercial_caixa_pessoas enable row level security;
revoke all on public.prospeccao_liberados, public.comercial_caixa_pessoas from public, anon, authenticated;
grant select, insert, update, delete on public.prospeccao_liberados, public.comercial_caixa_pessoas to authenticated;
drop policy if exists so_pedro on public.prospeccao_liberados;
create policy so_pedro on public.prospeccao_liberados for all to authenticated using (public.prospeccao_eh_pedro()) with check (public.prospeccao_eh_pedro());
drop policy if exists so_pedro on public.comercial_caixa_pessoas;
create policy so_pedro on public.comercial_caixa_pessoas for all to authenticated using (public.prospeccao_eh_pedro()) with check (public.prospeccao_eh_pedro());

-- 2) Quem entra: o Pedro, quem está na lista, ou todos se a chave geral for ligada um dia
create or replace function public.prospeccao_trab_papel() returns text language sql stable security definer set search_path = public, pg_temp as $$
  select case
    when p.papel::text = 'gestor_rbr' then 'gestor'
    when p.papel::text = 'comercial' then 'vendedor'
  end
  from public.pessoas p
  where p.id = public.current_pessoa_id() and p.deleted_at is null
    and ( public.central_eh_admin()
          or exists (select 1 from public.prospeccao_liberados l where l.pessoa_id = p.id)
          or coalesce((select valor #>> '{}' from public.parametros_sistema where chave = 'PROSPECCAO_TRAB_LIBERADA'), 'nao') = 'sim' );
$$;
create or replace function public.prospeccao_trab_acesso() returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'papel', public.prospeccao_trab_papel(),
    'prospeccao', public.prospeccao_trab_papel() is not null and coalesce((select l.prospeccao from public.prospeccao_liberados l where l.pessoa_id = public.current_pessoa_id()), true),
    'em_teste', coalesce((select valor #>> '{}' from public.parametros_sistema where chave = 'PROSPECCAO_TRAB_LIBERADA'), 'nao') <> 'sim');
$$;

-- 3) Vínculos decididos pelo Pedro em 29/12/2026: pedro@ = Pedro; comercial@ = gestor que entra no sistema com esse mesmo e-mail; operacional@ = o outro gestor.
--    Se o cadastro não bater com isso (nenhum ou mais de um), para tudo. Para mudar depois: insert/delete nas duas tabelas.
do $$
declare v_pedro uuid; v_com uuid; v_op uuid; n int;
begin
  select p.id into v_pedro from public.pessoas p join public.parametros_sistema s on s.chave = 'PROSPECCAO_ADMIN_PESSOA_ID' and s.valor #>> '{}' = p.id::text where p.papel::text = 'gestor_rbr' and p.deleted_at is null;
  if v_pedro is null then raise exception 'Não achei o administrador da prospecção.'; end if;
  select count(*), min(p.id::text)::uuid into n, v_com from public.pessoas p where p.papel::text = 'gestor_rbr' and p.deleted_at is null and p.id <> v_pedro and lower(p.email) = 'comercial@rbrcargo.com.br';
  if n <> 1 then raise exception 'Esperava 1 gestor com o login da caixa comercial@, achei %.', n; end if;
  select count(*), min(p.id::text)::uuid into n, v_op from public.pessoas p where p.papel::text = 'gestor_rbr' and p.deleted_at is null and p.id not in (v_pedro, v_com);
  if n <> 1 then raise exception 'Esperava 1 outro gestor para a caixa operacional@, achei %.', n; end if;
  insert into public.prospeccao_liberados (pessoa_id, prospeccao) values (v_com, true), (v_op, false) on conflict do nothing;
  insert into public.comercial_caixa_pessoas (caixa_id, pessoa_id)
    select c.id, v.pessoa from (values ('pedro@rbrcargo.com.br', v_pedro), ('comercial@rbrcargo.com.br', v_com), ('operacional@rbrcargo.com.br', v_op)) v(endereco, pessoa) join public.prospeccao_caixas c on c.endereco = v.endereco
    on conflict do nothing;
  if (select count(*) from public.comercial_caixa_pessoas) < 3 then raise exception 'Falta caixa cadastrada para algum vínculo.'; end if;
end $$;

-- 4) Regra única de quem vê uma mensagem: quem tem a caixa, ou quem escreveu. Ser gestor não basta mais.
create or replace function public.comercial_caixa_minha(p_caixa text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select public.prospeccao_trab_papel() is not null and exists (
    select 1 from public.comercial_caixa_pessoas l join public.prospeccao_caixas c on c.id = l.caixa_id where c.endereco = lower(p_caixa) and l.pessoa_id = public.current_pessoa_id())
$$;
create or replace function public.comercial_caixa_minha(p_caixa_id uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select public.prospeccao_trab_papel() is not null and exists (select 1 from public.comercial_caixa_pessoas l where l.caixa_id = p_caixa_id and l.pessoa_id = public.current_pessoa_id())
$$;
create or replace function public.comercial_caixa_ve(p_caixa text, p_cnpj text, p_criado_por uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select public.comercial_caixa_minha(p_caixa) or (p_criado_por = public.current_pessoa_id() and public.prospeccao_trab_papel() is not null) is true
$$;
-- texto de e-mail que outra pessoa registrou na ficha: fica o fato, sai o texto
create or replace function public.comercial_toque_texto(p_canal text, p_pessoa uuid, p_texto text) returns text language sql stable security definer set search_path = public, pg_temp as $$
  select case when p_canal = 'email' and p_pessoa is distinct from public.current_pessoa_id() then 'E-mail enviado' else p_texto end
$$;
revoke all on function public.comercial_caixa_minha(text), public.comercial_caixa_minha(uuid), public.comercial_caixa_ve(text, text, uuid), public.comercial_toque_texto(text, uuid, text) from public, anon;
grant execute on function public.comercial_caixa_minha(text), public.comercial_caixa_minha(uuid), public.comercial_caixa_ve(text, text, uuid) to authenticated;   -- usadas nas políticas; só respondem sobre quem pergunta
revoke all on function public.comercial_toque_texto(text, uuid, text) from authenticated;

-- cada um envia pela própria caixa; sem caixa, não envia (antes caía na pedro@)
create or replace function public.prospeccao_trab_caixa_envio() returns uuid language sql stable security definer set search_path = public, pg_temp as $$
  select c.id from public.prospeccao_caixas c join public.comercial_caixa_pessoas l on l.caixa_id = c.id and l.pessoa_id = public.current_pessoa_id()
   where c.ativa and c.parada_motivo is null
   order by (c.endereco = (select lower(p.email) from public.pessoas p where p.id = public.current_pessoa_id())) desc nulls last, l.criado_em, c.endereco
   limit 1;
$$;

-- 5) Funções que mostravam texto além da caixa da pessoa
-- abrir: o histórico também passa pela regra
select pg_temp.trocar('public.comercial_caixa_abrir(uuid)', 'and (c.contato = m.contato or (m.cnpj is not null and c.cnpj = m.cnpj)))', 'and (c.contato = m.contato or (m.cnpj is not null and c.cnpj = m.cnpj)) and public.comercial_caixa_ve(c.caixa, c.cnpj, c.criado_por))');
-- responder: só quem tem a caixa
select pg_temp.trocar('public.comercial_caixa_email_preparar(uuid,uuid,text,text,text,text,text,jsonb)', 'if not found or not public.comercial_caixa_ve(o.caixa, o.cnpj, o.criado_por) then', 'if not found or not public.comercial_caixa_minha(o.caixa) then');
select pg_temp.trocar('public.comercial_caixa_rascunho(uuid,uuid,text,text,text,text,jsonb)', 'if not found or not public.comercial_caixa_ve(o.caixa, o.cnpj, o.criado_por) then', 'if not found or not public.comercial_caixa_minha(o.caixa) then');
-- ficha da empresa: resposta que caiu na caixa de outra pessoa aparece como aviso (quando e em qual caixa), sem o texto
select pg_temp.trocar('public.prospeccao_trab_conversa(text)', 'left(coalesce(tq.anotacao, tq.resultado), 1000) as texto', 'left(coalesce(public.comercial_toque_texto(tq.canal, tq.pessoa_id, tq.anotacao), tq.resultado), 1000) as texto');
select pg_temp.trocar('public.prospeccao_trab_conversa(text)', '''email'', left(m.de, 120), left(coalesce(m.corpo_texto, ''''), 1500)',
  '''email'', case when public.comercial_caixa_ve(m.caixa, m.cnpj, m.criado_por) then left(m.de, 120) end, case when public.comercial_caixa_ve(m.caixa, m.cnpj, m.criado_por) then left(coalesce(m.corpo_texto, ''''), 1500)
               when m.direcao = ''entrada'' then ''Respondeu por e-mail na caixa '' || m.caixa || ''. O texto fica só com quem usa essa caixa.'' else ''E-mail enviado pela caixa '' || m.caixa || ''.'' end');
-- sugestão da IA: cada um vê a que pediu (ela é escrita em cima do que a pessoa podia ler)
select pg_temp.trocar('public.prospeccao_trab_conversa(text)', 'where p.cnpj = p_cnpj and p.tipo <> ''caixa'' order by', 'where p.cnpj = p_cnpj and p.tipo <> ''caixa'' and p.solicitante = v_eu order by');
select pg_temp.trocar('public.prospeccao_trab_pedir_sugestao(text,text,text)', 'tipo <> ''caixa'' and status in (''pendente'',''lendo'')', 'tipo <> ''caixa'' and solicitante = v_eu and status in (''pendente'',''lendo'')');
-- listas da Prospecção com a equipe toda: última anotação sem texto de e-mail dos outros
select pg_temp.trocar('public.prospeccao_trab_fila(text,text,text,integer,boolean)', '(select k.anotacao from public.prospeccao_toques k', '(select public.comercial_toque_texto(k.canal, k.pessoa_id, k.anotacao) from public.prospeccao_toques k');
select pg_temp.trocar('public.prospeccao_radar_minhas(boolean)', '(select canal, criado_em, anotacao from public.prospeccao_toques q', '(select q.canal, q.criado_em, public.comercial_toque_texto(q.canal, q.pessoa_id, q.anotacao) as anotacao from public.prospeccao_toques q');
-- o que a IA aprendeu: exemplos só das próprias caixas
select pg_temp.trocar('public.comercial_ia_resumo()', 'from public.comercial_ia_aprendizado where ativo order by', 'from public.comercial_ia_aprendizado a where ativo and exists (select 1 from public.prospeccao_caixa_mensagens m where m.id = a.mensagem_id and public.comercial_caixa_ve(m.caixa, m.cnpj, m.criado_por)) order by');
select pg_temp.trocar('public.comercial_ia_esquecer(uuid)', 'set ativo = false where id = p_id;', 'set ativo = false where id = p_id and exists (select 1 from public.prospeccao_caixa_mensagens m where m.id = mensagem_id and public.comercial_caixa_ve(m.caixa, m.cnpj, m.criado_por));');
-- caixa completa: e-mail que não é de empresa conhecida da prospecção (pessoal, cliente, fornecedor) não vai sozinho para a IA; só se a pessoa pedir na tela
select pg_temp.trocar('public.comercial_caixa_enfileirar()', 'if new.direcao = ''entrada'' and new.pasta = ''entrada'' and coalesce', 'if new.direcao = ''entrada'' and new.pasta = ''entrada'' and (new.cnpj is not null or new.empresa_id is not null or new.resposta_id is not null) and coalesce');

-- 6) Leitura direta das tabelas (pela API): as políticas RESTRICTIVE somam-se às que já existem. service_role (robôs) não passa por elas.
do $$
declare r record;
begin
  for r in select * from (values
      -- tabela, quem lê
      ('prospeccao_caixa_mensagens', 'public.comercial_caixa_ve(caixa, cnpj, criado_por)'),
      ('prospeccao_emails', 'public.comercial_caixa_minha(caixa_id) or aprovado_por = public.current_pessoa_id()'),
      ('prospeccao_conversas', 'public.comercial_caixa_minha(caixa_id)'),
      ('prospeccao_toques', 'canal <> ''email'' or pessoa_id = public.current_pessoa_id()'),
      -- textos e respostas do robô, que sai pela pedro@
      ('prospeccao_mensagens', 'public.prospeccao_eh_pedro()'),
      ('prospeccao_respostas', 'public.prospeccao_eh_pedro()'),
      ('prospeccao_avisos', 'public.prospeccao_eh_pedro()'),
      ('prospeccao_caixa_acoes', 'public.prospeccao_eh_pedro()')) v(tab, le) loop
    execute format('drop policy if exists caixa_de_cada_um on public.%I', r.tab);
    execute format('create policy caixa_de_cada_um on public.%I as restrictive for select to authenticated using (%s)', r.tab, r.le);
  end loop;
  -- escrever direto, só o Pedro: aprovar envio do robô, modelos, ritmo, destinos de teste, fila. As telas da equipe gravam por função, que não passa por aqui.
  for r in select unnest(array['prospeccao_caixa_mensagens','prospeccao_emails','prospeccao_conversas','prospeccao_caixa_acoes','prospeccao_mensagens','prospeccao_respostas','prospeccao_avisos',
      'prospeccao_modelos','prospeccao_rampa','prospeccao_jornada','prospeccao_destinos_teste','prospeccao_respostas_config','prospeccao_sugestoes','prospeccao_empresas','prospeccao_contatos']) tab loop
    execute format('drop policy if exists so_pedro_ins on public.%I', r.tab);
    execute format('drop policy if exists so_pedro_upd on public.%I', r.tab);
    execute format('drop policy if exists so_pedro_del on public.%I', r.tab);
    execute format('create policy so_pedro_ins on public.%I as restrictive for insert to authenticated with check (public.prospeccao_eh_pedro())', r.tab);
    execute format('create policy so_pedro_upd on public.%I as restrictive for update to authenticated using (public.prospeccao_eh_pedro()) with check (public.prospeccao_eh_pedro())', r.tab);
    execute format('create policy so_pedro_del on public.%I as restrictive for delete to authenticated using (public.prospeccao_eh_pedro())', r.tab);
  end loop;
end $$;
-- bloqueio: qualquer gestor pode bloquear; desbloquear ou mudar, só o Pedro
drop policy if exists so_pedro_upd on public.prospeccao_bloqueio;
create policy so_pedro_upd on public.prospeccao_bloqueio as restrictive for update to authenticated using (public.prospeccao_eh_pedro()) with check (public.prospeccao_eh_pedro());
drop policy if exists so_pedro_del on public.prospeccao_bloqueio;
create policy so_pedro_del on public.prospeccao_bloqueio as restrictive for delete to authenticated using (public.prospeccao_eh_pedro());

-- anexos: saem as políticas antigas que abriam todos os arquivos para qualquer gestor; ficam as da 20261222-1100/1900 (o que é da pessoa ou chegou na caixa dela)
drop policy if exists prospeccao_anexos_sel on storage.objects;
drop policy if exists prospeccao_anexos_ins on storage.objects;

-- 7) Chaves: o limite diário também passa a ser só do Pedro, e renomear uma chave não escapa mais da guarda
select pg_temp.trocar('public.trg_fn_prospeccao_flag_guarda()', E'     and v_chave <> ''PROSPECCAO_LIMITE_DIARIO''\n', E'');
select pg_temp.trocar('public.trg_fn_prospeccao_flag_guarda()', 'if v_chave not like ''PROSPECCAO\_%'' then return coalesce(new, old); end if;', 'if v_chave not like ''PROSPECCAO\_%'' and coalesce(old.chave, '''') not like ''PROSPECCAO\_%'' then return coalesce(new, old); end if;');
-- encher a fila do robô: só por migration ou pelo servidor
revoke execute on function public.prospeccao_robo_fila_base(int, boolean) from public, anon, authenticated;

drop function pg_temp.trocar(regprocedure, text, text);
notify pgrst, 'reload schema';
