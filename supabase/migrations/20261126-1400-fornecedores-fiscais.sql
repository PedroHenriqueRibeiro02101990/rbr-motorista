-- Fornecedores fiscais (VPO e CIOT/pagamento do frete) escolhidos POR OPERACAO. ADITIVA: tabelas e funcoes novas; nada existente
-- muda e nenhum dado do efrete/NSPEDAGIO e migrado. A Repom entra como mais um fornecedor ao lado deles.
--  * fornecedores_fiscais: cadastro generico (nome, o que atende, ativo, ambiente, adaptador, conta).
--  * operacao_fornecedores: o fornecedor escolhido por operacao e tipo (vpo | ciot_frete); depois de emitido nao troca sem cancelar.
--  * parametros_sistema fornecedor_padrao_vpo / fornecedor_padrao_ciot_frete: padrao global editavel (agora: Repom).
--  * repom_registros_manuais: emissao/pagamento feitos no PORTAL da Repom e registrados aqui (quem, quando, comprovante).
-- Regra dura: VPO nunca pela conta 9520 e CIOT nunca pela 9501 (check em fornecedores_fiscais e nas funcoes).
-- Rollback: supabase/rollback/rollback-20261126-1400-fornecedores-fiscais.sql

create table if not exists public.fornecedores_fiscais (
  id text primary key check (id ~ '^[a-z0-9_]+$'),
  nome text not null,
  atende text[] not null check (atende <@ array['vpo', 'ciot_frete']::text[] and cardinality(atende) > 0),
  ativo boolean not null default true,
  ambiente text not null default 'ambos' check (ambiente in ('qa', 'prd', 'ambos')),
  adaptador text not null check (adaptador in ('nspedagio', 'efrete', 'repom_vpr', 'repom_frete')),
  conta text,
  created_at timestamptz not null default now(),
  constraint ff_conta_so_do_tipo check (
    (adaptador = 'repom_vpr' and conta = '9501' and atende = array['vpo']::text[])
    or (adaptador = 'repom_frete' and conta = '9520' and atende = array['ciot_frete']::text[])
    or (adaptador in ('nspedagio', 'efrete') and conta is null)
  )
);
insert into public.fornecedores_fiscais (id, nome, atende, adaptador, conta) values
  ('nspedagio', 'NSPEDAGIO', array['vpo'], 'nspedagio', null),
  ('efrete', 'efrete (NSTech)', array['ciot_frete'], 'efrete', null),
  ('repom_9501', 'Repom 9501 (vale-pedágio)', array['vpo'], 'repom_vpr', '9501'),
  ('repom_9520', 'Repom 9520 (frete e CIOT)', array['ciot_frete'], 'repom_frete', '9520')
on conflict (id) do nothing;

create table if not exists public.operacao_fornecedores (
  id uuid primary key default gen_random_uuid(),
  operacao_id uuid not null references public.operacoes(id) on delete cascade,
  tipo text not null check (tipo in ('vpo', 'ciot_frete')),
  fornecedor_id text not null references public.fornecedores_fiscais(id),
  escolhido_por uuid,
  escolhido_em timestamptz not null default now(),
  unique (operacao_id, tipo)
);

create table if not exists public.repom_registros_manuais (
  id uuid primary key default gen_random_uuid(),
  operacao_id uuid not null references public.operacoes(id) on delete cascade,
  tipo text not null check (tipo in ('vpo', 'ciot', 'pagamento')),
  idvpo text check (idvpo is null or idvpo ~ '^[0-9]{20}$'),
  codigo_viagem text,
  valor numeric(14,2) check (valor is null or valor >= 0),
  ciot text check (ciot is null or ciot ~ '^[0-9]{16}$'),
  data_pagamento date,
  comprovante_path text,
  registrado_por uuid,
  registrado_em timestamptz not null default now()
);
create index if not exists repom_registros_manuais_op_idx on public.repom_registros_manuais (operacao_id, registrado_em desc);

