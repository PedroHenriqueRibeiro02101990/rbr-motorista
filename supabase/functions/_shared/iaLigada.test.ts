// node --test supabase/functions/_shared/iaLigada.test.ts
// Prova a migration 20261230-1400 no PGlite (sem ele instalado é ignorado): quando a tela pode dizer que a IA está ligada.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const pg = await import("@electric-sql/pglite").catch(() => null);
const sql = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const NOME = "20261230-1400-ia-ligada-ou-nao.sql";

test("ia_ligada acompanha a fila; rollback tira o campo", { skip: !pg }, async () => {
  const db = new pg!.PGlite();
  await db.exec(`create table prospeccao_caixas(id uuid primary key, endereco text, segredo_senha text);
    create table parametros_sistema(chave text primary key, valor jsonb);
    create table prospeccao_ia_pedidos(tipo text default 'caixa', status text, atualizado_em timestamptz default now());
    create function prospeccao_trab_papel() returns text language sql as $$ select 'gestor' $$;
    create function prospeccao_trab_caixa_envio() returns uuid language sql as $$ select id from prospeccao_caixas limit 1 $$;
    create function prospeccao_segredo(text) returns text language sql as $$ select 'x' $$;
    insert into prospeccao_caixas values (gen_random_uuid(), 'a@empresa.exemplo', 's');`);
  await db.exec(sql(`migrations/${NOME}`));
  const estado = async () => ((await db.query("select prospeccao_trab_envio_estado() e")).rows[0] as any).e;
  const fila = async (...l: [string, string][]) => { await db.exec("delete from prospeccao_ia_pedidos"); for (const [s, ha] of l) await db.query("insert into prospeccao_ia_pedidos(status, atualizado_em) values ($1, now() - $2::interval)", [s, ha]); return (await estado()).ia_ligada.caixa; };
  assert.equal(await fila(), false, "nunca respondeu");
  assert.equal(await fila(["pendente", "5 minutes"]), false);
  assert.equal(await fila(["ok", "3 days"]), true, "já respondeu e a fila está vazia");
  assert.equal(await fila(["ok", "3 days"], ["pendente", "30 seconds"]), true);
  assert.equal(await fila(["ok", "3 days"], ["pendente", "5 minutes"]), false, "parou de atender");
  assert.equal(await fila(["ok", "1 minute"], ["pendente", "5 minutes"]), true, "fila grande, mas andando");
  await db.exec("insert into prospeccao_ia_pedidos(tipo, status, atualizado_em) values ('primeiro_contato', 'pendente', now() - interval '1 hour')");
  assert.deepEqual((await estado()).ia_ligada, { caixa: true, resposta: false, primeiro_contato: false }, "cada tipo tem a sua fila");
  const e = await estado();
  assert.deepEqual([e.ligado, e.teste, e.de, e.tem_senha], [false, true, "a@empresa.exemplo", true]);
  await db.exec(sql(`rollback/rollback-${NOME}`));
  assert.equal("ia_ligada" in (await estado()), false);
});
