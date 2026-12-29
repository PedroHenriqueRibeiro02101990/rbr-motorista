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