alter table public.fornecedores_fiscais enable row level security;
alter table public.operacao_fornecedores enable row level security;
alter table public.repom_registros_manuais enable row level security;
drop policy if exists ff_le on public.fornecedores_fiscais;
create policy ff_le on public.fornecedores_fiscais for select using (public.current_papel() in ('gestor_rbr', 'fiscal'));
drop policy if exists of_le on public.operacao_fornecedores;
create policy of_le on public.operacao_fornecedores for select using (public.current_papel() in ('gestor_rbr', 'fiscal'));
drop policy if exists rrm_le on public.repom_registros_manuais;
create policy rrm_le on public.repom_registros_manuais for select using (public.current_papel() in ('gestor_rbr', 'fiscal'));
-- escrita: so pelas funcoes abaixo (security definer)

-- bucket privado para o PDF do comprovante do portal
insert into storage.buckets (id, name, public) values ('repom-comprovantes', 'repom-comprovantes', false) on conflict (id) do nothing;
drop policy if exists repom_comprovantes_fiscal on storage.objects;
create policy repom_comprovantes_fiscal on storage.objects for all
  using (bucket_id = 'repom-comprovantes' and public.current_papel() in ('gestor_rbr', 'fiscal'))
  with check (bucket_id = 'repom-comprovantes' and public.current_papel() in ('gestor_rbr', 'fiscal'));

insert into public.parametros_sistema (chave, valor, descricao) values
  ('fornecedor_padrao_vpo', '"repom_9501"'::jsonb, 'Fornecedor padrao do vale-pedagio nas operacoes novas (editavel pelo gestor/fiscal; a escolha por operacao vale mais).'),
  ('fornecedor_padrao_ciot_frete', '"repom_9520"'::jsonb, 'Fornecedor padrao do CIOT e do pagamento do frete nas operacoes novas (editavel; a escolha por operacao vale mais).')
on conflict (chave) do nothing;

create or replace function public.fornecedor_fiscal_gate() returns uuid language plpgsql stable security definer set search_path = public as $$
begin
  if public.current_papel() not in ('gestor_rbr', 'fiscal') then raise exception 'Só o gestor ou o Fiscal escolhe o fornecedor.'; end if;
  return public.current_pessoa_id();
end $$;

-- Escolhe (ou troca) o fornecedor de UMA operacao. Depois de emitido, nao troca sem cancelar antes.
create or replace function public.escolher_fornecedor_fiscal(p_operacao uuid, p_tipo text, p_fornecedor text)
returns text language plpgsql security definer set search_path = public as $$
declare v_pessoa uuid := public.fornecedor_fiscal_gate(); v_f record; v_atual text; v_emitido boolean; v_v record;
begin
  select * into v_f from public.fornecedores_fiscais where id = p_fornecedor and ativo;
  if not found then raise exception 'Fornecedor inexistente ou inativo.'; end if;
  if p_tipo not in ('vpo', 'ciot_frete') or not (p_tipo = any (v_f.atende)) then raise exception 'Este fornecedor não atende %.', p_tipo; end if;
  select fornecedor_id into v_atual from public.operacao_fornecedores where operacao_id = p_operacao and tipo = p_tipo;
  select * into v_v from public.operacao_ciot_vpo where operacao_id = p_operacao;
  v_emitido := found and ((p_tipo = 'vpo' and coalesce(v_v.vpo_idvpo, '') <> '')
                          or (p_tipo = 'ciot_frete' and coalesce(v_v.ciot, '') <> '' and v_v.ciot_status <> 'cancelado'));
  if v_emitido and coalesce(v_atual, '') <> p_fornecedor then
    raise exception 'Já emitido por outro fornecedor. Cancele antes de trocar.';
  end if;
  insert into public.operacao_fornecedores (operacao_id, tipo, fornecedor_id, escolhido_por) values (p_operacao, p_tipo, p_fornecedor, v_pessoa)
  on conflict (operacao_id, tipo) do update set fornecedor_id = excluded.fornecedor_id, escolhido_por = excluded.escolhido_por, escolhido_em = now();
  insert into public.auditoria_log (pessoa_id_ator, papel, acao, entidade, entidade_id, dado_antes, dado_depois)
  values (v_pessoa, public.current_papel()::text, 'fornecedor_fiscal_escolhido', 'operacoes', p_operacao,
          jsonb_build_object('tipo', p_tipo, 'fornecedor', v_atual), jsonb_build_object('tipo', p_tipo, 'fornecedor', p_fornecedor));
  return p_fornecedor;
