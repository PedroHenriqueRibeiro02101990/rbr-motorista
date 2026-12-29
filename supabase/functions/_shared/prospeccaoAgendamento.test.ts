// node --test supabase/functions/_shared/prospeccaoAgendamento.test.ts
// Prova (PGlite, com cron/net/vault de mentira) que os 2 jobs do robo so chamam a funcao quando a chave certa esta "sim", e que o modo teste nao muda isso.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

type Db = { exec(sql: string): Promise<unknown>; query(sql: string): Promise<{ rows: Record<string, unknown>[] }> };
let PGlite: (new () => Db) | null = null;
try { PGlite = (await import("@electric-sql/pglite" as string)).PGlite; } catch { PGlite = null; }
const mig = readFileSync(new URL("../../migrations/20261229-1300-robo-email-agendamento.sql", import.meta.url), "utf8");

test("agendamento do robo: cada job so age com a chave certa em 'sim'", { skip: !PGlite }, async () => {
  const db = new PGlite!();
  await db.exec(`
    create schema cron; create schema net; create schema vault;
    create table cron.job (jobid serial, jobname text, schedule text, command text);
    create function cron.schedule(n text, s text, c text) returns bigint language sql as $$ insert into cron.job (jobname, schedule, command) values (n, s, c) returning jobid::bigint $$;
    create function cron.unschedule(n text) returns boolean language sql as $$ delete from cron.job where jobname = n returning true $$;
    create table vault.decrypted_secrets (name text, decrypted_secret text); insert into vault.decrypted_secrets values ('sync_documentos_secret', 'x');
    create table public.chamadas (url text);
    create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int) returns int language sql as $$ insert into public.chamadas values (url) returning 1 $$;
    create table public.parametros_sistema (chave text primary key, valor jsonb);
  `);
  await db.exec(mig.replace("set local lock_timeout = '8s';", ""));
  const jobs = (await db.query(`select jobname, schedule, command from cron.job order by jobname`)).rows as { jobname: string; schedule: string; command: string }[];
  assert.deepEqual(jobs.map((j) => j.jobname), ["prospeccao-enviar-5min", "prospeccao-ler-5min"]);
  assert.ok(jobs.every((j) => /1-5$/.test(j.schedule)), "so segunda a sexta");
  assert.ok(jobs.every((j) => /x-sync-secret/.test(j.command) && /Authorization.*Bearer eyJ/.test(j.command)), "manda o segredo e a chave anon (verify_jwt ligado)");
  assert.ok(jobs.every((j) => !/service_role/.test(j.command)), "nunca a chave service_role no job");
  const rodar = async (nome: string) => { await db.exec(`delete from public.chamadas`); await db.exec(jobs.find((j) => j.jobname === nome)!.command); return (await db.query(`select url from public.chamadas`)).rows.map((r) => String(r.url).split("/").pop()); };
  const flags = (e: string, l: string, teste = "sim") => db.exec(`delete from public.parametros_sistema; insert into public.parametros_sistema values ('PROSPECCAO_ENVIO_LIBERADO','"${e}"'),('PROSPECCAO_LEITURA_LIBERADA','"${l}"'),('PROSPECCAO_MODO_TESTE','"${teste}"')`);

  await flags("nao", "nao");   assert.deepEqual(await rodar("prospeccao-enviar-5min"), []); assert.deepEqual(await rodar("prospeccao-ler-5min"), []);   // tudo desligado: nada
  await flags("sim", "nao");   assert.deepEqual(await rodar("prospeccao-enviar-5min"), ["prospeccao-enviar"]); assert.deepEqual(await rodar("prospeccao-ler-5min"), []);   // so envio: leitura nao roda
  await flags("nao", "sim");   assert.deepEqual(await rodar("prospeccao-enviar-5min"), ["prospeccao-enviar"]); assert.deepEqual(await rodar("prospeccao-ler-5min"), ["prospeccao-ler"]); // leitura ligada: ler roda e o enviar roda so p/ confirmacao de descadastro
  await flags("sim", "sim", "nao"); assert.deepEqual(await rodar("prospeccao-ler-5min"), ["prospeccao-ler"]);
  // sem nenhuma chave cadastrada: nada
  await db.exec(`delete from public.parametros_sistema`); assert.deepEqual(await rodar("prospeccao-enviar-5min"), []);
});
