-- Primeiro contato sem IA: colecao de textos por familia de ramo, editavel no banco, e registro de cada uso (30/12/2026).
-- 1) prospeccao_textos_primeiro_contato: uma linha por variacao ({saudacao}, {empresa}, {cidade}). So o Pedro salva (RPC). Nasce vazia: os textos vem depois da aprovacao dele.
-- 2) prospeccao_textos_usos: qual variacao foi usada, texto gerado x enviado (mudou), e se a empresa respondeu. Gatilhos so fora do modo teste e so no primeiro contato.
-- Nada aqui envia e-mail nem liga IA.
begin;
create table if not exists public.prospeccao_textos_primeiro_contato (
  id text primary key check (id ~ '^[a-z0-9_]{3,40}$'),
  familia text not null,
  texto text not null check (char_length(texto) between 80 and 900),
  ativa boolean not null default true,
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid
);
alter table public.prospeccao_textos_primeiro_contato enable row level security;
drop policy if exists textos_pc_leitura on public.prospeccao_textos_primeiro_contato;
create policy textos_pc_leitura on public.prospeccao_textos_primeiro_contato for select to authenticated using (public.prospeccao_trab_papel() is not null);
revoke all on public.prospeccao_textos_primeiro_contato from public, anon;
grant select on public.prospeccao_textos_primeiro_contato to authenticated;

create table if not exists public.prospeccao_textos_usos (
  id uuid primary key default gen_random_uuid(),
  cnpj text not null,
  variacao_id text not null,
  familia text not null,
  texto_gerado text not null,
  texto_enviado text,
  mudou boolean,
  enviado_em timestamptz,
  respondeu boolean not null default false,
  respondeu_em timestamptz,
  criado_em timestamptz not null default now()
);
create index if not exists prospeccao_textos_usos_cnpj_idx on public.prospeccao_textos_usos (cnpj, criado_em desc);
alter table public.prospeccao_textos_usos enable row level security;
drop policy if exists textos_usos_leitura on public.prospeccao_textos_usos;
create policy textos_usos_leitura on public.prospeccao_textos_usos for select to authenticated using (public.prospeccao_trab_papel() is not null);
revoke all on public.prospeccao_textos_usos from public, anon;
grant select on public.prospeccao_textos_usos to authenticated;

create or replace function public.prospeccao_texto_salvar(p_id text, p_familia text, p_texto text, p_ativa boolean default true) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if public.current_papel()::text <> 'gestor_rbr' or not exists (select 1 from public.comercial_caixa_pessoas l join public.prospeccao_caixas c on c.id = l.caixa_id where l.pessoa_id = public.current_pessoa_id() and c.endereco = 'pedro@rbrcargo.com.br') then raise exception 'So o Pedro edita os textos.'; end if;
  if coalesce(p_familia, '') !~ '^[a-z_]{3,30}$' then raise exception 'Familia invalida.'; end if;
  if p_texto ~ '\{(?!saudacao\}|abertura\}|empresa\}|cidade\}|produto\}|cta\})[^}]*\}' then raise exception 'Marcador desconhecido: so {saudacao}, {abertura}, {empresa}, {cidade}, {produto} e {cta}.'; end if;
  if p_texto !~ '\{saudacao\}' or p_texto !~ '\{abertura\}' or p_texto !~ '\{cta\}' or p_texto !~ '\?' then raise exception 'O texto precisa de {saudacao}, {abertura}, {cta} e de uma pergunta.'; end if;
  if p_texto ~* '(já|ja) (atendemos|trabalhamos com (a |o )?(voc|sua|seu))|origem, destino|time comercial|agenciador|pre[cç]o|margem' then raise exception 'Texto fora do Guia (preco, dados de cotacao ou "ja atendemos").'; end if;
  insert into public.prospeccao_textos_primeiro_contato (id, familia, texto, ativa, atualizado_por) values (p_id, p_familia, btrim(p_texto), coalesce(p_ativa, true), public.current_pessoa_id())
  on conflict (id) do update set familia = excluded.familia, texto = excluded.texto, ativa = excluded.ativa, atualizado_em = now(), atualizado_por = excluded.atualizado_por;
