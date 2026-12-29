-- Fila do robô de e-mail: entrada das empresas da base (prospeccao_base) com e-mail verificado "valido", da maior nota para a menor. 29/12/2026.
-- STATUS: NAO APLICADA. Só cria a função; NÃO carrega ninguém sozinha (carga só quando alguém chama prospeccao_robo_fila_base).
-- As empresas entram como "qualificado": o robô só cria o RASCUNHO do 1º e-mail (com aprovação obrigatória ligada, hoje "sim") e nada sai sem
-- PROSPECCAO_ENVIO_LIBERADO. Repetível: empresa que já está na lista do robô (cnpj único) nunca entra duas vezes.
-- Rollback: supabase/rollback/rollback-20261229-1100-robo-fila-da-base.sql (não apaga empresas já carregadas).
set local lock_timeout = '8s';

-- Domínio de e-mail público (gmail, hotmail, uol...): NUNCA conta como "a mesma empresa". Mesma lista que a trava de prospeccao_bloqueio.
create or replace function public.prospeccao_dominio_publico(p_dominio text) returns boolean language sql immutable as $$
  select lower(coalesce(p_dominio, '')) = any (array['gmail.com','gmail.com.br','hotmail.com','hotmail.com.br','outlook.com','outlook.com.br','live.com','live.com.br','msn.com','yahoo.com','yahoo.com.br','uol.com.br','bol.com.br','terra.com.br','ig.com.br','icloud.com','globo.com','protonmail.com']);
$$;
revoke all on function public.prospeccao_dominio_publico(text) from public, anon;
grant execute on function public.prospeccao_dominio_publico(text) to authenticated, service_role;

create or replace function public.prospeccao_robo_fila_base(p_limite int default 30, p_simular boolean default true) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_limite int := least(greatest(coalesce(p_limite, 30), 1), 200);
  v_n int := 0; v_prev jsonb;
