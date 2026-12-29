-- Desfaz a 20261230-1100-caixa-de-cada-um-e-liberacao. ATENÇÃO: gestor volta a ver todas as caixas; antes de rodar, desligue a "Caixa completa" em Ajustes > Caixas.
begin;
do $$ begin
  if exists (select 1 from public.prospeccao_caixas where modo_caixa_completa) then raise exception 'Desligue a Caixa completa antes: sem a regra, os e-mails de uma pessoa apareceriam para as outras.'; end if;
end $$;
create or replace function pg_temp.trocar(p_f regprocedure, p_de text, p_para text) returns void language plpgsql as $t$
declare d text := pg_get_functiondef(p_f); n int;
begin
  if p_para <> '' and position(p_para in d) > 0 then return; end if;   -- já trocado
  
  n := (length(d) - length(replace(d, p_de, ''))) / length(p_de);
  if n <> 1 then raise exception '%: esperava o trecho 1 vez, achei %: %', p_f, n, left(p_de, 80); end if;
  execute replace(d, p_de, p_para);
end $t$;

select pg_temp.trocar('public.trg_fn_prospeccao_flag_guarda()', 'if v_chave not like ''PROSPECCAO\_%'' and coalesce(old.chave, '''') not like ''PROSPECCAO\_%'' then return coalesce(new, old); end if;', 'if v_chave not like ''PROSPECCAO\_%'' then return coalesce(new, old); end if;');
select pg_temp.trocar('public.trg_fn_prospeccao_flag_guarda()', E'is not null\n     and not', E'is not null\n     and v_chave <> ''PROSPECCAO_LIMITE_DIARIO''\n     and not');
select pg_temp.trocar('public.comercial_caixa_enfileirar()', 'if new.direcao = ''entrada'' and new.pasta = ''entrada'' and (new.cnpj is not null or new.empresa_id is not null or new.resposta_id is not null) and coalesce', 'if new.direcao = ''entrada'' and new.pasta = ''entrada'' and coalesce');
select pg_temp.trocar('public.comercial_ia_esquecer(uuid)', 'set ativo = false where id = p_id and exists (select 1 from public.prospeccao_caixa_mensagens m where m.id = mensagem_id and public.comercial_caixa_ve(m.caixa, m.cnpj, m.criado_por));', 'set ativo = false where id = p_id;');
select pg_temp.trocar('public.comercial_ia_resumo()', 'from public.comercial_ia_aprendizado a where ativo and exists (select 1 from public.prospeccao_caixa_mensagens m where m.id = a.mensagem_id and public.comercial_caixa_ve(m.caixa, m.cnpj, m.criado_por)) order by', 'from public.comercial_ia_aprendizado where ativo order by');
select pg_temp.trocar('public.prospeccao_radar_minhas(boolean)', '(select q.canal, q.criado_em, public.comercial_toque_texto(q.canal, q.pessoa_id, q.anotacao) as anotacao from public.prospeccao_toques q', '(select canal, criado_em, anotacao from public.prospeccao_toques q');
select pg_temp.trocar('public.prospeccao_trab_fila(text,text,text,integer,boolean)', '(select public.comercial_toque_texto(k.canal, k.pessoa_id, k.anotacao) from public.prospeccao_toques k', '(select k.anotacao from public.prospeccao_toques k');
select pg_temp.trocar('public.prospeccao_trab_pedir_sugestao(text,text,text)', 'tipo <> ''caixa'' and solicitante = v_eu and status in (''pendente'',''lendo'')', 'tipo <> ''caixa'' and status in (''pendente'',''lendo'')');
select pg_temp.trocar('public.prospeccao_trab_conversa(text)', 'where p.cnpj = p_cnpj and p.tipo <> ''caixa'' and p.solicitante = v_eu order by', 'where p.cnpj = p_cnpj and p.tipo <> ''caixa'' order by');
select pg_temp.trocar('public.prospeccao_trab_conversa(text)', '''email'', case when public.comercial_caixa_ve(m.caixa, m.cnpj, m.criado_por) then left(m.de, 120) end, case when public.comercial_caixa_ve(m.caixa, m.cnpj, m.criado_por) then left(coalesce(m.corpo_texto, ''''), 1500)
               when m.direcao = ''entrada'' then ''Respondeu por e-mail na caixa '' || m.caixa || ''. O texto fica só com quem usa essa caixa.'' else ''E-mail enviado pela caixa '' || m.caixa || ''.'' end', '''email'', left(m.de, 120), left(coalesce(m.corpo_texto, ''''), 1500)');
select pg_temp.trocar('public.prospeccao_trab_conversa(text)', 'left(coalesce(public.comercial_toque_texto(tq.canal, tq.pessoa_id, tq.anotacao), tq.resultado), 1000) as texto', 'left(coalesce(tq.anotacao, tq.resultado), 1000) as texto');
select pg_temp.trocar('public.comercial_caixa_rascunho(uuid,uuid,text,text,text,text,jsonb)', 'if not found or not public.comercial_caixa_minha(o.caixa) then', 'if not found or not public.comercial_caixa_ve(o.caixa, o.cnpj, o.criado_por) then');
select pg_temp.trocar('public.comercial_caixa_email_preparar(uuid,uuid,text,text,text,text,text,jsonb)', 'if not found or not public.comercial_caixa_minha(o.caixa) then', 'if not found or not public.comercial_caixa_ve(o.caixa, o.cnpj, o.criado_por) then');
select pg_temp.trocar('public.comercial_caixa_abrir(uuid)', 'and (c.contato = m.contato or (m.cnpj is not null and c.cnpj = m.cnpj)) and public.comercial_caixa_ve(c.caixa, c.cnpj, c.criado_por))', 'and (c.contato = m.contato or (m.cnpj is not null and c.cnpj = m.cnpj)))');
drop function pg_temp.trocar(regprocedure, text, text);
grant execute on function public.prospeccao_robo_fila_base(int, boolean) to authenticated;
do $$ declare r record; begin
  for r in select polname, polrelid::regclass t from pg_policy where polname in ('caixa_de_cada_um','so_pedro_ins','so_pedro_upd','so_pedro_del') loop execute format('drop policy %I on %s', r.polname, r.t); end loop;
end $$;
drop policy if exists prospeccao_anexos_sel on storage.objects;
create policy prospeccao_anexos_sel on storage.objects for select to authenticated using (bucket_id = 'prospeccao-anexos' and public.current_papel() = 'gestor_rbr');
drop policy if exists prospeccao_anexos_ins on storage.objects;
create policy prospeccao_anexos_ins on storage.objects for insert to authenticated with check (bucket_id = 'prospeccao-anexos' and public.current_papel() = 'gestor_rbr');
create or replace function public.comercial_caixa_ve(p_caixa text, p_cnpj text, p_criado_por uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select case public.prospeccao_trab_papel()
    when 'gestor' then true
    when 'vendedor' then p_criado_por is not distinct from public.current_pessoa_id()
      or p_caixa = (select lower(email) from public.pessoas where id = public.current_pessoa_id())
      or exists (select 1 from public.prospeccao_trabalho t where t.cnpj = p_cnpj and t.responsavel_id = public.current_pessoa_id())
    else false end
$$;
revoke execute on function public.comercial_caixa_ve(text, text, uuid) from authenticated;
create or replace function public.prospeccao_trab_caixa_envio() returns uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select c.id from public.prospeccao_caixas c
   where c.ativa and c.parada_motivo is null and c.papel <> 'reserva'
   order by (lower(c.endereco) = (select lower(p.email) from public.pessoas p where p.id = public.current_pessoa_id())) desc nulls last, c.papel
   limit 1;
$$;
create or replace function public.prospeccao_trab_papel() returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select case
    when p.papel::text = 'gestor_rbr' then 'gestor'
    when p.papel::text = 'comercial' then 'vendedor'
  end
  from public.pessoas p
  where p.id = public.current_pessoa_id() and p.deleted_at is null
    and ( public.central_eh_admin()
          or coalesce((select valor #>> '{}' from public.parametros_sistema where chave = 'PROSPECCAO_TRAB_LIBERADA'), 'nao') = 'sim' );
$$;
create or replace function public.prospeccao_trab_acesso() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'papel', public.prospeccao_trab_papel(),
    'em_teste', coalesce((select valor #>> '{}' from public.parametros_sistema where chave = 'PROSPECCAO_TRAB_LIBERADA'), 'nao') <> 'sim');
$$;
drop function public.comercial_caixa_minha(text), public.comercial_caixa_minha(uuid), public.comercial_toque_texto(text, uuid, text);
drop table public.comercial_caixa_pessoas, public.prospeccao_liberados;
notify pgrst, 'reload schema';
commit;
