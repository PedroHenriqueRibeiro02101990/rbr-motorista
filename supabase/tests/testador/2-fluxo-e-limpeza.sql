\set ON_ERROR_STOP 0
\pset pager off
-- fixtures: dados REAIS (sem marca) e login do testador
insert into pessoas(id,auth_user_id,papel,nome,cpf) values ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000a1','gestor_rbr','Gestor','52998224725');
insert into pessoas(id,auth_user_id,papel,nome,eh_teste,tipo_pessoa_doc) values ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000b1','testador','Muse',true,'PF');
insert into clientes(id,razao_social) values ('c0000000-0000-0000-0000-000000000001','RBR CARGO REAL'),('c0000000-0000-0000-0000-000000000002','CLIENTE REAL 2');
insert into cotacoes(id,cliente_id,valor) values ('d0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000002',1000);
insert into operacoes(id,cotacao_id,cliente_id) values ('e0000000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000002');
insert into lancamentos_financeiros(operacao_id,valor) values ('e0000000-0000-0000-0000-000000000001',1000);
create table antes as select 'clientes' t, count(*) n from clientes union all select 'cotacoes',count(*) from cotacoes union all select 'operacoes',count(*) from operacoes union all select 'lancamentos',count(*) from lancamentos_financeiros union all select 'op_nfes',count(*) from operacao_nfes union all select 'baixas',count(*) from baixas_financeiras union all select 'aud_fin',count(*) from auditoria_financeira union all select 'aud_log',count(*) from auditoria_log union all select 'notif',count(*) from notificacoes union all select 'versoes',count(*) from documentacao_operacao_versoes union all select 'pessoas',count(*) from pessoas union all select 'trilha',count(*) from trilha_auditoria union all select 'links',count(*) from links_motorista;
select 'seq_antes', last_value from cotacoes_numero_servico_seq;
\echo === 1. testador cria fluxo completo
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b1';
insert into clientes(id,razao_social) values ('c1000000-0000-0000-0000-000000000001','CLIENTE TESTE');
insert into cotacoes(id,cliente_id,valor) values ('d1000000-0000-0000-0000-000000000001','c1000000-0000-0000-0000-000000000001',5000);
insert into cotacao_destinos(cotacao_id) values ('d1000000-0000-0000-0000-000000000001');
insert into propostas_publicas(cotacao_id) values ('d1000000-0000-0000-0000-000000000001');
insert into operacoes(id,cotacao_id,cliente_id) values ('e1000000-0000-0000-0000-000000000001','d1000000-0000-0000-0000-000000000001','c1000000-0000-0000-0000-000000000001');
insert into operacao_nfes(operacao_id) values ('e1000000-0000-0000-0000-000000000001');
insert into links_motorista(id,operacao_id) values ('f1000000-0000-0000-0000-000000000001','e1000000-0000-0000-0000-000000000001');
insert into links_motorista_eventos(link_id,operacao_id) values ('f1000000-0000-0000-0000-000000000001','e1000000-0000-0000-0000-000000000001');
insert into lancamentos_financeiros(id,operacao_id,valor) values ('a1000000-0000-0000-0000-000000000001','e1000000-0000-0000-0000-000000000001',5000);
insert into lancamento_documentos(lancamento_id) values ('a1000000-0000-0000-0000-000000000001');
update lancamentos_financeiros set valor = 5100 where id='a1000000-0000-0000-0000-000000000001';
\echo === 2. barreiras (esperado: tudo ERRO MODO_TESTE)
update clientes set razao_social='x' where id='c0000000-0000-0000-0000-000000000002';
update cotacoes set valor=1 where id='d0000000-0000-0000-0000-000000000001';
insert into baixas_financeiras(lancamento_id) values ('a1000000-0000-0000-0000-000000000001');
insert into auditoria_financeira(registro_id) values (gen_random_uuid());
insert into pessoas(papel,nome,cpf) values ('gestor_rbr','x','52998224725');
insert into operacoes(cotacao_id) values ('d0000000-0000-0000-0000-000000000001');
insert into lancamentos_financeiros(operacao_id,valor) values ('e0000000-0000-0000-0000-000000000001',1);
reset role; reset request.jwt.claim.sub;
select 'marcados', (select count(*) from clientes where criado_pelo_testador) c,(select count(*) from cotacoes where criado_pelo_testador) co,(select count(*) from operacoes where criado_pelo_testador) o,(select count(*) from lancamentos_financeiros where criado_pelo_testador) l;
insert into storage.objects(bucket_id,name,owner) values ('docs','teste/nf.xml','00000000-0000-0000-0000-0000000000b1'),('docs','real/cnh.pdf','00000000-0000-0000-0000-0000000000a1');
\echo === 3. limpeza: ensaio, depois a de verdade (como service_role)
select * from testador_limpeza_arquivos();
reset request.jwt.claim.sub; set role service_role; set request.jwt.claim.role='service_role';
select * from testador_limpeza_apagar();
select 'depois_do_ensaio_ainda_existe', count(*) from operacoes where criado_pelo_testador;
select * from testador_limpeza_apagar(true, true);
reset role; reset request.jwt.claim.sub;
\echo === 4. contagens depois (tem que ser iguais às de antes)
create table depois as select 'clientes' t, count(*) n from clientes union all select 'cotacoes',count(*) from cotacoes union all select 'operacoes',count(*) from operacoes union all select 'lancamentos',count(*) from lancamentos_financeiros union all select 'op_nfes',count(*) from operacao_nfes union all select 'baixas',count(*) from baixas_financeiras union all select 'aud_fin',count(*) from auditoria_financeira union all select 'aud_log',count(*) from auditoria_log union all select 'notif',count(*) from notificacoes union all select 'versoes',count(*) from documentacao_operacao_versoes union all select 'pessoas',count(*) from pessoas union all select 'trilha',count(*) from trilha_auditoria union all select 'links',count(*) from links_motorista;
select a.t, a.n antes, d.n depois, case when a.n=d.n then 'ok' else 'DIFERENTE' end from antes a join depois d using(t) order by 1;
select 'seq_depois', last_value, is_called from cotacoes_numero_servico_seq;
select 'sobra_com_marca', (select count(*) from clientes where criado_pelo_testador)+(select count(*) from cotacoes where criado_pelo_testador)+(select count(*) from operacoes where criado_pelo_testador)+(select count(*) from lancamentos_financeiros where criado_pelo_testador)+(select count(*) from auditoria_log where criado_pelo_testador);
\echo === 5. real pendurado em teste: tem que PARAR e nada apagar
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b1';
insert into clientes(id,razao_social) values ('c2000000-0000-0000-0000-000000000001','CLIENTE TESTE B');
insert into cotacoes(id,cliente_id,valor) values ('d2000000-0000-0000-0000-000000000001','c2000000-0000-0000-0000-000000000001',1);
reset role; reset request.jwt.claim.sub;
insert into lancamentos_financeiros(cotacao_id,valor) values ('d2000000-0000-0000-0000-000000000001',777); -- gestor (sem marca) pendurou um lançamento real
reset request.jwt.claim.sub; set role service_role; set request.jwt.claim.role='service_role';
select * from testador_limpeza_apagar(true);
reset role; reset request.jwt.claim.sub;
select 'cotacao_teste_continua', count(*) from cotacoes where id='d2000000-0000-0000-0000-000000000001';