begin
  -- só o banco (service_role, ou uma migration/SQL rodada como postgres) ou o gestor
  if coalesce(auth.role(), '') <> 'service_role' and session_user not in ('postgres', 'supabase_admin') and coalesce(public.current_papel()::text, '') <> 'gestor_rbr' then
    raise exception 'Sem permissão.';
  end if;

  create temporary table if not exists _fila_robo (cnpj text primary key, email text, ord int) on commit drop;
  create temporary table if not exists _cand_robo (cnpj text primary key, email text, pontuacao int, gigante boolean, forte boolean) on commit drop;
  truncate _fila_robo; truncate _cand_robo;
  -- OBS: email_contador e cnpjs_no_dominio descrevem o e-mail da RECEITA (email_receita), não o "melhor e-mail" achado no site; por isso
  -- o contador só exclui quando o melhor e-mail É o da Receita. Domínio repetido: fica UMA empresa por domínio (a de maior nota) e domínio que já está na lista do robô sai.
  -- PROVA de que o e-mail é da empresa (um site de outra firma pode ter e-mail "válido" que não é dela): só entra na carga quem tem a prova FORTE =
  --   site confirmado (confirmado_site / confirmado_registro / confirmado_receita) E o domínio do e-mail é o do site. O resto fica FORA, para conferência (contado no retorno).
  insert into _cand_robo (cnpj, email, pontuacao, gigante, forte)
  select x.cnpj, x.email, x.pontuacao, x.gigante,
         (x.site_confianca like 'confirmado%' and x.site_cita_empresa is true and x.site_no_ar is true
          and (x.host = x.edom or x.host like '%.' || x.edom or x.edom like '%.' || x.host))
    from (
      select b.cnpj, lower(btrim(b.melhor_email)) as email, b.pontuacao, b.gigante, b.site_confianca, b.site_cita_empresa, b.site_no_ar,
             split_part(lower(regexp_replace(regexp_replace(coalesce(b.site_encontrado, ''), '^https?://', ''), '^www\.', '')), '/', 1) as host,
             split_part(lower(btrim(b.melhor_email)), '@', 2) as edom,
             row_number() over (partition by case when public.prospeccao_dominio_publico(split_part(lower(btrim(b.melhor_email)), '@', 2)) then lower(btrim(b.melhor_email)) else split_part(lower(btrim(b.melhor_email)), '@', 2) end
                                order by b.pontuacao desc nulls last, b.gigante desc, b.cnpj) as rk
        from public.prospeccao_base b
       where b.email_verificado = 'valido'
         and nullif(btrim(coalesce(b.melhor_email, '')), '') is not null
         and b.classe in ('A', 'B')                                   -- o robô só aborda A e B
         and b.segmento_rbr in ('alimentos','bebidas','plasticos','metalurgia','maquinas','estruturas_galpoes','eventos_shows','papel_embalagens','atacadistas','autopecas','moveis_colchoes','eletro_eletronicos','locacao_maquinas','maquinas_agricolas','reciclagem_sucata','pneus_borracha','ceramica','cimento')
         and b.restricao is null
         and not (coalesce(b.email_contador, false) and lower(btrim(b.melhor_email)) = lower(btrim(coalesce(b.email_receita, ''))))
         and b.melhor_email_mx is not false
         and not exists (select 1 from public.prospeccao_empresas e where e.cnpj = b.cnpj)
         and not exists (select 1 from public.prospeccao_contatos c where lower(c.email) = lower(btrim(b.melhor_email))
                           or (split_part(lower(c.email), '@', 2) = split_part(lower(btrim(b.melhor_email)), '@', 2) and not public.prospeccao_dominio_publico(split_part(lower(c.email), '@', 2))))
         and not exists (select 1 from public.prospeccao_trabalho t where t.cnpj = b.cnpj)               -- já com vendedor
         and not exists (select 1 from public.prospeccao_toques q where q.cnpj = b.cnpj and q.canal <> 'nota' and q.resultado <> 'anotacao')
         and not exists (select 1 from public.prospeccao_nao_contatar n where (n.tipo = 'cnpj' and n.valor = b.cnpj) or (n.tipo = 'email' and n.valor = lower(btrim(b.melhor_email))))
         and not exists (select 1 from public.prospeccao_bloqueio bl where (bl.tipo = 'email' and bl.valor = lower(btrim(b.melhor_email))) or (bl.tipo = 'dominio' and bl.valor = split_part(lower(btrim(b.melhor_email)), '@', 2)))
         and not exists (select 1 from public.clientes c where c.deleted_at is null and regexp_replace(coalesce(c.cnpj, ''), '\D', '', 'g') = b.cnpj)   -- cliente atual
    ) x
   where x.rk = 1;

  insert into _fila_robo (cnpj, email, ord)
  select c.cnpj, c.email, row_number() over (order by c.pontuacao desc nulls last, c.gigante desc, c.cnpj)
    from _cand_robo c where c.forte
   order by c.pontuacao desc nulls last, c.gigante desc, c.cnpj limit v_limite;

  select coalesce(jsonb_agg(jsonb_build_object('ord', f.ord, 'nota', b.pontuacao, 'classe', b.classe, 'segmento', b.segmento_rbr, 'cidade', b.municipio, 'email', regexp_replace(f.email, '^(.).*@', '\1***@')) order by f.ord), '[]'::jsonb)
    into v_prev from _fila_robo f join public.prospeccao_base b on b.cnpj = f.cnpj;
  if p_simular then
    return jsonb_build_object('simulacao', true, 'entrariam', (select count(*) from _fila_robo), 'com_prova_total', (select count(*) from _cand_robo where forte),
      'sem_prova_para_conferir', (select count(*) from _cand_robo where not forte), 'amostra', v_prev);
  end if;

  with ins as (
    insert into public.prospeccao_empresas (razao_social, nome_fantasia, cnpj, cnae, segmento, cidade, uf, site, telefone, veiculo_provavel, criterios, pontuacao, classe, penalidade_risco, status, origem_contato)
    select b.razao_social, b.nome_fantasia, b.cnpj, b.cnae_principal, b.segmento_rbr, b.municipio, b.uf, b.site_encontrado, nullif(btrim(coalesce(b.telefone1, '')), ''),
           (select t from unnest(string_to_array(coalesce(b.veiculo_provavel, ''), '/')) t where t in ('bau','sider','graneleiro','prancha','munck') limit 1),
           '{}'::jsonb, coalesce(b.pontuacao, 0), b.classe, false, 'qualificado', 'base Receita, e-mail valido (carga do robo 29/12/2026)'
      from _fila_robo f join public.prospeccao_base b on b.cnpj = f.cnpj
     order by f.ord
    returning id, cnpj
  )
  insert into public.prospeccao_contatos (empresa_id, nome, email, tipo_email, validacao_status, validado_em, origem_contato)
  select i.id, null, f.email,
         case when split_part(f.email, '@', 1) ~ '^(contato|comercial|vendas|atendimento|sac|info|financeiro|compras|logistica|expedicao|faleconosco|administrativo|adm|marketing|contact|sales)\d*$' then 'generico' else 'pessoal' end,
         'verificado', now(), 'base Receita; QEV/Verifalia: valido'
    from ins i join _fila_robo f on f.cnpj = i.cnpj;
  get diagnostics v_n = row_count;
  return jsonb_build_object('simulacao', false, 'entraram', v_n, 'sem_prova_para_conferir', (select count(*) from _cand_robo where not forte), 'amostra', v_prev);
end $$;
revoke all on function public.prospeccao_robo_fila_base(int, boolean) from public, anon;
grant execute on function public.prospeccao_robo_fila_base(int, boolean) to authenticated, service_role;
comment on function public.prospeccao_robo_fila_base(int, boolean) is 'Robô de e-mail: leva empresas da base com e-mail válido para a fila do robô, da maior nota para a menor. p_simular=true (padrão) só mostra quem entraria.';
