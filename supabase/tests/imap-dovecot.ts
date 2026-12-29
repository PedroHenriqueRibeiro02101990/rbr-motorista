// Prova do cliente IMAP contra um servidor de verdade (Dovecot local, conta inventada). Nunca aponte para as caixas da RBR.
// IMAP_HOST=localhost IMAP_PORTA=9993 IMAP_USUARIO=... IMAP_SENHA=... IMAP_CA=ca.pem deno run -A supabase/tests/imap-dovecot.ts
import { ErroImap, ImapSimples } from "../functions/_shared/prospeccaoImap.ts";
import { descobrirPastas } from "../functions/_shared/prospeccaoCaixa.ts";

const env = (n: string) => { const v = Deno.env.get(n); if (!v) throw new Error(`falta ${n}`); return v; };
const hostname = env("IMAP_HOST"), port = Number(env("IMAP_PORTA")), caCerts = [Deno.readTextFileSync(env("IMAP_CA"))];
if (hostname !== "localhost") throw new Error("este teste so roda contra localhost");
const novo = (senha = env("IMAP_SENHA")) => new ImapSimples({ abrir: () => Deno.connectTls({ hostname, port, caCerts }), usuario: env("IMAP_USUARIO"), senha });
const confere = (ok: boolean, nome: string) => { if (!ok) throw new Error(`FALHOU: ${nome}`); console.log("ok", nome); };
const igual = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);
const enc = new TextEncoder();
const msg = (id: string, corpo: string | Uint8Array) => { const c = enc.encode(`From: a@x\r\nTo: b@x\r\nSubject: =?utf-8?Q?Cota=C3=A7=C3=A3o?=\r\n continua\r\nMessage-ID: <${id}>\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n`), d = typeof corpo === "string" ? enc.encode(corpo) : corpo, r = new Uint8Array(c.length + d.length); r.set(c); r.set(d, c.length); return r; };

const c = novo();
await c.conectar();
confere(c.tem("UIDPLUS") && c.tem("MOVE") && c.tem("IDLE"), "entra e ve as capacidades");
const p = descobrirPastas(await c.listar());
confere(p.enviados === "Itens Excluídos & Enviados" && p.lixo === "Trash", "pastas pelo uso especial, com acento");
await c.anexar(p.enviados!, msg("copia@x", "cópia"), ["\\Seen"]);
await c.abrirPasta(p.enviados!);
confere((await c.flags((await c.procurarMessageId("copia@x"))[0])).includes("\\Seen"), "copia em Enviados ja lida");

const corpos: (string | Uint8Array)[] = ["curta", "", "Olá) (UID 9 {5}\r\na9 OK \"x\"\r\n* 1 FETCH (UID 7)\r\n", "São Paulo até Goiânia, não refrigerado\r\n".repeat(60_000), "x".repeat(1024 * 1024 - 137)];
const antes = await c.abrirPasta("INBOX");
for (const [i, b] of corpos.entries()) await c.anexar("INBOX", msg(`m${i}@x`, b));
const inbox = await c.abrirPasta("INBOX");
confere(inbox.uidNext === antes.uidNext + corpos.length && inbox.uidValidity === antes.uidValidity, "numeracao da pasta anda com as novas");
for (const [i, b] of corpos.entries()) {
  const [uid] = await c.procurarMessageId(`m${i}@x`), r = await c.baixar(uid, 25_000_000);
  confere(igual(r.bytes, msg(`m${i}@x`, b)) && !r.cortado, `mensagem ${i} (${r.bytes.length} bytes) volta identica`);
  confere(!(await c.flags(uid)).includes("\\Seen"), `mensagem ${i} continua nao lida`);
}
const cab = await c.cabecalhos(`${antes.uidNext}:*`, ["from", "subject", "message-id", "references"]);
confere(cab.length === corpos.length && /Message-ID: <m0@x>/i.test(new TextDecoder().decode(cab[0].cabecalhos)), "cabecalhos so das novas");
const [grande] = await c.procurarMessageId("m3@x"), corte = await c.baixar(grande, 1_500_000);
confere(corte.cortado && corte.bytes.length === 1_500_000, "mensagem grande demais vem cortada e marcada");

await c.criarPasta("Tésté-A"); await c.criarPasta("Tésté-B");
const [m0] = await c.procurarMessageId("m0@x");
await c.abrirPasta("INBOX", false);
await c.marcar(m0, "\\Seen"); confere((await c.flags(m0)).includes("\\Seen"), "marca como lida");
await c.mover(m0, "Tésté-A"); confere((await c.procurarMessageId("m0@x")).length === 0, "sai da entrada");
await c.abrirPasta("Tésté-A", false); const [t] = await c.todas();
c.capacidades.delete("MOVE"); await c.mover(t, "Tésté-B"); await c.abrirPasta("Tésté-B"); confere((await c.todas()).length === 1, "move tambem sem o comando MOVE");
await c.apagarPasta("Tésté-B"); await c.apagarPasta("Tésté-A");
await c.abrirPasta("INBOX", false);
const [m1] = await c.procurarMessageId("m1@x"), [m2] = await c.procurarMessageId("m2@x");
await c.marcar(m2, "\\Deleted"); await c.apagar(m1);
confere((await c.procurarMessageId("m1@x")).length === 0 && (await c.procurarMessageId("m2@x")).length === 1, "apaga so a mensagem pedida");
const erro = await c.abrirPasta("Nao existe").then(() => null, (e) => e);
confere(erro instanceof ErroImap && erro.falha === "outro", "pasta que nao existe da erro");
confere((await c.abrirPasta("INBOX")).total > 0, "e a conexao continua valendo");
await c.sair();
const ruim = await novo("errada").conectar().then(() => null, (e) => e);
confere(ruim instanceof ErroImap && ruim.falha === "senha", `senha errada: ${ruim?.message}`);
