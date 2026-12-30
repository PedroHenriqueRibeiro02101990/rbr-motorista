// node --test supabase/functions/_shared/prospeccaoFilaBase.test.ts
// Roda a funcao prospeccao_robo_fila_base (migration 20261229-1100) num Postgres em memoria (PGlite) com tabelas minimas.
// Sem @electric-sql/pglite instalado o teste e ignorado (a CI nao o tem; local: npm i --no-save @electric-sql/pglite).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

type Db = { exec(sql: string): Promise<unknown>; query(sql: string): Promise<{ rows: Record<string, unknown>[] }> };
let PGlite: (new () => Db) | null = null;
try { PGlite = (await import("@electric-sql/pglite" as string)).PGlite; } catch { PGlite = null; }
const mig = readFileSync(new URL("../../migrations/20261229-1100-robo-fila-da-base.sql", import.meta.url), "utf8");
const mig2 = readFileSync(new URL("../../migrations/20261230-0900-robo-fila-dominio-so-entre-fortes.sql", import.meta.url), "utf8");

async function montar(migFila: string): Promise<Db> {
  const db = new PGlite!();
  await db.exec(`
    create schema auth; create function auth.role() returns text language sql as $$ select 'service_role'::text $$;
    create type public.papel_pessoa as enum ('gestor_rbr','operacao'); create function public.current_papel() returns public.papel_pessoa language sql as $$ select null::public.papel_pessoa $$;
    create table public.prospeccao_base (cnpj text primary key, razao_social text, nome_fantasia text, segmento_rbr text, cnae_principal text, municipio text, uf text, site_encontrado text, telefone1 text,
      veiculo_provavel text, site_confianca text, site_cita_empresa boolean, site_no_ar boolean, pontuacao int, classe text, gigante boolean default false, melhor_email text, melhor_email_mx boolean, email_verificado text, email_receita text, email_contador boolean, restricao text, dominio_email text);
    create table public.prospeccao_empresas (id uuid primary key default gen_random_uuid(), razao_social text, nome_fantasia text, cnpj text unique, cnae text, segmento text, cidade text, uf text, site text, telefone text, veiculo_provavel text, criterios jsonb, pontuacao int, classe text, penalidade_risco boolean, status text, origem_contato text);
    create table public.prospeccao_contatos (id uuid primary key default gen_random_uuid(), empresa_id uuid, nome text, email text, tipo_email text, validacao_status text, validado_em timestamptz, origem_contato text);
    create table public.prospeccao_trabalho (cnpj text primary key);
    create table public.prospeccao_toques (id serial, cnpj text, canal text, resultado text);
    create table public.prospeccao_nao_contatar (id serial, tipo text, valor text, motivo text);
    create table public.prospeccao_bloqueio (id serial, tipo text, valor text);
    create table public.clientes (id serial, cnpj text, deleted_at timestamptz);
    ${mig.slice(mig.indexOf("create or replace function"), mig.indexOf("revoke all on function public.prospeccao_dominio_publico"))}
    ${migFila.slice(migFila.indexOf("create or replace function public.prospeccao_robo_fila_base"), migFila.indexOf("revoke all on function public.prospeccao_robo_fila_base"))}
  `);
  return db;
}