end $$;
revoke all on function public.prospeccao_texto_salvar(text, text, text, boolean) from public, anon;
grant execute on function public.prospeccao_texto_salvar(text, text, text, boolean) to authenticated;

-- A tela/funcao registra o texto gerado para a empresa (um aberto por empresa: o novo substitui o anterior ainda nao enviado).
create or replace function public.prospeccao_texto_registrar(p_cnpj text, p_variacao_id text, p_familia text, p_texto text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  if public.prospeccao_trab_papel() is null then raise exception 'Sem permissão.'; end if;
  delete from public.prospeccao_textos_usos where cnpj = p_cnpj and enviado_em is null;
  insert into public.prospeccao_textos_usos (cnpj, variacao_id, familia, texto_gerado) values (p_cnpj, p_variacao_id, p_familia, p_texto) returning id into v_id;
  return v_id;
end $$;
revoke all on function public.prospeccao_texto_registrar(text, text, text, text) from public, anon;
grant execute on function public.prospeccao_texto_registrar(text, text, text, text) to authenticated;

-- Quantas vezes cada variacao ja saiu (para escolher a menos usada).
create or replace function public.prospeccao_texto_contagem() returns table (variacao_id text, usos bigint)
language sql stable security definer set search_path = public, pg_temp as $$
  select u.variacao_id, count(*) from public.prospeccao_textos_usos u where public.prospeccao_trab_papel() is not null group by 1 $$;
revoke all on function public.prospeccao_texto_contagem() from public, anon;
grant execute on function public.prospeccao_texto_contagem() to authenticated;

-- E-mail sai de verdade (fora do modo teste): grava o texto enviado e se mudou. Cliente responde: marca "respondeu". Nunca derruba o envio.
create or replace function public.prospeccao_textos_usos_atualizar() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_cnpj text; v_env text;
begin
  if coalesce((select valor #>> '{}' from public.parametros_sistema where chave = 'PROSPECCAO_MODO_TESTE_PESSOA'), 'sim') <> 'nao' then return new; end if;
  select k.cnpj into v_cnpj from public.prospeccao_conversas k where k.id = new.conversa_id;
  if v_cnpj is null then return new; end if;
  if new.direcao = 'saida' and new.status_envio = 'enviado' and old.status_envio is distinct from 'enviado' then
    v_env := btrim(coalesce(new.corpo_texto, ''));
    update public.prospeccao_textos_usos u set texto_enviado = v_env, enviado_em = now(),
      mudou = regexp_replace(btrim(u.texto_gerado), '\s+', ' ', 'g') is distinct from regexp_replace(v_env, '\s+', ' ', 'g')
     where u.id = (select x.id from public.prospeccao_textos_usos x where x.cnpj = v_cnpj and x.enviado_em is null and x.criado_em > now() - interval '7 days' order by x.criado_em desc limit 1);
  end if;
  return new;
exception when others then
  return new;
end $$;
revoke all on function public.prospeccao_textos_usos_atualizar() from public, anon, authenticated;
drop trigger if exists prospeccao_textos_usos_atualizar on public.prospeccao_emails;
create trigger prospeccao_textos_usos_atualizar after update of status_envio on public.prospeccao_emails
  for each row execute function public.prospeccao_textos_usos_atualizar();

create or replace function public.prospeccao_textos_usos_resposta() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_cnpj text;
begin
  if new.direcao is distinct from 'entrada' then return new; end if;
  select k.cnpj into v_cnpj from public.prospeccao_conversas k where k.id = new.conversa_id;
  update public.prospeccao_textos_usos set respondeu = true, respondeu_em = now() where cnpj = v_cnpj and enviado_em is not null and not respondeu;
  return new;
exception when others then
  return new;
end $$;
revoke all on function public.prospeccao_textos_usos_resposta() from public, anon, authenticated;
drop trigger if exists prospeccao_textos_usos_resposta on public.prospeccao_emails;
create trigger prospeccao_textos_usos_resposta after insert on public.prospeccao_emails
  for each row execute function public.prospeccao_textos_usos_resposta();
commit;
