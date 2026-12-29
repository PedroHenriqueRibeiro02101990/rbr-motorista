import { test } from "node:test";
import assert from "node:assert/strict";
import { tratar, type Deps } from "./limparArquivosTeste.ts";

function deps(ok = true) {
  const rem: string[] = [];
  const d: Deps = { segredoOk: async (s) => ok && s === "certo", listar: async () => [{ bucket: "b", nome: "x.pdf" }], remover: async (_b, n) => { rem.push(...n); return true; } };
  return { d, rem };
}
const post = (h: Record<string, string>, body = "{}") => new Request("http://x", { method: "POST", headers: h, body });

test("sem credencial: 401 e nada apagado", async () => {
  const { d, rem } = deps();
  assert.equal((await tratar(post({}, '{"apagar":true}'), d)).status, 401);
  assert.equal((await tratar(post({ "x-sync-secret": "errado" }, '{"apagar":true}'), d)).status, 401);
  assert.equal(rem.length, 0);
});
test("GET recusado", async () => {
  assert.equal((await tratar(new Request("http://x"), deps().d)).status, 405);
});
test("com segredo mas sem apagar:true é só ensaio", async () => {
  const { d, rem } = deps();
  const r = await tratar(post({ "x-sync-secret": "certo" }), d);
  const j = await r.json();
  assert.equal(j.ensaio, true); assert.equal(rem.length, 0);
});
test("apagar:true com segredo apaga só a lista do banco", async () => {
  const { d, rem } = deps();
  const j = await (await tratar(post({ "x-sync-secret": "certo" }, '{"apagar":true,"nome":"outro.pdf"}'), d)).json();
  assert.equal(j.ok, true); assert.deepEqual(rem, ["x.pdf"]);
});
