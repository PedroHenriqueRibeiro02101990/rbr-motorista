-- Conversas e ficha da Prospecção: a tela passa a saber se alguém atende a fila da IA (prospeccao_ia_pedidos).
-- Só acrescenta 'ia_ligada' à resposta de prospeccao_trab_envio_estado; não mexe em chave, dado nem permissão.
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
    -- alguém atende a fila da IA? Por tipo de pedido, porque a IA pode escrever o primeiro contato e não ler conversa de cliente.
    -- Sim se respondeu nos últimos 10 minutos, ou se já respondeu alguma vez e nenhum pedido está parado há mais de 2 minutos.
    -- Não é chave: a tela volta sozinha a oferecer a IA quando a fila andar.
    'ia_ligada', (select jsonb_object_agg(t.tipo,
        exists (select 1 from public.prospeccao_ia_pedidos p where p.tipo = t.tipo and p.status in ('ok','erro','lendo') and p.atualizado_em > now() - interval '10 minutes')
        or (exists (select 1 from public.prospeccao_ia_pedidos p where p.tipo = t.tipo and p.status in ('ok','erro'))
            and not exists (select 1 from public.prospeccao_ia_pedidos p where p.tipo = t.tipo and p.status = 'pendente' and p.atualizado_em < now() - interval '2 minutes')))
      from unnest(array['caixa','resposta','primeiro_contato']) as t(tipo)),
    'tem_senha', c.id is not null and public.prospeccao_segredo(c.segredo_senha) is not null);
end $$;
