// node --test supabase/functions/_shared/prospeccaoLimpezaTeste.test.ts
// Prova (PGlite) a limpeza da migration 20261230-1000: so apaga o que nunca saiu de verdade, devolve empresas a "qualificado" e recusa rodar com envio real.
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
  create table public.prospeccao_empresas (id int primary key, status text);
  create table public.prospeccao_mensagens (id int primary key, empresa_id int, status text, message_id text, enviado_em timestamptz, teste_enviado_em timestamptz);
  insert into public.prospeccao_empresas values (1,'em_aprovacao'),(2,'em_aprovacao'),(3,'em_contato'),(4,'em_aprovacao');
  insert into public.prospeccao_mensagens values
    (1,1,'rascunho',null,null,null),                       -- rascunho nunca aprovado
    (2,2,'aprovado',null,null,now()),                      -- aprovado e so testado
    (3,3,'enviado','<x@y>',now(),null),                    -- enviado de verdade: NAO pode sumir
    (4,4,'aprovado','<z@y>',null,null);                    -- envio incerto (tem message_id): NAO pode sumir
`;

test("limpeza do teste: apaga so o que nunca saiu, empresas sem mensagem voltam a qualificado", { skip: !PGlite }, async () => {
  const db = new PGlite!();
  await db.exec(base + limpar);
  const msgs = (await db.query(`select id from public.prospeccao_mensagens order by id`)).rows.map((r) => r.id);
  assert.deepEqual(msgs, [3, 4]);
  const emp = (await db.query(`select id, status from public.prospeccao_empresas order by id`)).rows.map((r) => `${r.id}:${r.status}`);
  assert.deepEqual(emp, ["1:qualificado", "2:qualificado", "3:em_contato", "4:em_aprovacao"]);
});

test("limpeza recusa rodar com envio real ligado (envio sim e modo teste nao)", { skip: !PGlite }, async () => {
  const db = new PGlite!();
  await db.exec(`create table public.parametros_sistema (chave text primary key, valor jsonb);`);
  await db.exec(`insert into public.parametros_sistema values ('PROSPECCAO_ENVIO_LIBERADO','"sim"'),('PROSPECCAO_MODO_TESTE','"sim"')`);
  await db.exec(trava); // modo teste ligado: passa
  await db.exec(`update public.parametros_sistema set valor='"nao"' where chave='PROSPECCAO_MODO_TESTE'`);
  await assert.rejects(db.exec(trava), /enviando de verdade/);
  await db.exec(`update public.parametros_sistema set valor='"nao"' where chave='PROSPECCAO_ENVIO_LIBERADO'`);
  await db.exec(trava); // envio desligado: passa
});