test("fila do robo: maior nota primeiro, filtros, um por dominio, sem duplicar e so como qualificado", { skip: !PGlite }, async () => {
  const db = await montar(mig);
  const base = (cnpj: string, nota: number, email: string, extra = "") => db.exec(
    `insert into public.prospeccao_base (cnpj, razao_social, segmento_rbr, pontuacao, classe, melhor_email, melhor_email_mx, email_verificado, veiculo_provavel, email_receita, email_contador, site_encontrado, site_confianca, site_cita_empresa, site_no_ar) values ('${cnpj}','Empresa ${cnpj}','metalurgia',${nota},'${nota >= 70 ? "A" : "B"}','${email}',true,'valido','graneleiro/aberta','contador@x.com',false, '${email.split("@")[1]}', 'confirmado_site', true, true) ${extra}`);
  await base("00000000000001", 60, "contato@baixa.com.br");
  await base("00000000000002", 88, "vendas@alta.com.br");
  await base("00000000000003", 75, "vendas2@alta.com.br");          // mesmo dominio da 2: sai (fica 1 por dominio)
  await base("00000000000004", 80, "x@cliente.com.br");             // cliente atual
  await base("00000000000005", 79, "x@naocontatar.com.br");         // nao contatar
  await base("00000000000006", 78, "x@contabil.com.br");            // melhor e-mail e o da Receita e e de contador
  await db.exec(`update public.prospeccao_base set email_receita='x@contabil.com.br', email_contador=true where cnpj='00000000000006'`);
  await base("00000000000007", 77, "x@vendedor.com.br");            // ja com vendedor
  await base("00000000000008", 70, "empresa8@gmail.com"); await base("00000000000009", 65, "empresa9@gmail.com");   // dominio publico: as duas entram
  await base("00000000000010", 99, "x@outrafirma.com.br"); await db.exec(`update public.prospeccao_base set site_encontrado='advocacia.com.br' where cnpj='00000000000010'`);   // site de OUTRA firma: sem prova, fica fora
  await base("00000000000011", 98, "y@provavel.com.br"); await db.exec(`update public.prospeccao_base set site_confianca='provavel' where cnpj='00000000000011'`);   // site so "provavel": sem prova
  await db.exec(`insert into public.clientes (cnpj) values ('00.000.000/0000-04'); insert into public.prospeccao_nao_contatar (tipo, valor, motivo) values ('cnpj','00000000000005','sair'); insert into public.prospeccao_trabalho values ('00000000000007')`);

  const sim = (await db.query(`select public.prospeccao_robo_fila_base(10, true) r`)).rows[0].r as { simulacao: boolean; entrariam: number; amostra: { nota: number }[] };
  assert.equal(sim.simulacao, true); assert.equal(sim.entrariam, 4); assert.equal((sim as unknown as { sem_prova_para_conferir: number }).sem_prova_para_conferir, 2);
  assert.deepEqual(sim.amostra.map((a) => a.nota), [88, 70, 65, 60]);                                  // maior nota primeiro
  assert.equal((await db.query(`select count(*)::int n from public.prospeccao_empresas`)).rows[0].n, 0); // simular nao grava

  const real = (await db.query(`select public.prospeccao_robo_fila_base(10, false) r`)).rows[0].r as { entraram: number };
  assert.equal(real.entraram, 4);
  const emp = (await db.query(`select cnpj, status, veiculo_provavel, classe from public.prospeccao_empresas order by pontuacao desc`)).rows;
  assert.deepEqual(emp.map((e) => e.cnpj), ["00000000000002", "00000000000008", "00000000000009", "00000000000001"]);
  assert.ok(emp.every((e) => e.status === "qualificado" && e.veiculo_provavel === "graneleiro"));
  const con = (await db.query(`select email, tipo_email, validacao_status from public.prospeccao_contatos order by email`)).rows;
  assert.equal(con.length, 4); assert.ok(con.every((c) => c.validacao_status === "verificado"));
  assert.equal(con.find((c) => c.email === "vendas@alta.com.br")!.tipo_email, "generico");
  // repetir nao duplica
  const de_novo = (await db.query(`select public.prospeccao_robo_fila_base(10, false) r`)).rows[0].r as { entraram: number };
  assert.equal(de_novo.entraram, 0);
  assert.equal((await db.query(`select count(*)::int n from public.prospeccao_empresas`)).rows[0].n, 4);
});

