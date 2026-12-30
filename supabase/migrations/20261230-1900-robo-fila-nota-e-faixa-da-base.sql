-- Robô de e-mail: a carga da fila da base passa a gravar a NOTA e a FAIXA (A/B) da base. 30/12/2026.
-- Problema achado na conferência de 30/12: as 205 empresas carregadas ficaram com nota 0 e faixa C (o gatilho de pontuação recalcula a partir de "criterios",
-- que a carga deixa vazio) e o robô só prepara faixa A e B. Esta migration (1) corrige a função da carga para gravar nota e faixa da base e
-- (2) conserta as empresas já carregadas (48 faixa A e 157 faixa B). NÃO liga nada, NÃO cria mensagem.
-- Rollback: supabase/rollback/rollback-20261230-1900-robo-fila-nota-e-faixa-da-base.sql (volta a função; o conserto das empresas não é desfeito: os valores antigos estavam errados).
set local lock_timeout = '8s';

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
  select z.cnpj, z.email, z.pontuacao, z.gigante, z.forte
    from (
      select y.*,
             -- um por dominio, mas a disputa e entre os de PROVA FORTE primeiro: uma empresa de outro CNPJ sem prova no mesmo dominio nao tira a vaga de quem tem prova
             row_number() over (partition by case when public.prospeccao_dominio_publico(y.edom) then y.email else y.edom end
                                order by y.forte desc, y.pontuacao desc nulls last, y.gigante desc, y.cnpj) as rk
        from (
          select x.cnpj, x.email, x.edom, x.pontuacao, x.gigante,
                 (x.site_confianca like 'confirmado%' and x.site_cita_empresa is true and x.site_no_ar is true
                  and (x.host = x.edom or x.host like '%.' || x.edom or x.edom like '%.' || x.host)) as forte
            from (
              select b.cnpj, lower(btrim(b.melhor_email)) as email, b.pontuacao, b.gigante, b.site_confianca, b.site_cita_empresa, b.site_no_ar,
                     split_part(lower(regexp_replace(regexp_replace(coalesce(b.site_encontrado, ''), '^https?://', ''), '^www\.', '')), '/', 1) as host,
                     split_part(lower(btrim(b.melhor_email)), '@', 2) as edom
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
        ) y
    ) z
   where z.rk = 1;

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
  -- O gatilho de pontuação recalcula nota e faixa a partir de "criterios" (vazio na carga) e deixava TODAS as empresas carregadas na faixa C, nota 0:
  -- o robô só prepara faixa A e B e nunca pegaria nenhuma. A nota e a faixa certas são as da base (não dispara o gatilho: ele só olha criterios, funcionarios e penalidade_risco).
  update public.prospeccao_empresas e set pontuacao = coalesce(b.pontuacao, 0), classe = b.classe
    from _fila_robo f join public.prospeccao_base b on b.cnpj = f.cnpj
   where e.cnpj = f.cnpj and e.status = 'qualificado' and e.origem_contato like '%carga do robo 29/12/2026%';
  return jsonb_build_object('simulacao', false, 'entraram', v_n, 'sem_prova_para_conferir', (select count(*) from _cand_robo where not forte), 'amostra', v_prev);
end $$;
revoke all on function public.prospeccao_robo_fila_base(int, boolean) from public, anon;
grant execute on function public.prospeccao_robo_fila_base(int, boolean) to authenticated, service_role;
comment on function public.prospeccao_robo_fila_base(int, boolean) is 'Robô de e-mail: leva empresas da base com e-mail válido para a fila do robô, da maior nota para a menor. p_simular=true (padrão) só mostra quem entraria.';

-- (2) conserta as empresas já carregadas: nota e faixa vêm da base (só as da carga do robô, ainda "qualificado" e sem critérios próprios)
update public.prospeccao_empresas e set pontuacao = coalesce(b.pontuacao, 0), classe = b.classe
  from public.prospeccao_base b
 where b.cnpj = e.cnpj and e.origem_contato like '%carga do robo 29/12/2026%' and e.status = 'qualificado' and e.criterios = '{}'::jsonb and b.classe in ('A', 'B');
