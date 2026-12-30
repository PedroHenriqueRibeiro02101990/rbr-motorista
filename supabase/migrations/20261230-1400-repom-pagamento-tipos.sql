-- Repom: autorização do adiantamento, autorização do saldo e quitação passam a ter registro próprio.
-- Antes tudo dividia o tipo 'pagamento' (um por operação), e o saldo batia no registro do adiantamento.
-- NÃO APLICADA. Ordem de publicação: 1) esta migration, 2) função repom-frete, 3) Gestor.
-- Segura de repetir: troca só a regra do campo tipo e mantém os registros que já existem.
do $$
declare r record;
begin
  for r in select conname from pg_constraint
           where conrelid = 'public.repom_operacoes'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%tipo%' loop
    execute format('alter table public.repom_operacoes drop constraint %I', r.conname);
  end loop;
  alter table public.repom_operacoes add constraint repom_operacoes_tipo_check
    check (tipo in ('vpo', 'ciot', 'pagamento', 'autorizacao_adiantamento', 'autorizacao_saldo', 'quitacao'));
end $$;
