-- O Postgres nao remove valor de enum: 'agente_muse' fica sem uso e sem permissao. Reverte as duas travas para a lista anterior.
-- Antes, apaga a linha da ponte (senao a trava antiga recusaria o papel sem CPF). Depois, apagar o usuario em Supabase > Authentication.
begin;
delete from public.pessoas where papel::text = 'agente_muse';
alter table public.pessoas
  drop constraint pf_tem_cpf,
  add constraint pf_tem_cpf check (tipo_pessoa_doc <> 'PF'::tipo_pessoa_doc or cpf is not null or status = 'excluido'::status_ciclo_vida
    or (papel)::text = any (array['agente_central'::text, 'auditor'::text]));
alter table public.pessoas
  drop constraint pj_tem_cnpj,
  add constraint pj_tem_cnpj check (tipo_pessoa_doc <> 'PJ'::tipo_pessoa_doc or cnpj is not null or status = 'excluido'::status_ciclo_vida
    or (papel)::text = any (array['agente_central'::text, 'auditor'::text]));
commit;
