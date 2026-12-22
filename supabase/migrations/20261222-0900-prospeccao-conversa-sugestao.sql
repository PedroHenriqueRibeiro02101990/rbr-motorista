-- Prospeccao (Meu dia): conversa da empresa + sugestao de texto pela IA gratuita (FreeLLM no PC, via Agente RBR) - 22/12/2026.
-- NAO APLICADA: mostrar ao Pedro antes. Segue o padrao de leituras_pendentes (20261125-0100): fila fechada (RLS ligada, SEM policy),
-- so funcoes security definer e a edge function (service role) acessam. O PC pode estar desligado: o pedido fica 'pendente' ate o Agente buscar.
-- Nao envia nada, nao mexe em flag, nao altera tabela existente.
create table if not exists public.prospeccao_ia_pedidos (
  id            uuid primary key default gen_random_uuid(),
  cnpj          text not null,
  tipo          text not null default 'resposta' check (tipo in ('resposta','primeiro_contato')),
  instrucao     text,                                   -- pedido livre do vendedor ("mais curto", "pergunte o peso"); max 300
  contexto      jsonb not null default '{}'::jsonb,     -- ultimas mensagens (texto ja cortado) e dados da empresa; sem CPF
  status        text not null default 'pendente' check (status in ('pendente','lendo','ok','erro','dispensada')),
  texto         text,                                   -- sugestao devolvida pelo agente (passa pelos validadores antes de gravar)
  motivo        text,                                   -- por que a IA sugeriu isso (uma frase)
  provedor      text,
  tentativas    int  not null default 0,
  erro          text,
  solicitante   uuid references public.pessoas(id) on delete set null,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists prospeccao_ia_pedidos_status_idx on public.prospeccao_ia_pedidos (status, criado_em);
create index if not exists prospeccao_ia_pedidos_cnpj_idx on public.prospeccao_ia_pedidos (cnpj, criado_em desc);
alter table public.prospeccao_ia_pedidos enable row level security;
revoke all on public.prospeccao_ia_pedidos from anon, authenticated;

-- Conversa da empresa (toques registrados + e-mails da caixa) e a sugestao mais recente. Só o dono da reserva ou o gestor.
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

-- Pede outra sugestao (ou a primeira). Um pedido aberto por empresa; se ja existe pendente, devolve o mesmo.
create or replace function public.prospeccao_trab_pedir_sugestao(p_cnpj text, p_tipo text default 'resposta', p_instrucao text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_papel text := public.prospeccao_trab_papel(); v_eu uuid := public.current_pessoa_id();
  t public.prospeccao_trabalho%rowtype; v_id uuid; v_ctx jsonb;
begin
  if v_papel is null then raise exception 'Sem permissao.'; end if;
  if p_tipo not in ('resposta','primeiro_contato') then raise exception 'Tipo invalido.'; end if;
  select * into t from public.prospeccao_trabalho where cnpj = p_cnpj;
  if not found or (t.responsavel_id is distinct from v_eu and v_papel <> 'gestor') then raise exception 'Pegue a empresa antes de pedir sugestao.'; end if;
  select id into v_id from public.prospeccao_ia_pedidos where cnpj = p_cnpj and status in ('pendente','lendo') limit 1;
  if v_id is not null then return jsonb_build_object('id', v_id, 'status', 'pendente', 'ja_existia', true); end if;
  v_ctx := public.prospeccao_trab_conversa(p_cnpj);
  insert into public.prospeccao_ia_pedidos (cnpj, tipo, instrucao, contexto, solicitante)
    values (p_cnpj, p_tipo, left(nullif(btrim(coalesce(p_instrucao, '')), ''), 300), jsonb_build_object('mensagens', v_ctx->'mensagens'), v_eu)
    returning id into v_id;
  return jsonb_build_object('id', v_id, 'status', 'pendente', 'ja_existia', false);
end $$;

-- Dispensar a sugestao (some da ficha; fica guardada para a IA analista aprender o que foi recusado).
create or replace function public.prospeccao_trab_sugestao_dispensar(p_id uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_papel text := public.prospeccao_trab_papel(); v_eu uuid := public.current_pessoa_id(); r public.prospeccao_ia_pedidos%rowtype;
begin
  if v_papel is null then raise exception 'Sem permissao.'; end if;
  select * into r from public.prospeccao_ia_pedidos where id = p_id;
  if not found or (r.solicitante is distinct from v_eu and v_papel <> 'gestor') then raise exception 'Sem permissao.'; end if;
  update public.prospeccao_ia_pedidos set status = 'dispensada', atualizado_em = now() where id = p_id;
end $$;

revoke all on function public.prospeccao_trab_conversa(text), public.prospeccao_trab_pedir_sugestao(text, text, text), public.prospeccao_trab_sugestao_dispensar(uuid) from public, anon;
grant execute on function public.prospeccao_trab_conversa(text), public.prospeccao_trab_pedir_sugestao(text, text, text), public.prospeccao_trab_sugestao_dispensar(uuid) to authenticated;
