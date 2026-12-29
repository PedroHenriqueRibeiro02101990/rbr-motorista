// node --test supabase/functions/_shared/prospeccaoLimpezaTeste.test.ts
// Prova (PGlite) a limpeza da migration 20261230-1000: so apaga o que nunca saiu de verdade, devolve empresas a "qualificado" e recusa rodar com o envio ligado ou com mensagem enviada de verdade.
// Sem @electric-sql/pglite instalado o teste e ignorado (a CI nao o tem).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

let PGlite: (new () => { exec(sql: string): Promise<unknown>; query(sql: string): Promise<{ rows: Record<string, unknown>[] }> }) | null = null;
try { PGlite = (await import("@electric-sql/pglite" as string)).PGlite; } catch { PGlite = null; }
const mig = readFileSync(new URL("../../migrations/20261230-1000-robo-limpar-teste-e-carregar-fila.sql", import.meta.url), "utf8");
const trava = mig.slice(mig.indexOf("do $$"), mig.indexOf("-- 1) LIMPAR"));
const limpar = mig.slice(mig.indexOf("-- inicio:limpar_teste"), mig.indexOf("-- fim:limpar_teste"));

const base = `
  create table public.parametros_sistema (chave text primary key, valor jsonb);
  create table public.prospeccao_empresas (id int primary key, cnpj text, status text);
  create table public.prospeccao_mensagens (id int primary key, empresa_id int, status text, message_id text, enviado_em timestamptz, teste_enviado_em timestamptz);
  create table public.prospeccao_nao_contatar (id serial primary key, tipo text, valor text, motivo text);
  create table public.prospeccao_bloqueio (id serial primary key, tipo text, valor text, motivo text, criado_em timestamptz);
  create table public.prospeccao_conversas (id int primary key, empresa_id int, cnpj text, classificacao_ia text, criado_em timestamptz);
  create table public.prospeccao_emails (id int primary key, conversa_id int);
  create table public.prospeccao_caixa_mensagens (id int primary key, classe text, empresa_id int, contato text, recebido_em timestamptz);
  create table public.prospeccao_envio_diario (data date primary key, enviados int, respostas int, devolvidos int, descadastros int);
  create table public.prospeccao_caixas (id int primary key, proximo_envio_apos timestamptz);
  create table public.prospeccao_estado (id int primary key, proximo_envio_apos timestamptz);
  insert into public.prospeccao_empresas values (1,'c1','em_aprovacao'),(2,'c2','em_aprovacao'),(3,'c3','em_contato'),(4,'c4','em_aprovacao');
  insert into public.prospeccao_nao_contatar (tipo,valor,motivo) values ('cnpj','c1','robo_email'),('cnpj','c2','robo_email'),('cnpj','c3','robo_email'),('cnpj','c9','sair'),('cnpj','c8','robo_email');
  insert into public.prospeccao_mensagens values
    (1,1,'rascunho',null,null,null),
    (2,2,'aprovado',null,null,now()),
    (3,3,'enviado','<x@y>',now(),null),
    (4,4,'aprovado','<z@y>',null,null);
  insert into public.prospeccao_bloqueio (tipo,valor,motivo,criado_em) values ('email','pessoa@teste.exemplo','sair','2026-12-29 20:42+00'),('email','outro@real.exemplo','sair','2027-01-05 10:00+00'),('email','x@y','manual','2026-12-29 20:00+00');
  insert into public.prospeccao_conversas values (1,null,null,'sair','2026-12-29 20:42+00'),(2,5,'c5','sair','2026-12-29 20:42+00'),(3,null,null,'sair','2027-01-05 10:00+00');
  insert into public.prospeccao_emails values (1,1),(2,2),(3,3);
  insert into public.prospeccao_caixa_mensagens values (1,'sair',null,'Pessoa@Teste.exemplo','2026-12-29 20:38+00'),(2,'cotacao',null,'a@b','2026-12-29 20:00+00'),(3,'sair',null,'outro@real.exemplo','2027-01-05 09:00+00');
  insert into public.prospeccao_envio_diario values ('2026-12-29',0,0,0,1),('2027-01-05',3,0,0,0);
  insert into public.prospeccao_caixas values (1,'2026-12-29 20:42+00'),(2,null);
  insert into public.prospeccao_estado values (1,'2026-12-29 20:42+00');
`;
const ids = async (db: InstanceType<NonNullable<typeof PGlite>>, q: string) => (await db.query(q)).rows.map((r) => Object.values(r).join(":"));