end $$;

-- Fornecedor valido da operacao: o escolhido, senao o padrao global, senao null (cai nos cartoes antigos).
create or replace function public.fornecedor_efetivo(p_operacao uuid, p_tipo text)
returns text language sql stable security definer set search_path = public as $$
  select coalesce(
    (select o.fornecedor_id from public.operacao_fornecedores o join public.fornecedores_fiscais f on f.id = o.fornecedor_id
      where o.operacao_id = p_operacao and o.tipo = p_tipo),
    (select f.id from public.parametros_sistema p join public.fornecedores_fiscais f on f.id = trim(both '"' from p.valor::text) and f.ativo
      where p.chave = 'fornecedor_padrao_' || p_tipo and p_tipo = any (f.atende))
  );
$$;

create or replace function public.definir_fornecedor_padrao(p_tipo text, p_fornecedor text)
returns text language plpgsql security definer set search_path = public as $$
declare v_pessoa uuid := public.fornecedor_fiscal_gate(); v_f record; v_antes jsonb;
begin
  select * into v_f from public.fornecedores_fiscais where id = p_fornecedor and ativo;
  if not found or p_tipo not in ('vpo', 'ciot_frete') or not (p_tipo = any (v_f.atende)) then raise exception 'Fornecedor inválido para %.', p_tipo; end if;
  select valor into v_antes from public.parametros_sistema where chave = 'fornecedor_padrao_' || p_tipo;
  insert into public.parametros_sistema (chave, valor) values ('fornecedor_padrao_' || p_tipo, to_jsonb(p_fornecedor))
  on conflict (chave) do update set valor = excluded.valor, updated_at = now();
  insert into public.auditoria_log (pessoa_id_ator, papel, acao, entidade, dado_antes, dado_depois)
  values (v_pessoa, public.current_papel()::text, 'fornecedor_padrao_alterado', 'parametros_sistema', jsonb_build_object('tipo', p_tipo, 'fornecedor', v_antes), jsonb_build_object('tipo', p_tipo, 'fornecedor', p_fornecedor));
  return p_fornecedor;
end $$;

