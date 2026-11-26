-- Saldo Repom informado a mao (contas 9520 e 9501): historico, nunca apagado. ADITIVA (tabela nova; nada existente muda).
-- A API da Repom nao informa saldo da 9501 e, para a 9520, o formato ainda nao foi confirmado (docs/repom/SALDO-LEITURA-COMPLETA-2026-11-26.md).
-- Cada digitacao tambem vai para auditoria_log (pela funcao repom-saldo). RLS: so gestor_rbr le; escrita so service_role (a funcao).
create table if not exists public.repom_saldo_manual (
  id uuid primary key default gen_random_uuid(),
  conta text not null check (conta in ('9520', '9501')),
  ambiente text not null default 'qa' check (ambiente in ('qa', 'prd')),
  valor numeric(14,2) not null check (valor >= 0),
  informado_por text not null,
  informado_por_pessoa uuid,
  informado_em timestamptz not null default now()
);
create index if not exists repom_saldo_manual_conta_idx on public.repom_saldo_manual (conta, ambiente, informado_em desc);
alter table public.repom_saldo_manual enable row level security;
drop policy if exists repom_saldo_manual_gestor_le on public.repom_saldo_manual;
create policy repom_saldo_manual_gestor_le on public.repom_saldo_manual for select using (public.current_papel() = 'gestor_rbr');
comment on table public.repom_saldo_manual is 'Saldo da Repom digitado pelo gestor (conferido no portal). So exibicao e alerta antes de emitir; nao e saldo contabil.';
