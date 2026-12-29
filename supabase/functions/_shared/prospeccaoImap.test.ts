// node --test --experimental-strip-types supabase/functions/_shared/prospeccaoImap.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { aspas, codificarPasta, decodificarCabecalho, decodificarNomes, decodificarPasta, ErroImap, ImapSimples, lerValores, type ConexaoCrua } from "./prospeccaoImap.ts";

const enc = new TextEncoder(), dec = new TextDecoder();
type Resp = string | Uint8Array | null; // null = servidor fecha
/** Servidor de mentira: devolve no maximo `corte` bytes por leitura (pacotes picados) e falha se escreverem com leitura pendente. */
function servidor(responder: (cmd: string, vez: number) => Resp | undefined, corte = 7, saudacao: Resp = "* OK pronto\r\n") {
  const enviados: string[] = [];
  let vezes = 0;
  const abrir = (): Promise<ConexaoCrua> => {
    const vez = ++vezes;
    let fila: Uint8Array = new Uint8Array(0), fechou = false, lendo = false, solta: (() => void) | null = null;
    const por = (r: Resp | undefined) => { if (r === null) fechou = true; else if (r !== undefined) { const b = typeof r === "string" ? enc.encode(r) : r, n = new Uint8Array(fila.length + b.length); n.set(fila); n.set(b, fila.length); fila = n; } solta?.(); };
    por(saudacao);
    return Promise.resolve({
      read: async (b) => { lendo = true; while (!fila.length && !fechou) await new Promise<void>((r) => { solta = r; }); lendo = false; if (!fila.length) return null; const q = Math.min(corte, fila.length, b.length); b.set(fila.subarray(0, q)); fila = fila.slice(q); return q; },
      write: (b) => { assert.equal(lendo, false, "escreveu com leitura pendente"); const t = dec.decode(b); enviados.push(t); por(responder(t, vez)); return Promise.resolve(b.length); },
      close: () => { fechou = true; solta?.(); },
    });
  };
  return { enviados, abrir, vezes: () => vezes };
}
const CAP = "* CAPABILITY IMAP4rev1 ID IDLE UIDPLUS MOVE SPECIAL-USE\r\n";
const padrao = (t: string, extra: Record<string, string> = {}): string | undefined => {
  const [tag, cmd, sub] = t.trim().split(" ");
  const nome = cmd === "UID" ? `UID ${sub}` : cmd;
  return `${cmd === "CAPABILITY" ? CAP : extra[nome] ?? ""}${tag} OK feito\r\n`;
};
const cliente = (s: { abrir: () => Promise<ConexaoCrua> }, prazoMs = 2000) => new ImapSimples({ abrir: s.abrir, usuario: "caixa@x", senha: 'SEG"REDO', prazoMs, esperaMs: 1 });

