-- Link do motorista (02/12/2026): página pública por operação (/v/<código>), sem senha.
-- O motorista toca "Cheguei para carregar", "Estou aqui" e manda a foto do canhoto; a foto marca a entrega
-- e libera o botão "Finalizar viagem" (encerramento do MDF-e) no Gestor.
-- STATUS: NÃO APLICADA. Aplicar só com o ok do Pedro.
-- Rollback: supabase/rollback/rollback-20261202-0100-link-motorista.sql
--
-- Segurança:
--  - O navegador do motorista NUNCA lê estas tabelas: tudo passa pela Edge Function link-motorista (chave de serviço).
--  - RLS ligado; só gestor_rbr lê/escreve pelo Gestor. anon não tem acesso nenhum.
--  - Código de 12 caracteres aleatórios (alfabeto de 31, ~59 bits), sem letras que confundem (0/o, 1/l/i).

create or replace function public.gerar_codigo_link_motorista()
returns text
language plpgsql
volatile
set search_path = public
as $$
declare
  alfabeto constant text := '23456789abcdefghjkmnpqrstuvwxyz';
  -- Bytes 0-5 e 10-15 do UUID v4 são 100% aleatórios (os do meio carregam versão/variante).
  u bytea := uuid_send(gen_random_uuid());
  bytes bytea := substring(u from 1 for 6) || substring(u from 11 for 6);
  saida text := '';
  i int;
begin
  for i in 0..11 loop
    saida := saida || substr(alfabeto, (get_byte(bytes, i) % length(alfabeto)) + 1, 1);
  end loop;
  return saida;
end;
$$;
revoke execute on function public.gerar_codigo_link_motorista() from public, anon, authenticated;

create table if not exists public.links_motorista (
  id uuid primary key default gen_random_uuid(),
  operacao_id uuid not null unique references public.operacoes(id) on delete cascade,
  codigo text not null unique default public.gerar_codigo_link_motorista() check (codigo ~ '^[a-z0-9]{12}$'),
  criado_em timestamptz not null default now(),
  criado_por uuid default public.current_pessoa_id(),
  revogado_em timestamptz,
  aberturas integer not null default 0,
  primeira_abertura_em timestamptz,
  ultima_abertura_em timestamptz,
  ultima_lat double precision,
  ultima_lng double precision,
  ultima_precisao_m double precision,
  ultima_localizacao_em timestamptz,
  cheguei_em timestamptz,
  estou_aqui_em timestamptz,
  canhoto_em timestamptz,
  canhoto_path text
);

create table if not exists public.links_motorista_eventos (
  id uuid primary key default gen_random_uuid(),
  link_id uuid not null references public.links_motorista(id) on delete cascade,
  operacao_id uuid not null references public.operacoes(id) on delete cascade,
  tipo text not null check (tipo in ('abriu', 'localizacao', 'cheguei', 'estou_aqui', 'canhoto', 'problema')),
  detalhe text,
  lat double precision,
  lng double precision,
  precisao_m double precision,
  ip text,
  criado_em timestamptz not null default now()
);
create index if not exists links_motorista_eventos_operacao_idx on public.links_motorista_eventos (operacao_id, criado_em desc);

alter table public.links_motorista enable row level security;
alter table public.links_motorista_eventos enable row level security;

drop policy if exists links_motorista_gestor on public.links_motorista;
create policy links_motorista_gestor on public.links_motorista
  for all to authenticated
  using (public.current_papel() = 'gestor_rbr')
  with check (public.current_papel() = 'gestor_rbr');

drop policy if exists links_motorista_eventos_gestor on public.links_motorista_eventos;
create policy links_motorista_eventos_gestor on public.links_motorista_eventos
  for select to authenticated
  using (public.current_papel() = 'gestor_rbr');

revoke all on public.links_motorista, public.links_motorista_eventos from anon;
grant select, insert, update on public.links_motorista to authenticated;
grant select on public.links_motorista_eventos to authenticated;

-- Gestor pede o link da operação: devolve o código existente ou cria um novo. Só gestor_rbr.
create or replace function public.obter_link_motorista(p_operacao_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_codigo text;
begin
  if public.current_papel() is distinct from 'gestor_rbr' then
    raise exception 'Só a RBR pode gerar o link do motorista.';
  end if;
  if not exists (select 1 from operacoes where id = p_operacao_id and deleted_at is null) then
    raise exception 'Operação não encontrada.';
  end if;
  insert into links_motorista (operacao_id) values (p_operacao_id)
    on conflict (operacao_id) do nothing;
  update links_motorista set revogado_em = null where operacao_id = p_operacao_id and revogado_em is not null;
  select codigo into v_codigo from links_motorista where operacao_id = p_operacao_id;
  return v_codigo;
end;
$$;
revoke execute on function public.obter_link_motorista(uuid) from public, anon;
grant execute on function public.obter_link_motorista(uuid) to authenticated;
