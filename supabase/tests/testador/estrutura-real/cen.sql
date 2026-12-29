\pset pager off
\i /tmp/t2/contar.sql
create schema snap; create table snap.antes as select * from pg_temp.contar();
select 1, sum(n) from snap.antes;
\echo === A: testador cria o que pode (30 tabelas, uma linha em cada)
\i /tmp/t2/teste_A.sql
select 'linhas_teste_A', sum(n) - (select sum(n) from snap.antes) from pg_temp.contar();
set role service_role; set request.jwt.claim.role='service_role';
\echo --- ensaio
select * from testador_limpeza_apagar();
reset role;
select 'depois_ensaio_sobra_marcado', count(*) from cotacoes where criado_pelo_testador;
set role service_role; set request.jwt.claim.role='service_role';
\echo --- apagar
select * from testador_limpeza_apagar(true);
reset role;
create table snap.depois_A as select * from pg_temp.contar();
select 'A_diferencas', count(*) from snap.antes a join snap.depois_A d using(t) where a.n<>d.n;
select a.t, a.n antes, d.n depois from snap.antes a join snap.depois_A d using(t) where a.n<>d.n;
