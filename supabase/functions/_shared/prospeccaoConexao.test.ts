// node --test --experimental-strip-types supabase/functions/_shared/prospeccaoConexao.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { anotador, classificarFalha, conversaSimples, testarImapCru, type ConexaoCrua } from "./prospeccaoConexao.ts";
import { interpretarDiagnostico, type Diagnostico } from "./prospeccaoCaixa.ts";

test("classifica: senha so quando houve recusa", () => {
  assert.equal(classificarFalha(Object.assign(new Error("Command failed"), { response: "2 NO [AUTHENTICATIONFAILED] Authentication failed." })), "senha");
  assert.equal(classificarFalha(Object.assign(new Error("Invalid login: 535 5.7.8 Error"), { responseCode: 535 })), "senha");
  assert.equal(classificarFalha(Object.assign(new Error("Unexpected close"), { code: "ClosedAfterConnectTLS" })), "fechada");
  assert.equal(classificarFalha(new Error("Unexpected close"), ["servidor: * BYE IMAP access is disabled for this account"]), "desligada");
  assert.equal(classificarFalha(new Error("Unexpected close"), ["servidor: 2 NO [AUTHENTICATIONFAILED] x"]), "senha");
  assert.equal(classificarFalha(new Error("tempo esgotado: IMAP connect")), "tempo");
  assert.equal(classificarFalha(new Error("invalid peer certificate: UnknownIssuer")), "certificado");
  assert.equal(classificarFalha(new Error("xyz")), "outro");
});

test("anotador nao guarda usuario nem senha", () => {
  const n = anotador();
  for (const [src, msg] of [["connection", "Established"], ["s", "* OK ready"], ["s", '2 LOGIN "caixa@x" "SEGREDO"'], ["c", "U0VHUkVETw=="], ["s", "* BYE tchau"]]) n.logger.debug({ src, msg });
  assert.deepEqual(n.caminho, ["conectou", "servidor: * OK ready", "nos: LOGIN", "servidor: * BYE tchau"]);
});

function servidor(respostas: (cmd: string) => string | null, saudacao: string | null = "* OK pronto\r\n") {
  const enviados: string[] = [], fila: (string | null)[] = [saudacao];
  const c: ConexaoCrua = {
    read: (b) => { const x = fila.shift(); if (x === undefined) return new Promise(() => {}); if (x === null) return Promise.resolve(null); const d = new TextEncoder().encode(x); b.set(d); return Promise.resolve(d.length); },
    write: (b) => { const t = new TextDecoder().decode(b); enviados.push(t); fila.push(respostas(t)); return Promise.resolve(b.length); }, close: () => {},
  };
  return { enviados, abrir: () => Promise.resolve(c) };
}
const ok = (t: string) => `${t.split(" ")[0]} OK feito\r\n`;

test("teste simples: entra, nao toca em mensagem e nao mostra a senha", async () => {
  const s = servidor(ok);
  const r = await testarImapCru(s.abrir, "caixa@x", 'SEG"REDO');
  assert.equal(r.ok, true);
  assert.deepEqual(s.enviados.map((x) => x.split(" ")[1].trim()), ["CAPABILITY", "LOGIN", "LOGOUT"]);
  assert.match(s.enviados[1], /"SEG\\"REDO"/);
  assert.doesNotMatch(JSON.stringify(r), /SEG|caixa@x/);
});
test("teste simples: diz em que ponto parou", async () => {
  const recusa = await testarImapCru(servidor((t) => t.includes("LOGIN") ? "a2 NO [AUTHENTICATIONFAILED] nao\r\n" : ok(t)).abrir, "u@x", "SEGREDO");
  assert.deepEqual([recusa.ok, recusa.etapa, classificarFalha(new Error(recusa.erro!), recusa.caminho)], [false, "login", "senha"]);
  const fecha = await testarImapCru(servidor((t) => t.includes("LOGIN") ? null : ok(t)).abrir, "u@x", "SEGREDO");
  assert.deepEqual([fecha.etapa, classificarFalha(new Error(fecha.erro!), fecha.caminho)], ["login", "fechada"]);
  const inicio = await testarImapCru(servidor(ok, null).abrir, "u@x", "SEGREDO");
  assert.deepEqual([inicio.etapa, inicio.ok], ["saudacao", false]);
  const mudo = await testarImapCru(() => new Promise(() => {}), "u@x", "SEGREDO", 30);
  assert.equal(classificarFalha(new Error(mudo.erro!), mudo.caminho), "tempo");
});
test("tela: conexao fechada nao manda conferir a senha", () => {
  const d: Diagnostico = { conexao_nuvem_ok: true, smtp_ok: true, imap_ok: false, imap_falha: "fechada", idle_suportado: null, append_ok: null, flags_ok: null, mover_ok: null, cabecalhos_preservados: null, servidor_guarda_enviados: null, pastas: null };
  assert.match(interpretarDiagnostico(d).achados.find((x) => x.item === "Leitura (IMAP)")!.explicacao, /sem recusar a senha/);
});
test("conversa simples: nunca manda ID e entra com LOGIN", async () => {
  const chamadas: unknown[][] = [];
  const cli = { commands: new Map<string, (...a: unknown[]) => Promise<unknown>>([["ID", async () => {}], ["AUTHENTICATE", async () => {}], ["LOGIN", async (...a) => { chamadas.push(a); return a[1]; }]]) };
  assert.equal(conversaSimples(cli), cli);
  assert.equal(cli.commands.has("ID"), false);
  assert.equal(await cli.commands.get("AUTHENTICATE")!("con", "caixa@x", { password: "SEGREDO" }), "caixa@x");
  assert.deepEqual(chamadas, [["con", "caixa@x", "SEGREDO"]]);
  assert.throws(() => conversaSimples({ commands: new Map() }));
});
