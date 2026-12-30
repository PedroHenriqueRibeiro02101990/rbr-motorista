-- Volta a regra antiga do tipo (vpo, ciot, pagamento). Só roda se nenhum registro usa os tipos novos (senão a regra falha e nada muda).
do $$
declare r record;
begin
  for r in select conname from pg_constraint
           where conrelid = 'public.repom_operacoes'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%tipo%' loop
    execute format('alter table public.repom_operacoes drop constraint %I', r.conname);
  end loop;
  alter table public.repom_operacoes add constraint repom_operacoes_tipo_check check (tipo in ('vpo', 'ciot', 'pagamento'));
end $$;
