import { test } from "node:test";
import assert from "node:assert/strict";
import { loginDeTeste } from "./recusaTeste.ts";
const fake = (a: unknown, t: unknown, erro = false) => ({ rpc: (n: string) => Promise.resolve(erro ? { data: null, error: { message: "x" } } : { data: n === "eh_somente_leitura" ? a : t, error: null }) });
test("gestor comum passa", async () => assert.equal(await loginDeTeste(fake(false, false)), false));
test("auditor é recusado", async () => assert.equal(await loginDeTeste(fake(true, false)), true));
test("testador é recusado", async () => assert.equal(await loginDeTeste(fake(false, true)), true));
test("erro na pergunta recusa", async () => assert.equal(await loginDeTeste(fake(false, false, true)), true));
