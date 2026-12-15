// node --test supabase/functions/_shared/testador.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { motivoBloqueioTestador, podeEmitir } from "./testador.ts";

test("gestor nunca é barrado pela trava do testador", () => {
  assert.equal(motivoBloqueioTestador("gestor_rbr", null, "producao"), null);
});

test("testador: só operação de teste em homologação", () => {
  const ok = { eh_teste: true, homologacao: true };
  assert.equal(motivoBloqueioTestador("testador", ok, "homologacao"), null);
  assert.equal(typeof motivoBloqueioTestador("testador", ok, "producao"), "string");
  assert.equal(typeof motivoBloqueioTestador("testador", { eh_teste: true, homologacao: false }, "homologacao"), "string");
  assert.equal(typeof motivoBloqueioTestador("testador", { eh_teste: false, homologacao: true }, "homologacao"), "string");
  assert.equal(typeof motivoBloqueioTestador("testador", null, "homologacao"), "string");
});

test("quem pode chamar as funções de emissão", () => {
  assert.equal(podeEmitir("gestor_rbr"), true);
  assert.equal(podeEmitir("testador"), true);
  assert.equal(podeEmitir("auditor"), false);
  assert.equal(podeEmitir("comercial"), false);
  assert.equal(podeEmitir(null), false);
});
