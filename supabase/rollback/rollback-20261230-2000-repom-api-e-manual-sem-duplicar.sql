-- Desfaz 20261230-2000-repom-api-e-manual-sem-duplicar.sql
drop trigger if exists trg_repom_nao_envia_sobre_manual on public.repom_operacoes;
drop trigger if exists trg_ciot_vpo_protege_manual on public.operacao_ciot_vpo;
drop function if exists public.trg_repom_nao_envia_sobre_manual();
drop function if exists public.trg_ciot_vpo_protege_manual();
