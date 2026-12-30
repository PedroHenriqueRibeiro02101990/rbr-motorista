// PGlite (PGLITE_PATH aponta para o index.js dele); sem ele, ignorado.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const pg = await import(process.env.PGLITE_PATH ?? "@electric-sql/pglite").catch(() => null);
const sql = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const BOM = "{saudacao}! {abertura}\n\nTemos baú e sider para {empresa}.\n\nHoje vocês trabalham com transportadoras parceiras nas entregas?\n\n{cta}";

test("banco: só o Pedro salva texto; marcador e regra do Guia validados; uso, enviado/mudou, resposta e teste; rollback", { skip: !pg }, async () => {
  const db = new pg!.PGlite();
  await db.exec(`
    create role anon; create role authenticated;
    create table parametros_sistema(chave text primary key, valor jsonb);
    insert into parametros_sistema values ('PROSPECCAO_MODO_TESTE_PESSOA','"nao"');
    create table pessoas(id uuid primary key, email text);
    insert into pessoas values ('00000000-0000-0000-0000-000000000001','pedro@rbrcargo.com.br'), ('00000000-0000-0000-0000-000000000002','outro@rbrcargo.com.br');
    create table prospeccao_caixas(id uuid primary key, endereco text); create table comercial_caixa_pessoas(caixa_id uuid, pessoa_id uuid);
    insert into prospeccao_caixas values ('00000000-0000-0000-0000-0000000000c1','pedro@rbrcargo.com.br'); insert into comercial_caixa_pessoas values ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-000000000001');
    create table vars(k text primary key, v text); insert into vars values ('pessoa','00000000-0000-0000-0000-000000000001');
    create function current_papel() returns text language sql as $$ select 'gestor_rbr' $$;
    create function current_pessoa_id() returns uuid language sql as $$ select v::uuid from vars where k='pessoa' $$;
    create function prospeccao_trab_papel() returns text language sql as $$ select 'gestor' $$;
    create table prospeccao_conversas(id uuid primary key default gen_random_uuid(), cnpj text);
    create table prospeccao_emails(id uuid primary key default gen_random_uuid(), conversa_id uuid, direcao text, status_envio text, corpo_texto text);`);
  await db.exec(sql("migrations/20261230-1700-primeiro-contato-colecao.sql"));
  const q = async (s: string) => (await db.query(s)).rows as any[];
  const falha = async (s: string) => { try { await db.exec(s); return null; } catch (e) { return String((e as Error).message); } };
  const salvar = (id: string, t: string) => `select prospeccao_texto_salvar('${id}','plasticos', $$${t}$$)`;

  assert.equal(await falha(salvar("pl_1", BOM)), null);
  assert.equal((await q("select count(*)::int n from prospeccao_textos_primeiro_contato"))[0].n, 1);
  assert.match((await falha(salvar("pl_2", BOM.replace("{empresa}", "{nome}"))))!, /Marcador desconhecido/);
  assert.match((await falha(salvar("pl_3", BOM.replace("{saudacao}! ", ""))))!, /precisa de \{saudacao\}/);
  assert.match((await falha(salvar("pl_4", BOM.replace("Temos baú", "Já atendemos a sua região e temos baú"))))!, /fora do Guia/);
  assert.match((await falha(salvar("pl_5", BOM + " Qual o preço?")))!, /fora do Guia/);
  await db.exec("update vars set v='00000000-0000-0000-0000-000000000002' where k='pessoa'");
  assert.match((await falha(salvar("pl_6", BOM)))!, /So o Pedro/);
  await db.exec("update vars set v='00000000-0000-0000-0000-000000000001' where k='pessoa'");

  const conv = async (cnpj: string) => (await q(`insert into prospeccao_conversas(cnpj) values ('${cnpj}') returning id`))[0].id as string;
  const mail = async (c: string, dir: string, st: string, corpo = "") => (await q(`insert into prospeccao_emails(conversa_id,direcao,status_envio,corpo_texto) values ('${c}','${dir}','${st}',$$${corpo}$$) returning id`))[0].id as string;
  const enviar = (id: string) => db.exec(`update prospeccao_emails set status_envio='enviado' where id='${id}'`);

  const c1 = await conv("11");
  await db.exec("select prospeccao_texto_registrar('11','pl_1','plasticos','Texto A')");
  await db.exec("select prospeccao_texto_registrar('11','pl_1','plasticos','Texto B')"); // substitui o aberto
  assert.equal((await q("select count(*)::int n from prospeccao_textos_usos"))[0].n, 1);
  await enviar(await mail(c1, "saida", "aprovado", "Texto B editado"));
  let u = (await q("select * from prospeccao_textos_usos where cnpj='11'"))[0];
  assert.deepEqual([u.texto_enviado, u.mudou, u.respondeu], ["Texto B editado", true, false]);
  await mail(c1, "entrada", "recebido", "Oi");
  u = (await q("select * from prospeccao_textos_usos where cnpj='11'"))[0];
  assert.equal(u.respondeu, true);
  const cont = await q("select variacao_id, usos::int usos from prospeccao_texto_contagem()");
  assert.deepEqual(cont, [{ variacao_id: "pl_1", usos: 1 }]);

  const c2 = await conv("22");
  await db.exec("select prospeccao_texto_registrar('22','pl_1','plasticos','Igual')");
  await enviar(await mail(c2, "saida", "aprovado", "  Igual "));
  assert.equal((await q("select mudou from prospeccao_textos_usos where cnpj='22'"))[0].mudou, false, "só espaço: não mudou");

  const c3 = await conv("33");
  await db.exec("select prospeccao_texto_registrar('33','pl_1','plasticos','X'); update parametros_sistema set valor='\"sim\"' where chave='PROSPECCAO_MODO_TESTE_PESSOA'");
  await enviar(await mail(c3, "saida", "aprovado", "Y"));
  assert.equal((await q("select enviado_em from prospeccao_textos_usos where cnpj='33'"))[0].enviado_em, null, "modo teste não conta");

  await db.exec(sql("rollback/rollback-20261230-1700-primeiro-contato-colecao.sql"));
  assert.equal((await q("select to_regclass('prospeccao_textos_usos') t"))[0].t, null);
});
