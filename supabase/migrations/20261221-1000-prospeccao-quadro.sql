-- Quadro único do Comercial (21/12/2026): colunas Prospecção e Em conversa. ADITIVA: só cria UMA função nova.
-- Depende de 20261219-1100-prospeccao-trabalho-comercial (já aplicada em 21/12).
-- Rollback: supabase/rollback/rollback-20261221-1000-prospeccao-quadro.sql
-- STATUS: NAO APLICADA. Avisar o Pedro antes de aplicar. A flag PROSPECCAO_TRAB_LIBERADA continua "nao".
set local lock_timeout = '8s';

-- Empresas em trabalho para o Quadro: vendedor vê só as dele; gestor vê todas. Sem acesso (ou flag "nao" e não é o Pedro) = lista vazia.
create or replace function public.prospeccao_trab_quadro() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_papel text := public.prospeccao_trab_papel(); v_eu uuid := public.current_pessoa_id();
begin
  if v_papel is null then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'cnpj', b.cnpj, 'empresa', coalesce(nullif(btrim(b.nome_fantasia), ''), b.razao_social), 'municipio', b.municipio, 'uf', b.uf,
             'nota', b.pontuacao, 'status', t.status, 'retornar_em', t.retornar_em, 'atualizado_em', t.atualizado_em,
             'responsavel_id', t.responsavel_id, 'responsavel_nome', pe.nome) order by t.atualizado_em desc)
      from public.prospeccao_trabalho t
      join public.prospeccao_base b on b.cnpj = t.cnpj
      left join public.pessoas pe on pe.id = t.responsavel_id
     where t.status in ('reservada','ligar_depois','atendeu') and (v_papel = 'gestor' or t.responsavel_id = v_eu)
  ), '[]'::jsonb);
end $$;
revoke all on function public.prospeccao_trab_quadro() from public, anon;
grant execute on function public.prospeccao_trab_quadro() to authenticated;
