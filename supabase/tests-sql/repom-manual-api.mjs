// Teste da migration 20261230-2000 em Postgres de verdade (PGlite). Não roda no CI: node supabase/tests-sql/repom-manual-api.mjs (precisa de `npm i @electric-sql/pglite` fora do repositório).
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
const db = new PGlite()
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) { console.error('FALHOU:', m, JSON.stringify(a), '!=', JSON.stringify(b)); process.exit(1) } console.log('ok:', m) }
await db.exec(`
create schema auth;
create function auth.role() returns text language sql stable as $$ select nullif(current_setting('request.jwt.claim.role', true), '') $$;
create table auditoria_log (id bigserial primary key, pessoa_id_ator uuid, papel text, acao text, entidade text, entidade_id uuid, dado_antes jsonb, dado_depois jsonb, created_at timestamptz default now());
create table operacao_ciot_vpo (id uuid primary key default gen_random_uuid(), operacao_id uuid not null unique, ciot text, ciot_verificador text, ciot_origem text, ciot_status text, ciot_ambiente text, ciot_emitido_em timestamptz, vpo_idvpo text, vpo_valor numeric, origem text);
create table repom_operacoes (id uuid primary key default gen_random_uuid(), operacao_id uuid not null, tipo text, ambiente text, estado text, ciot text, idvpo text);
`)
await db.exec(readFileSync(new URL('../migrations/20261230-2000-repom-api-e-manual-sem-duplicar.sql', import.meta.url), 'utf8'))
const OP = '11111111-1111-1111-1111-111111111111', OP2 = '22222222-2222-2222-2222-222222222222'
const papel = (p) => db.exec(`select set_config('request.jwt.claim.role','${p}',false)`)
// 1) lançado à mão (pessoa logada); depois a API tenta sobrescrever
await papel('authenticated')
await db.exec(`insert into operacao_ciot_vpo (operacao_id, origem, ciot, ciot_status, vpo_idvpo, vpo_valor) values ('${OP}','manual','111111111111','emitido','12345678901234567890',100)`)
await papel('service_role')
await db.exec(`update operacao_ciot_vpo set ciot='999999999999', ciot_verificador='1234', ciot_origem='rbr_repom', ciot_status='emitido', vpo_idvpo='00000000000000000000', vpo_valor=5 where operacao_id='${OP}'`)
let r = (await db.query(`select ciot, ciot_verificador, vpo_idvpo, vpo_valor::int v, origem from operacao_ciot_vpo where operacao_id='${OP}'`)).rows[0]
eq(r, { ciot: '111111111111', ciot_verificador: null, vpo_idvpo: '12345678901234567890', v: 100, origem: 'manual' }, 'API não sobrescreve o lançado à mão')
eq((await db.query(`select count(*)::int n from auditoria_log where acao='repom_retorno_ignorado_manual'`)).rows[0].n, 1, 'fica registro na auditoria')
// 2) a API cancelar (zerar) também é ignorado
await db.exec(`update operacao_ciot_vpo set ciot=null, vpo_idvpo=null, vpo_valor=null where operacao_id='${OP}'`)
r = (await db.query(`select ciot from operacao_ciot_vpo where operacao_id='${OP}'`)).rows[0]
eq(r.ciot, '111111111111', 'cancelamento pela API não apaga o manual')
// 3) pessoa logada corrige à mão
await papel('authenticated')
await db.exec(`update operacao_ciot_vpo set ciot='222222222222' where operacao_id='${OP}'`)
eq((await db.query(`select ciot from operacao_ciot_vpo where operacao_id='${OP}'`)).rows[0].ciot, '222222222222', 'pessoa logada ainda corrige o número')
await papel('service_role')
// 5) envio pela API bloqueado depois do manual
let msg = null
await db.exec(`insert into repom_operacoes (operacao_id, tipo, ambiente, estado) values ('${OP}','ciot','prd','pendente')`)
try { await db.exec(`update repom_operacoes set estado='enviado' where operacao_id='${OP}' and tipo='ciot'`) } catch (e) { msg = e.message }
eq(/já tem o CIOT lançado à mão/.test(msg ?? ''), true, 'API não envia CIOT de novo depois do manual')
msg = null
try { await db.exec(`insert into repom_operacoes (operacao_id, tipo, ambiente, estado) values ('${OP}','vpo','prd','enviado')`) } catch (e) { msg = e.message }
eq(/vale-pedágio lançado à mão/.test(msg ?? ''), true, 'API não envia vale de novo depois do manual')
// 6) QA e outras operações seguem livres
await db.exec(`insert into repom_operacoes (operacao_id, tipo, ambiente, estado) values ('${OP}','ciot','qa','enviado')`)
await db.exec(`insert into repom_operacoes (operacao_id, tipo, ambiente, estado) values ('${OP2}','ciot','prd','enviado')`)
eq(true, true, 'QA e operação sem manual seguem livres')
// 7) pagamento não é afetado
await db.exec(`insert into repom_operacoes (operacao_id, tipo, ambiente, estado) values ('${OP}','autorizacao_adiantamento','prd','enviado')`)
eq(true, true, 'pagamento não é afetado')
// 8) retorno tardio com o MESMO número (a API achou o contrato que já estava lançado): permitido
await papel('authenticated')
await db.exec(`insert into operacao_ciot_vpo (operacao_id, origem, ciot) values ('33333333-3333-3333-3333-333333333333','manual','444444444444')`)
await db.exec(`insert into repom_operacoes (operacao_id, tipo, ambiente, estado, ciot) values ('33333333-3333-3333-3333-333333333333','ciot','prd','emitido','444444444444/9999')`)
await papel('service_role')
await db.exec(`update operacao_ciot_vpo set ciot_verificador='9999' where operacao_id='33333333-3333-3333-3333-333333333333'`)
eq((await db.query(`select ciot_verificador v from operacao_ciot_vpo where operacao_id='33333333-3333-3333-3333-333333333333'`)).rows[0].v, '9999', 'mesmo contrato confirmado pela API completa o verificador')
console.log('TUDO OK')