test("limpeza do teste: apaga so o que e do teste e deixa o resto", { skip: !PGlite }, async () => {
  const db = new PGlite!();
  // com mensagem enviada de verdade a trava aborta: usamos uma base sem a enviada para a limpeza em si
  await db.exec(base.replace("(3,3,'enviado','<x@y>',now(),null),", "").replace("(4,4,'aprovado','<z@y>',null,null)", "(4,4,'rascunho',null,null,null)"));
  await db.exec(limpar);
  assert.deepEqual(await ids(db, `select id from public.prospeccao_mensagens`), []);
  assert.deepEqual(await ids(db, `select id, status from public.prospeccao_empresas order by id`), ["1:qualificado", "2:qualificado", "3:em_contato", "4:qualificado"]);
  // marca robo_email: some das empresas que voltaram; fica a da empresa em contato e a de outro motivo
  assert.deepEqual(await ids(db, `select valor, motivo from public.prospeccao_nao_contatar order by valor`), ["c3:robo_email", "c9:sair"]);
  // Sair do teste: some o bloqueio, o e-mail, a conversa e a copia; ficam os de depois e os que tem empresa
  assert.deepEqual(await ids(db, `select valor from public.prospeccao_bloqueio order by valor`), ["outro@real.exemplo", "x@y"]);
  assert.deepEqual(await ids(db, `select id from public.prospeccao_conversas order by id`), ["2", "3"]);
  assert.deepEqual(await ids(db, `select id from public.prospeccao_emails order by id`), ["2", "3"]);
  assert.deepEqual(await ids(db, `select id from public.prospeccao_caixa_mensagens order by id`), ["2", "3"]);
  assert.deepEqual(await ids(db, `select data::text from public.prospeccao_envio_diario`), ["2027-01-05"]);
  assert.deepEqual(await ids(db, `select count(*) from public.prospeccao_caixas where proximo_envio_apos is not null`), ["0"]);
  assert.deepEqual(await ids(db, `select count(*) from public.prospeccao_estado where proximo_envio_apos is not null`), ["0"]);
});

test("travas: recusa com o envio ligado e com mensagem enviada de verdade", { skip: !PGlite }, async () => {
  const db = new PGlite!();
  await db.exec(`create table public.parametros_sistema (chave text primary key, valor jsonb);
    create table public.prospeccao_mensagens (id int primary key, status text, message_id text, enviado_em timestamptz);`);
  await db.exec(`insert into public.parametros_sistema values ('PROSPECCAO_ENVIO_LIBERADO','"sim"'),('PROSPECCAO_MODO_TESTE','"sim"')`);
  await assert.rejects(db.exec(trava), /Desligue o Envio/); // envio ligado, mesmo em modo teste
  await db.exec(`update public.parametros_sistema set valor='"nao"' where chave='PROSPECCAO_ENVIO_LIBERADO'`);
  await db.exec(trava); // envio desligado e sem enviadas: passa
  await db.exec(`insert into public.prospeccao_mensagens values (1,'rascunho',null,null)`);
  await db.exec(trava); // rascunho nao atrapalha
  await db.exec(`insert into public.prospeccao_mensagens values (2,'enviado','<a@b>',now())`);
  await assert.rejects(db.exec(trava), /enviada de verdade/);
});
