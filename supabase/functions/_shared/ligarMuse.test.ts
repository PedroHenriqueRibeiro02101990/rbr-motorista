// node --test supabase/functions/_shared/ligarMuse.test.ts   (sem rede)
import { test } from "node:test";
import assert from "node:assert/strict";
import { ACOES, EMAIL, explicar, montarSql } from "../../../scripts/ligar-muse.mjs";

test("ver não escreve nada", () => assert.doesNotMatch(montarSql("ver"), /insert|update|delete/i));
test("ligar: uma transação, só agente_muse, só o e-mail fixo, recusa se o papel ou o login faltam", () => {
  const s = montarSql("ligar");
  assert.match(s, /^begin;/); assert.match(s, /commit;/);
  assert.equal((s.match(/insert into/gi) ?? []).length, 1);
  assert.match(s, /'agente_muse'::public\.papel_pessoa/);
  assert.ok(s.includes(EMAIL)); assert.match(s, /raise exception 'Falta aplicar/); assert.match(s, /raise exception 'Crie primeiro/);
  assert.doesNotMatch(s, /gestor_rbr|agente_central|update /i);
});
test("desligar só apaga a linha agente_muse desse e-mail", () => {
  const s = montarSql("desligar");
  assert.match(s, /delete from public\.pessoas where papel::text = 'agente_muse' and lower\(email\)/); assert.equal((s.match(/delete from/gi) ?? []).length, 1);
});
test("ação desconhecida é recusada", () => { assert.throws(() => montarSql("apagar")); assert.deepEqual(ACOES, ["ver", "ligar", "desligar"]); });
test("explicação", () => assert.match(explicar({ papel_existe: 1, login_existe: 0, ligados: 0, ligado_ao_login: 0 }), /agente_muse existe no banco: sim[\s\S]*criado em Authentication: não/));

// ---- Prova no Postgres de verdade (PGlite; sem ele instalado é ignorado): a migration 1300 e depois a ação "ligar" ----
import { readFileSync } from "node:fs";
let PGlite: (new () => { exec(q: string): Promise<unknown>; query(q: string): Promise<{ rows: Record<string, any>[] }> }) | null = null;
try { PGlite = (await import(process.env.PGLITE_PATH ?? "@electric-sql/pglite")).PGlite; } catch { PGlite = null; }
const ESQUEMA = `
  create schema auth; create table auth.users (id uuid primary key default gen_random_uuid(), email text);
  create type papel_pessoa as enum ('gestor_rbr','titular_motorista','agente_central','auditor');
  create type tipo_pessoa_doc as enum ('PF','PJ'); create type status_ciclo_vida as enum ('ativo','excluido');
  create table public.pessoas (id uuid primary key default gen_random_uuid(), papel papel_pessoa not null, tipo_pessoa_doc tipo_pessoa_doc not null default 'PF', nome text not null,
    email text, cpf text, cnpj text, status status_ciclo_vida not null default 'ativo', auth_user_id uuid unique references auth.users(id));
  alter table public.pessoas add constraint pf_tem_cpf check (tipo_pessoa_doc <> 'PF'::tipo_pessoa_doc or cpf is not null or status = 'excluido'::status_ciclo_vida or (papel)::text = any (array['agente_central'::text, 'auditor'::text]));
  alter table public.pessoas add constraint pj_tem_cnpj check (tipo_pessoa_doc <> 'PJ'::tipo_pessoa_doc or cnpj is not null or status = 'excluido'::status_ciclo_vida or (papel)::text = any (array['agente_central'::text, 'auditor'::text]));
  set search_path = public;`;
// o PGlite roda tudo numa transação só, como o ensaio do Actions; o valor novo do enum só pode ser USADO depois do commit, então "ligar" vai em outra chamada
test("banco: a migration 1300 e depois ligar-muse; trava de CPF segue valendo para os outros papéis", { skip: !PGlite }, async () => {
  const db = new PGlite!();
  await db.exec(ESQUEMA);
  await db.exec(`insert into auth.users (email) values ('${EMAIL}')`);
  await assert.rejects(() => db.exec(`insert into public.pessoas (nome, papel) values ('sem cpf', 'gestor_rbr')`), /pf_tem_cpf/);
  await db.exec(readFileSync(new URL("../../migrations/20261230-1300-agente-muse-papel.sql", import.meta.url), "utf8"));
  await db.exec(montarSql("ligar").replace(/^begin;/, "").replace(/commit;\s*select[\s\S]*$/, ""));
  const l = (await db.query(montarSql("ver").replace(/;$/, ""))).rows[0];
  assert.equal(Number(l.ligado_ao_login), 1);
  await db.exec(montarSql("ligar").replace(/^begin;/, "").replace(/commit;\s*select[\s\S]*$/, "")); // repetir não duplica
  assert.equal(Number((await db.query(`select count(*) n from public.pessoas where papel::text = 'agente_muse'`)).rows[0].n), 1);
  await assert.rejects(() => db.exec(`insert into public.pessoas (nome, papel) values ('sem cpf', 'gestor_rbr')`), /pf_tem_cpf/);
  await db.exec(montarSql("desligar").replace(/^begin;/, "").replace(/commit;\s*select[\s\S]*$/, ""));
  assert.equal(Number((await db.query(`select count(*) n from public.pessoas where papel::text = 'agente_muse'`)).rows[0].n), 0);
});
test("banco: sem a migration, ligar falha com a mensagem certa", { skip: !PGlite }, async () => {
  const db = new PGlite!();
  await db.exec(ESQUEMA);
  await assert.rejects(() => db.exec(montarSql("ligar").replace(/^begin;/, "").replace(/commit;\s*select[\s\S]*$/, "")), /Falta aplicar a migration/);
});