test("fila do robo (correcao 30/12): empresa SEM prova no mesmo dominio nao toma a vaga de quem TEM prova", { skip: !PGlite }, async () => {
  const mk = async (m: string) => {
    const db = await montar(m);
    const ins = (cnpj: string, nota: number, email: string, site: string, conf: string) => db.exec(
      `insert into public.prospeccao_base (cnpj, razao_social, segmento_rbr, pontuacao, classe, melhor_email, melhor_email_mx, email_verificado, site_encontrado, site_confianca, site_cita_empresa, site_no_ar) values ('${cnpj}','R','atacadistas',${nota},'A','${email}',true,'valido','${site}','${conf}',true,true)`);
    await ins("00000000000021", 90, "a@dupla.com.br", "outro.com.br", "confirmado_site");   // nota maior, mas o site e de outra firma: sem prova
    await ins("00000000000022", 80, "b@dupla.com.br", "dupla.com.br", "confirmado_site");   // mesmo dominio, COM prova
    return ((await db.query(`select public.prospeccao_robo_fila_base(10, true) r`)).rows[0].r as { entrariam: number }).entrariam;
  };
  assert.equal(await mk(mig), 0);   // antes: a sem prova tomava a vaga e a com prova saia
  assert.equal(await mk(mig2), 1);  // agora: entra a com prova
});

// ---- 30/12: o gatilho de pontuacao zerava nota e faixa das empresas carregadas (robo so prepara A/B) ------------------------------------
const mig3 = readFileSync(new URL("../../migrations/20261230-1900-robo-fila-nota-e-faixa-da-base.sql", import.meta.url), "utf8");
const GATILHO = `
  create function public.trg_fn_prospeccao_empresa_pontuar() returns trigger language plpgsql as $$
  begin new.pontuacao := 0; new.classe := 'C'; return new; end $$;   -- criterios vazio: nota 0, faixa C (igual ao banco real)
  create trigger trg_prospeccao_empresa_pontuar before insert or update of criterios, penalidade_risco on public.prospeccao_empresas for each row execute function public.trg_fn_prospeccao_empresa_pontuar();`;
const baseA = (db: Db) => db.exec(`
  insert into public.prospeccao_base (cnpj, razao_social, segmento_rbr, pontuacao, classe, melhor_email, melhor_email_mx, email_verificado, site_encontrado, site_confianca, site_cita_empresa, site_no_ar)
  values ('00000000000031','Alta','atacadistas',83,'A','a@alta31.com.br',true,'valido','alta31.com.br','confirmado_site',true,true),
         ('00000000000032','Media','atacadistas',60,'B','b@media32.com.br',true,'valido','media32.com.br','confirmado_site',true,true)`);

test("carga grava nota e faixa da base (o gatilho de pontuacao nao zera)", { skip: !PGlite }, async () => {
  const db = await montar(mig3.slice(mig3.indexOf("create or replace function public.prospeccao_robo_fila_base")));
  await db.exec(GATILHO); await baseA(db);
  await db.query(`select public.prospeccao_robo_fila_base(10, false)`);
  const r = (await db.query(`select cnpj, pontuacao, classe from public.prospeccao_empresas order by cnpj`)).rows;
  assert.deepEqual(r.map((x) => `${x.cnpj}:${x.pontuacao}:${x.classe}`), ["00000000000031:83:A", "00000000000032:60:B"]);
});

test("conserto das empresas ja carregadas com a funcao antiga (nota 0, faixa C) devolve nota e faixa da base e nao mexe nas outras", { skip: !PGlite }, async () => {
  const db = await montar(mig2);   // funcao ANTIGA (20261230-0900)
  await db.exec(GATILHO); await baseA(db);
  await db.query(`select public.prospeccao_robo_fila_base(10, false)`);
  assert.deepEqual((await db.query(`select distinct classe from public.prospeccao_empresas`)).rows.map((x) => x.classe), ["C"]);  // o defeito
  await db.exec(`insert into public.prospeccao_empresas (cnpj, razao_social, status, origem_contato, criterios, pontuacao, classe) values ('00000000000099','Antiga','qualificado','outra origem','{}'::jsonb,41,'C')`);
  await db.exec(mig3.slice(mig3.lastIndexOf("-- (2) conserta")));
  const r = (await db.query(`select cnpj, pontuacao, classe from public.prospeccao_empresas order by cnpj`)).rows;
  assert.deepEqual(r.map((x) => `${x.cnpj}:${x.pontuacao}:${x.classe}`), ["00000000000031:83:A", "00000000000032:60:B", "00000000000099:0:C"]);  // a de outra origem fica como estava (o gatilho zerou na inclusao do teste)
});
