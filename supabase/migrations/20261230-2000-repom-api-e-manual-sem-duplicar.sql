-- Repom: CIOT e vale-pedágio pela API OU à mão, sem duplicar.
-- Rollback: supabase/rollback/rollback-20261230-2000-repom-api-e-manual-sem-duplicar.sql
-- 1) Retorno tardio da API (service_role) NÃO sobrescreve em silêncio o CIOT/IDVPO lançado à mão. O valor da mão fica, o que a API
--    quis gravar vai para auditoria_log (acao 'repom_retorno_ignorado_manual') e a tela da operação mostra o aviso (compara com repom_operacoes).
-- 2) Depois do lançamento à mão, a API não pode ENVIAR de novo para a mesma operação (repom_operacoes não vai a 'enviado' em produção).
-- Só age com papel service_role (as Edge Functions). Pessoas logadas e SQL de administração continuam livres para corrigir.

create or replace function public.trg_ciot_vpo_protege_manual()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_ciot_manual boolean := false;
  v_vpo_manual boolean := false;
  v_antes jsonb := '{}'::jsonb;
  v_api jsonb := '{}'::jsonb;
begin
  if coalesce(auth.role(), '') <> 'service_role' then return new; end if;
  if old.origem is distinct from 'manual' then return new; end if;

  -- "à mão" = número gravado com origem manual e que NÃO é o mesmo número de um contrato/vale emitido pela API nesta operação
  v_ciot_manual := regexp_replace(coalesce(old.ciot, ''), '\D', '', 'g') <> ''
    and not exists (select 1 from repom_operacoes r where r.operacao_id = old.operacao_id and r.tipo = 'ciot' and r.estado = 'emitido'
                    and regexp_replace(coalesce(r.ciot, ''), '\D', '', 'g') like regexp_replace(old.ciot, '\D', '', 'g') || '%');
  v_vpo_manual := btrim(coalesce(old.vpo_idvpo, '')) <> ''
    and not exists (select 1 from repom_operacoes r where r.operacao_id = old.operacao_id and r.tipo = 'vpo' and r.estado = 'emitido' and r.idvpo = old.vpo_idvpo);

  if v_ciot_manual and new.ciot is distinct from old.ciot then
    v_antes := v_antes || jsonb_build_object('ciot', old.ciot, 'ciot_verificador', old.ciot_verificador);
    v_api := v_api || jsonb_build_object('ciot', new.ciot, 'ciot_verificador', new.ciot_verificador);
    new.ciot := old.ciot; new.ciot_verificador := old.ciot_verificador; new.ciot_origem := old.ciot_origem; new.ciot_status := old.ciot_status;
    new.ciot_ambiente := old.ciot_ambiente; new.ciot_emitido_em := old.ciot_emitido_em;
  end if;
  if v_vpo_manual and new.vpo_idvpo is distinct from old.vpo_idvpo then
    v_antes := v_antes || jsonb_build_object('vpo_idvpo', old.vpo_idvpo, 'vpo_valor', old.vpo_valor);
    v_api := v_api || jsonb_build_object('vpo_idvpo', new.vpo_idvpo, 'vpo_valor', new.vpo_valor);
    new.vpo_idvpo := old.vpo_idvpo; new.vpo_valor := old.vpo_valor;
  end if;
  if v_antes <> '{}'::jsonb then
    new.origem := old.origem;
    insert into auditoria_log (acao, entidade, entidade_id, dado_antes, dado_depois)
    values ('repom_retorno_ignorado_manual', 'operacao_ciot_vpo', old.id, v_antes || jsonb_build_object('operacao_id', old.operacao_id), v_api);
  end if;
  return new;
end;
$$;
drop trigger if exists trg_ciot_vpo_protege_manual on public.operacao_ciot_vpo;
create trigger trg_ciot_vpo_protege_manual before update on public.operacao_ciot_vpo for each row execute function public.trg_ciot_vpo_protege_manual();

create or replace function public.trg_repom_nao_envia_sobre_manual()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.tipo not in ('ciot', 'vpo') or new.ambiente is distinct from 'prd' or new.estado is distinct from 'enviado' then return new; end if;
  if tg_op = 'UPDATE' and old.estado = 'enviado' then return new; end if;
  if exists (select 1 from operacao_ciot_vpo l where l.operacao_id = new.operacao_id and l.origem = 'manual' and (
       (new.tipo = 'ciot' and regexp_replace(coalesce(l.ciot, ''), '\D', '', 'g') ~ '^[0-9]{12,16}$' and coalesce(l.ciot_status, '') not in ('cancelado', 'refazer_troca_veiculo'))
    or (new.tipo = 'vpo' and btrim(coalesce(l.vpo_idvpo, '')) <> ''))) then
    raise exception 'Esta operação já tem % lançado à mão. Não envio de novo pela Repom (evita documento em dobro).', case new.tipo when 'ciot' then 'o CIOT' else 'o vale-pedágio' end using errcode = 'P0001';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_repom_nao_envia_sobre_manual on public.repom_operacoes;
create trigger trg_repom_nao_envia_sobre_manual before insert or update on public.repom_operacoes for each row execute function public.trg_repom_nao_envia_sobre_manual();
