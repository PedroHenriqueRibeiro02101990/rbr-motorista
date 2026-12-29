// node --test supabase/functions/_shared/prospeccaoRoboMarca.test.ts
// Prova, num Postgres em memoria (PGlite), o gatilho da migration 20261229-1000: a marca do robo em "nao contatar" nao esconde ninguem para sempre.
// Sem @electric-sql/pglite instalado o teste e ignorado (a CI nao o tem; rode local com: npm i --no-save @electric-sql/pglite).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

let PGlite: (new () => { exec(sql: string): Promise<unknown>; query(sql: string): Promise<{ rows: Record<string, unknown>[] }> }) | null = null;
try { PGlite = (await import("@electric-sql/pglite" as string)).PGlite; } catch { PGlite = null; }

const mig = readFileSync(new URL("../../migrations/20261229-1000-robo-email-textos-e-travas.sql", import.meta.url), "utf8");
const gatilho = mig.slice(mig.indexOf("-- inicio:robo_marca"), mig.indexOf("-- fim:robo_marca"));

test("marca do robo: so segura a empresa durante a sequencia; resposta e fim sem resposta liberam; sair bloqueia de vez", { skip: !PGlite }, async () => {
  const db = new PGlite!();
  await db.exec(`
    create table public.prospeccao_empresas (id serial primary key, cnpj text not null, status text not null);
    create table public.prospeccao_nao_contatar (id serial primary key, tipo text not null, valor text not null, motivo text, unique (tipo, valor));
    ${gatilho}
    create trigger t after insert or update of status on public.prospeccao_empresas for each row execute function public.prospeccao_robo_marcar_empresa();
  `);
  const marca = async (c: string) => (await db.query(`select motivo from public.prospeccao_nao_contatar where tipo='cnpj' and valor='${c}'`)).rows[0]?.motivo ?? null;
  const novo = async (c: string, st: string) => { await db.exec(`insert into public.prospeccao_empresas (cnpj, status) values ('${c}','qualificado')`); await db.exec(`update public.prospeccao_empresas set status='${st}' where cnpj='${c}'`); };
  const mover = (c: string, st: string) => db.exec(`update public.prospeccao_empresas set status='${st}' where cnpj='${c}'`);

  // 1) respondeu com interesse: durante a sequencia fica marcada, ao responder a marca some e o vendedor enxerga a empresa
  const a = "11111111000191";
  await novo(a, "em_contato"); assert.equal(await marca(a), "robo_email");
  await mover(a, "respondeu"); assert.equal(await marca(a), null);
  await mover(a, "quente"); assert.equal(await marca(a), null);

  // 2) sequencia acabou sem resposta: repouso libera a empresa de volta para a fila
  const b = "22222222000191";
  await novo(b, "em_contato"); assert.equal(await marca(b), "robo_email");
  await mover(b, "repouso"); assert.equal(await marca(b), null);

  // 3) sair ou reclamacao: bloqueio de vez (motivo 'sair', que o robo trata como pedido real), e nada solta depois
  const c = "33333333000191";
  await novo(c, "em_contato"); await mover(c, "descadastrado"); assert.equal(await marca(c), "sair");
  await mover(c, "repouso"); assert.equal(await marca(c), "sair");

  // um "nao contatar" que a pessoa pediu antes nao e apagado pelo robo
  const d = "44444444000191";
  await db.exec(`insert into public.prospeccao_nao_contatar (tipo, valor, motivo) values ('cnpj','${d}','pediu para nao ligar')`);
  await novo(d, "em_contato"); await mover(d, "repouso");
  assert.equal(await marca(d), "pediu para nao ligar");
});