-- Registro do que foi feito no PORTAL da Repom (a API nao baixa PDF). Alimenta o MDF-e como a emissao pela API:
--   vpo: IDVPO (20 digitos) + codigo da viagem + valor  -> operacao_ciot_vpo.vpo_idvpo / vpo_valor
--   ciot: 16 digitos -> operacao_ciot_vpo.ciot (12) + ciot_verificador (4), ciot_origem 'rbr_repom'
--   pagamento: data, valor e comprovante (so registro; nao chama a API)
create or replace function public.registrar_emissao_manual_repom(
  p_operacao uuid, p_tipo text, p_idvpo text default null, p_codigo_viagem text default null, p_valor numeric default null,
  p_ciot text default null, p_comprovante_path text default null, p_data_pagamento date default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_pessoa uuid := public.fornecedor_fiscal_gate(); v_id uuid; v_ciot text := regexp_replace(coalesce(p_ciot, ''), '\D', '', 'g'); v_idvpo text := regexp_replace(coalesce(p_idvpo, ''), '\D', '', 'g');
begin
  if p_tipo not in ('vpo', 'ciot', 'pagamento') then raise exception 'Tipo de registro inválido.'; end if;
  if p_tipo = 'vpo' and (v_idvpo !~ '^[0-9]{20}$' or coalesce(trim(p_codigo_viagem), '') = '' or p_valor is null or p_valor < 0) then raise exception 'Informe IDVPO (20 dígitos), código da viagem e valor.'; end if;
  if p_tipo = 'ciot' and v_ciot !~ '^[0-9]{16}$' then raise exception 'O CIOT tem 16 dígitos (12 + 4 do verificador).'; end if;
  if p_tipo = 'pagamento' and (p_data_pagamento is null or p_valor is null or p_valor < 0 or coalesce(p_comprovante_path, '') = '') then raise exception 'Informe data, valor e anexe o comprovante do pagamento.'; end if;
  if p_tipo in ('vpo', 'ciot') and coalesce(p_comprovante_path, '') = '' then raise exception 'Anexe o PDF do comprovante do portal da Repom.'; end if;
  if not exists (select 1 from public.operacoes where id = p_operacao) then raise exception 'Operação não encontrada.'; end if;

  if p_tipo in ('vpo', 'ciot') then
    insert into public.operacao_ciot_vpo (operacao_id, origem) values (p_operacao, 'manual') on conflict (operacao_id) do nothing;
    if p_tipo = 'vpo' then
      update public.operacao_ciot_vpo set vpo_idvpo = v_idvpo, vpo_valor = p_valor, updated_at = now() where operacao_id = p_operacao;
    else
      update public.operacao_ciot_vpo set ciot = left(v_ciot, 12), ciot_verificador = right(v_ciot, 4), ciot_status = 'emitido', ciot_origem = 'rbr_repom', ciot_emitido_em = now(), updated_at = now() where operacao_id = p_operacao;
    end if;
  end if;
  insert into public.repom_registros_manuais (operacao_id, tipo, idvpo, codigo_viagem, valor, ciot, data_pagamento, comprovante_path, registrado_por)
  values (p_operacao, p_tipo, nullif(v_idvpo, ''), nullif(trim(coalesce(p_codigo_viagem, '')), ''), p_valor, nullif(v_ciot, ''), p_data_pagamento, p_comprovante_path, v_pessoa)
  returning id into v_id;
  insert into public.eventos_fiscais_operacao (operacao_id, tipo_documento, evento, origem, sucesso, mensagem, ator_id, requisicao)
  values (p_operacao, case p_tipo when 'ciot' then 'ciot' when 'vpo' then 'vpo' else 'pagamento' end, 'registro_manual_portal_repom', 'manual_repom', true,
          'Registrado a partir do portal da Repom (' || p_tipo || ')', v_pessoa, jsonb_build_object('registro_id', v_id, 'tipo', p_tipo, 'valor', p_valor));
  insert into public.auditoria_log (pessoa_id_ator, papel, acao, entidade, entidade_id, dado_depois)
  values (v_pessoa, public.current_papel()::text, 'repom_registro_manual_' || p_tipo, 'operacoes', p_operacao, jsonb_build_object('registro_id', v_id, 'tipo', p_tipo, 'valor', p_valor));
  return v_id;
end $$;

revoke all on function public.fornecedor_fiscal_gate() from public, anon;
revoke all on function public.escolher_fornecedor_fiscal(uuid, text, text) from public, anon;
revoke all on function public.fornecedor_efetivo(uuid, text) from public, anon;
revoke all on function public.definir_fornecedor_padrao(text, text) from public, anon;
revoke all on function public.registrar_emissao_manual_repom(uuid, text, text, text, numeric, text, text, date) from public, anon;
grant execute on function public.escolher_fornecedor_fiscal(uuid, text, text) to authenticated;
grant execute on function public.fornecedor_efetivo(uuid, text) to authenticated;
grant execute on function public.definir_fornecedor_padrao(text, text) to authenticated;
grant execute on function public.registrar_emissao_manual_repom(uuid, text, text, text, numeric, text, text, date) to authenticated;
