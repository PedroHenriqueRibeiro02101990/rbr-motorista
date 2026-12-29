-- Volta a 20261222-1000. As colunas novas guardam so informacao desta entrega (conversa por CNPJ e cartao arrastado).
drop function if exists public.prospeccao_trab_email_preparar(text, text, text, text, text);
drop function if exists public.prospeccao_trab_envio_estado();
drop function if exists public.prospeccao_trab_caixa_envio();
drop index if exists public.prospeccao_conversas_cnpj_idx;
delete from public.parametros_sistema where chave = 'PROSPECCAO_ENVIO_FICHA_LIBERADO';
alter table public.cotacoes drop column if exists em_negociacao_em;
-- prospeccao_trab_conversa volta ao texto da 20261222-0900:
create or replace function public.prospeccao_trab_conversa(p_cnpj text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_papel text := public.prospeccao_trab_papel(); v_eu uuid := public.current_pessoa_id();
  t public.prospeccao_trabalho%rowtype; v_emp uuid; v_msgs jsonb; v_sug jsonb;
begin
  if v_papel is null then raise exception 'Sem permissao.'; end if;
  select * into t from public.prospeccao_trabalho where cnpj = p_cnpj;
  if not found or (t.responsavel_id is distinct from v_eu and v_papel <> 'gestor') then return jsonb_build_object('mensagens', '[]'::jsonb, 'sugestao', null); end if;
  select id into v_emp from public.prospeccao_empresas where cnpj = p_cnpj limit 1;
  select coalesce(jsonb_agg(x order by (x->>'quando') desc), '[]'::jsonb) into v_msgs from (
    select jsonb_build_object('quando', q.quando, 'direcao', q.direcao, 'canal', q.canal, 'de', q.de, 'texto', q.texto) as x from (
      select tq.criado_em as quando, 'nos' as direcao, tq.canal, null::text as de, left(coalesce(tq.anotacao, tq.resultado), 1000) as texto
        from public.prospeccao_toques tq where tq.cnpj = p_cnpj
      union all
      select m.recebido_em, case when m.direcao = 'saida' then 'nos' else 'eles' end, 'email', left(m.de, 120), left(coalesce(m.corpo_texto, ''), 1500)
        from public.prospeccao_caixa_mensagens m where v_emp is not null and m.empresa_id = v_emp and m.pasta in ('entrada','enviados','arquivados')
      order by 1 desc limit 30) q) s;
  -- so a ultima conta: se ela foi dispensada, nao volta uma sugestao antiga no lugar
  select case when p.status = 'dispensada' then null
              else jsonb_build_object('id', p.id, 'status', p.status, 'texto', p.texto, 'motivo', p.motivo, 'criado_em', p.criado_em) end into v_sug
    from public.prospeccao_ia_pedidos p where p.cnpj = p_cnpj order by p.criado_em desc limit 1;
  return jsonb_build_object('mensagens', v_msgs, 'sugestao', v_sug);
end $$;
alter table public.prospeccao_conversas drop column if exists cnpj;
