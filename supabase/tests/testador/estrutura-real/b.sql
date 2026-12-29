\i /tmp/t2/contar.sql
create table snap.antesB as select * from pg_temp.contar();
\i /tmp/t2/teste_B.sql
set role service_role; set request.jwt.claim.role='service_role';
select * from testador_limpeza_apagar(true);
