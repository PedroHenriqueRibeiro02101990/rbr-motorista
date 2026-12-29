// node --test --experimental-strip-types supabase/functions/_shared/prospeccaoConexao.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { classificarFalha } from "./prospeccaoConexao.ts";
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

test("tela: conexao fechada nao manda conferir a senha", () => {
  const d: Diagnostico = { conexao_nuvem_ok: true, smtp_ok: true, imap_ok: false, imap_falha: "fechada", idle_suportado: null, append_ok: null, flags_ok: null, mover_ok: null, cabecalhos_preservados: null, servidor_guarda_enviados: null, pastas: null };
  assert.match(interpretarDiagnostico(d).achados.find((x) => x.item === "Leitura (IMAP)")!.explicacao, /sem recusar a senha/);
});
