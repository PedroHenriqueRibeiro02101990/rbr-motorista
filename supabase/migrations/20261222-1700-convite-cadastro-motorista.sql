-- Convite de cadastro do motorista (22/12/2026): a RBR manda um link; o motorista fotografa os documentos, assina e autoriza.
-- Nada vira cadastro sozinho: alguém da equipe confere e confirma no Gestor (mesma tela "Novo cadastro por documentos").
-- Depende de gerar_codigo_link_motorista() (20261202-0100), tentativas_acesso_publico e do bucket privado cadastro-documentos.
-- Rollback: supabase/rollback/rollback-20261222-1700-convite-cadastro-motorista.sql
--
-- Segurança:
--  - O navegador do motorista NUNCA lê estas tabelas: tudo passa pela função convite-cadastro (chave de serviço).
--  - RLS ligado; só gestor, operação e fiscal leem. anon não tem acesso nenhum.
--  - O aceite (nome, CPF, texto, hora, IP, assinatura) só é escrito pela função: a equipe não consegue alterar.

create table if not exists public.cadastro_convites (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique default public.gerar_codigo_link_motorista() check (codigo ~ '^[a-z0-9]{12}$'),
  nome text not null check (length(btrim(nome)) between 2 and 120),
  celular text check (celular is null or celular ~ '^[0-9]{10,13}$'),
  criado_em timestamptz not null default now(),
  criado_por uuid default public.current_pessoa_id(),
  expira_em timestamptz not null default now() + interval '7 days',
  revogado_em timestamptz,
  aberto_em timestamptz,
  pix text check (pix is null or length(pix) <= 140),
  aceite_nome text,
  aceite_cpf text check (aceite_cpf is null or aceite_cpf ~ '^[0-9]{11}$'),
  aceite_versao text,
  aceite_texto text,
  aceite_ip text,
  assinatura_path text,
  concluido_em timestamptz,
  conferido_em timestamptz,
  conferido_por uuid,
  pessoa_id uuid references public.pessoas(id) on delete set null,
  constraint cadastro_convites_aceite_completo check (
    concluido_em is null or (aceite_nome is not null and aceite_cpf is not null and aceite_texto is not null and assinatura_path is not null)
  )
);

create table if not exists public.cadastro_convites_arquivos (
  convite_id uuid not null references public.cadastro_convites(id) on delete cascade,
  tipo text not null check (tipo in ('cnh', 'comprovante_residencia', 'crlv_cavalo', 'crlv_carreta', 'rntrc')),
  path text not null,
  enviado_em timestamptz not null default now(),
  primary key (convite_id, tipo)
);

alter table public.cadastro_convites enable row level security;
alter table public.cadastro_convites_arquivos enable row level security;
revoke all on public.cadastro_convites, public.cadastro_convites_arquivos from anon, authenticated;
grant select on public.cadastro_convites, public.cadastro_convites_arquivos to authenticated;

drop policy if exists cadastro_convites_equipe on public.cadastro_convites;
create policy cadastro_convites_equipe on public.cadastro_convites for select to authenticated
  using ((select public.current_papel())::text in ('gestor_rbr', 'operacao', 'fiscal'));
drop policy if exists cadastro_convites_arquivos_equipe on public.cadastro_convites_arquivos;
create policy cadastro_convites_arquivos_equipe on public.cadastro_convites_arquivos for select to authenticated
  using ((select public.current_papel())::text in ('gestor_rbr', 'operacao', 'fiscal'));

-- Cria o convite. Se já existe um aberto para o mesmo celular, renova e devolve o mesmo link.
create or replace function public.convite_cadastro_criar(p_nome text, p_celular text default null)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_cel text := nullif(regexp_replace(coalesce(p_celular, ''), '\D', '', 'g'), '');
  v_codigo text;
begin
  if current_papel()::text is null or current_papel()::text not in ('gestor_rbr', 'operacao', 'fiscal') then
    raise exception 'Só a equipe da RBR pode enviar o link de cadastro.';
  end if;
  if length(btrim(coalesce(p_nome, ''))) < 2 then raise exception 'Informe o nome do motorista.'; end if;
  if v_cel is not null and v_cel !~ '^[0-9]{10,13}$' then raise exception 'Celular incompleto. Informe com DDD.'; end if;
  if v_cel is not null then
    update cadastro_convites set expira_em = now() + interval '7 days', nome = btrim(p_nome)
      where id = (select id from cadastro_convites where celular = v_cel and concluido_em is null and revogado_em is null order by criado_em desc limit 1)
      returning codigo into v_codigo;
    if v_codigo is not null then return v_codigo; end if;
  end if;
  insert into cadastro_convites (nome, celular) values (btrim(p_nome), v_cel) returning codigo into v_codigo;
  return v_codigo;
end $$;

-- O que a equipe pode fazer com um convite: renovar (mais 7 dias), cancelar ou marcar como cadastrado.
create or replace function public.convite_cadastro_acao(p_convite uuid, p_acao text, p_pessoa uuid default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if current_papel()::text is null or current_papel()::text not in ('gestor_rbr', 'operacao', 'fiscal') then
    raise exception 'Só a equipe da RBR pode mexer no convite.';
  end if;
  if p_acao = 'renovar' then
    update cadastro_convites set expira_em = now() + interval '7 days', revogado_em = null where id = p_convite and concluido_em is null;
  elsif p_acao = 'cancelar' then
    update cadastro_convites set revogado_em = now() where id = p_convite and conferido_em is null;
  elsif p_acao = 'conferido' then
    update cadastro_convites set conferido_em = now(), conferido_por = current_pessoa_id(), pessoa_id = p_pessoa where id = p_convite and concluido_em is not null and conferido_em is null;
  else
    raise exception 'Ação desconhecida.';
  end if;
  if not found then raise exception 'Este convite já mudou. Atualize a tela.'; end if;
end $$;

revoke execute on function public.convite_cadastro_criar(text, text) from public, anon;
revoke execute on function public.convite_cadastro_acao(uuid, text, uuid) from public, anon;
grant execute on function public.convite_cadastro_criar(text, text) to authenticated;
grant execute on function public.convite_cadastro_acao(uuid, text, uuid) to authenticated;
grant all on public.cadastro_convites, public.cadastro_convites_arquivos to service_role;