test("entra na ordem que a Hostinger aceitou: CAPABILITY, LOGIN; nunca ID; e nao guarda usuario nem senha", async () => {
  const s = servidor((t) => padrao(t)), c = cliente(s);
  await c.conectar(); await c.sair();
  assert.deepEqual(s.enviados.map((x) => x.split(" ")[1].trim()), ["CAPABILITY", "LOGIN", "CAPABILITY", "LOGOUT"]);
  assert.equal(s.enviados[1], 'a2 LOGIN "caixa@x" "SEG\\"REDO"\r\n');
  assert.doesNotMatch(c.caminho.join("\n"), /SEG|caixa@x/);
  assert.equal(c.tem("IDLE"), true);
});
test("senha recusada: diz senha e nao tenta de novo", async () => {
  const s = servidor((t) => t.includes("LOGIN") ? "a2 NO [AUTHENTICATIONFAILED] Authentication failed.\r\n" : padrao(t));
  await assert.rejects(cliente(s).conectar(), (e) => e instanceof ErroImap && e.falha === "senha");
  assert.equal(s.vezes(), 1);
});
test("conexao que cai: tenta so mais uma vez; NO temporario no login nao vira senha", async () => {
  const cai1 = servidor((t, vez) => vez === 1 && t.includes("LOGIN") ? null : padrao(t)), c = cliente(cai1);
  await c.conectar();
  assert.equal(cai1.vezes(), 2); assert.ok(c.caminho.some((l) => l.startsWith("caiu")));
  const sempre = servidor(() => null);
  await assert.rejects(cliente(sempre).conectar(), (e) => e instanceof ErroImap && e.falha === "fechada" && e.caminho.length > 3);
  assert.equal(sempre.vezes(), 2);
  await assert.rejects(cliente(servidor((t) => t.includes("LOGIN") ? "a2 NO [UNAVAILABLE] Internal error\r\n" : padrao(t))).conectar(), (e) => e instanceof ErroImap && e.falha === "outro");
  await assert.rejects(cliente(servidor((t) => t.includes("LOGIN") ? "* BYE IMAP access is disabled for this account\r\n" : padrao(t))).conectar().finally(() => {}), (e) => e instanceof ErroImap);
});
test("servidor mudo: estoura o prazo e fecha", async () => {
  await assert.rejects(cliente(servidor((t) => t.includes("LOGIN") ? undefined : padrao(t)), 40).conectar(), (e) => e instanceof ErroImap && e.falha === "tempo");
  await assert.rejects(cliente({ abrir: () => new Promise(() => {}) }, 40).conectar(), (e) => e instanceof ErroImap && e.falha === "tempo");
});
test("literais: conteudo com parenteses, aspas, CRLF, '{9}' e acento nao confunde a leitura", async () => {
  const corpo = enc.encode('Olá) "x" (UID 99 {9}\r\na4 OK mentira\r\n* 1 FETCH (UID 7)\r\nção {3}');
  const ini = enc.encode(`* 3 FETCH (UID 42 FLAGS (\\Seen) BODY[]<0> {${corpo.length}}\r\n`), fim = enc.encode(")\r\n* 4 FETCH (FLAGS (\\Recent))\r\na5 OK fim\r\n");
  const tudo = new Uint8Array([...ini, ...corpo, ...fim]);
  for (const corte of [1, 5, 65536]) {
    const s = servidor((t) => t.includes("BODY.PEEK[]") ? tudo : t.includes("RFC822.SIZE") ? `* 3 FETCH (RFC822.SIZE ${corpo.length} UID 42)\r\na4 OK\r\n` : padrao(t), corte), c = cliente(s);
    await c.conectar();
    const r = await c.baixar(42, 1000);
    assert.deepEqual(r, { bytes: corpo, cortado: false });
  }
});
test("mensagem maior que o limite vem cortada e marcada", async () => {
  const s = servidor((t) => t.includes("BODY.PEEK[]") ? `* 1 FETCH (UID 1 BODY[]<0> {10}\r\n0123456789)\r\n${t.split(" ")[0]} OK\r\n` : t.includes("RFC822.SIZE") ? `* 1 FETCH (UID 1 RFC822.SIZE 50)\r\n${t.split(" ")[0]} OK\r\n` : padrao(t)), c = cliente(s);
  await c.conectar();
  const r = await c.baixar(1, 10);
  assert.equal(r.cortado, true); assert.equal(r.bytes.length, 10);
});
test("pastas: aspas, literal, acento e uso especial", async () => {
  const s = servidor((t) => padrao(t, { LIST: '* LIST (\\HasNoChildren \\Sent) "." "INBOX.Itens &- Env"\r\n* LIST () "." {13}\r\nINBOX.Lixo&-A\r\n* LIST (\\Noselect) "/" x\r\n* LIST (\\HasNoChildren) "." INBOX.Exclu&AO0-dos\r\n* OK aviso {5}\r\n' })), c = cliente(s);
  await c.conectar();
  assert.deepEqual((await c.listar()).map((p) => [p.path, p.specialUse]), [["INBOX.Itens & Env", "\\Sent"], ["INBOX.Lixo&A", null], ["INBOX.Excluídos", null]]);
  for (const n of ["Itens Excluídos", "A&B", "日本", "😀 ok"]) assert.equal(decodificarPasta(codificarPasta(n)), n);
  assert.equal(codificarPasta("Itens Excluídos"), "Itens Exclu&AO0-dos");
});
test("nada de comando injetado por quebra de linha", () => { assert.throws(() => aspas("x\r\na9 DELETE INBOX")); assert.equal(aspas('a"\\'), '"a\\"\\\\"'); });
test("abre em somente leitura por padrao e so apaga a mensagem pedida", async () => {
  const s = servidor((t) => padrao(t, { EXAMINE: "* 3 EXISTS\r\n* OK [UIDVALIDITY 7] ok\r\n* OK [UIDNEXT 12] ok\r\n" })), c = cliente(s);
  await c.conectar();
  assert.deepEqual(await c.abrirPasta("INBOX"), { path: "INBOX", uidValidity: 7, uidNext: 12, total: 3, somenteLeitura: true });
  await c.apagar(11);
  assert.deepEqual(s.enviados.slice(-2).map((x) => x.slice(x.indexOf(" ") + 1)), ["UID STORE 11 +FLAGS (\\Deleted)\r\n", "UID EXPUNGE 11\r\n"]);
  c.capacidades.delete("UIDPLUS"); await c.apagar(11);
  assert.match(s.enviados.at(-1)!, /STORE/); // sem UIDPLUS nunca manda EXPUNGE geral
});
test("comandos pedidos ao mesmo tempo saem um de cada vez", async () => {
  const s = servidor((t) => padrao(t, { "UID SEARCH": "* SEARCH 3 5\r\n" })), c = cliente(s);
  await c.conectar();
  assert.deepEqual(await Promise.all([c.todas(), c.todas(), c.procurarMessageId("a@b")]), [[3, 5], [3, 5], [3, 5]]);
});
test("valores: NIL, listas dentro de listas e resposta cortada", () => {
  assert.deepEqual(lerValores({ trechos: ["(A (B NIL) BODY[HEADER.FIELDS (FROM TO)] {2}", ")"], literais: [new Uint8Array([1, 2])] }), [["A", ["B", null], "BODY[HEADER.FIELDS (FROM TO)]", new Uint8Array([1, 2])]]);
  assert.throws(() => lerValores({ trechos: ["(A"], literais: [] }));
});
test("assunto e nome com acento: base64, Q, latin1, letra partida; nome nao se passa por endereco", () => {
  assert.equal(decodificarCabecalho("=?utf-8?b?Q290YcOnw6NvIFPDo28gUGF1bG8=?="), "Cotação São Paulo");
  assert.equal(decodificarCabecalho("Re: =?ISO-8859-1?Q?Cota=E7=E3o_urgente?= hoje"), "Re: Cotação urgente hoje");
  assert.equal(decodificarCabecalho("=?utf-8?B?Q290YcM=?= =?utf-8?B?p8Ojbw==?="), "Cotação");
  assert.equal(decodificarCabecalho("sem nada = ? e =?x-nao-existe?Q?a?="), "sem nada = ? e =?x-nao-existe?Q?a?=");
  assert.equal(decodificarNomes("=?utf-8?Q?Jo=C3=A3o_=3Cfalso=40x.com=3E?= <joao@cliente.com>").match(/[^\s<>]+@[^\s<>]+/)![0], "joao@cliente.com");
});
