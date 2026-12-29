// Por que a caixa nao conectou? Regras PURAS que separam "senha recusada" de "conexao fechada" (e outras), sem nunca guardar a senha.
// O imapflow so diz "Unexpected close" e joga fora o motivo que o servidor mandou; aqui guardamos o caminho da conversa e o motivo.
// Testes em prospeccaoConexao.test.ts. As frases de tela estao em FRASE_LEITURA (o Gestor tem a mesma tabela em gestor/src/lib/prospeccaoCaixa.ts).

export type Falha = "senha" | "fechada" | "desligada" | "programa" | "tempo" | "certificado" | "outro";

export const FRASE_LEITURA: Record<Falha, string> = {
  senha: "O servidor recusou a senha na leitura: confira a senha da caixa.",
  fechada: "O servidor fechou a conexão de leitura sem recusar a senha. Trocar a senha não deve resolver; veja os detalhes técnicos.",
  desligada: "O servidor respondeu que a leitura por IMAP não está liberada. Confira na Hostinger se o IMAP está ativo nesta caixa.",
  programa: "O servidor aceita a senha e a leitura; a falha é na forma como o nosso sistema conecta. Não precisa mexer na caixa.",
  tempo: "O servidor demorou demais para responder na leitura. Tente de novo em alguns minutos.",
  certificado: "A conexão segura com o servidor de leitura falhou (certificado). Não é a senha.",
  outro: "Não foi possível ler a caixa. Veja os detalhes técnicos.",
};
export const FRASE_ENVIO: Record<Falha, string> = {
  senha: "O servidor recusou a senha no envio: confira a senha da caixa.",
  fechada: "O servidor fechou a conexão de envio sem recusar a senha. Veja os detalhes técnicos.",
  desligada: "O servidor respondeu que o envio não está liberado para esta caixa.",
  programa: "Não foi possível enviar. Veja os detalhes técnicos.",
  tempo: "O servidor demorou demais para responder no envio. Tente de novo em alguns minutos.",
  certificado: "A conexão segura com o servidor de envio falhou (certificado). Não é a senha.",
  outro: "Não foi possível enviar. Veja os detalhes técnicos.",
};

/** Classifica pelo que o servidor disse. So diz "senha" quando houve recusa de verdade. */
export function classificarFalha(erro: unknown, caminho: readonly string[] = []): Falha {
  const e = (erro ?? {}) as { message?: string; code?: string; responseCode?: number; authenticationFailed?: boolean; response?: unknown };
  const t = [e.message ?? String(erro ?? ""), e.code ?? "", typeof e.response === "string" ? e.response : "", ...caminho].join("\n");
  if (/LOGINDISABLED|(imap|smtp|access|service|account|mailbox)[^\n]{0,40}\b(disabled|not enabled|not allowed|not permitted)/i.test(t)) return "desligada";
  if (/AUTHENTICATIONFAILED|authentication failed|invalid (credentials|login)|\b535\b/i.test(t) || e.responseCode === 535) return "senha";
  if (/certificate|CERT_|self.signed|UnknownIssuer/i.test(t)) return "certificado";
  if (/tempo esgotado|timed? ?out|ETIMEDOUT|_TIMEOUT/i.test(t)) return "tempo";
  if (/unexpected close|connection closed|closed connection|ClosedAfterConnect|close_notify|ECONNRESET|connection reset|broken pipe|unexpected.eof|fechou a conexao|NoConnection|\* BYE/i.test(t)) return "fechada";
  return "outro";
}

/** "Anotador" no formato de logger do imapflow. Guarda so as respostas de estado do servidor e o NOME dos comandos nossos (nunca usuario nem senha). */
export function anotador(limite = 14) {
  const caminho: string[] = [];
  const add = (s: string) => { if (caminho.length < limite) caminho.push(s.slice(0, 160)); };
  const ver = (o: unknown) => {
    const m = o as { src?: string; msg?: unknown } | null;
    if (typeof m?.msg !== "string") return;
    if (m.src === "connection") return add("conectou");
    if (m.src !== "s") return; // "c" = resposta de autenticacao: nao entra
    const l = m.msg.trim();
    if (/^\* (OK|BYE|PREAUTH|NO|BAD)\b/i.test(l) || /^[0-9A-F]+ (OK|NO|BAD|BYE)\b/i.test(l)) return add(`servidor: ${l}`);
    const c = l.match(/^[0-9A-F]+ ([A-Z]+)\b/i);
    if (c) add(`nos: ${c[1].toUpperCase()}`);
  };
  return { caminho, logger: { trace: ver, debug: ver, info: ver, warn: () => {}, error: () => {} } };
}

export interface ConexaoCrua { read(b: Uint8Array): Promise<number | null>; write(b: Uint8Array): Promise<number>; close(): void }
export interface ResultadoCru { ok: boolean; etapa: "conectar" | "saudacao" | "capacidade" | "login" | "fim"; caminho: string[]; erro: string | null }
const aspas = (s: string) => `"${s.replace(/([\\"])/g, "\\$1")}"`;
/** Segunda opiniao, sem a biblioteca: saudacao, CAPABILITY, LOGIN e LOGOUT. Nao abre pasta, nao le e nao marca nenhuma mensagem. */
export async function testarImapCru(abrir: () => Promise<ConexaoCrua>, usuario: string, senha: string, prazoMs = 10_000): Promise<ResultadoCru> {
  const caminho: string[] = [];
  let etapa: ResultadoCru["etapa"] = "conectar", c: ConexaoCrua | null = null, resto = "", relogio: ReturnType<typeof setTimeout> | undefined;
  const enc = new TextEncoder(), dec = new TextDecoder();
  const limpar = (s: string) => s.split(senha).join("***").split(usuario).join("(caixa)").slice(0, 160);
  const linha = async (): Promise<string> => {
    for (;;) {
      const i = resto.indexOf("\r\n");
      if (i >= 0) { const l = resto.slice(0, i); resto = resto.slice(i + 2); return l; }
      const b = new Uint8Array(4096), n = await c!.read(b);
      if (n === null) throw new Error("o servidor fechou a conexao");
      resto += dec.decode(b.subarray(0, n), { stream: true });
    }
  };
  const escrever = async (t: string) => { let b = enc.encode(t); while (b.length) b = b.subarray(await c!.write(b)); };
  const comando = async (tag: string, nome: string, texto: string) => {
    caminho.push(`nos: ${nome}`);
    await escrever(`${tag} ${texto}\r\n`);
    for (;;) {
      const l = await linha();
      if (l.startsWith(`${tag} `)) { caminho.push(`servidor: ${limpar(l)}`); if (!/^\S+ OK\b/i.test(l)) throw new Error(limpar(l)); return; }
      if (/^\* (BYE|NO|BAD|CAPABILITY)\b/i.test(l)) caminho.push(`servidor: ${limpar(l)}`);
    }
  };
  const roteiro = async () => {
    c = await abrir();
    caminho.push("conectou");
    etapa = "saudacao";
    const s = await linha();
    caminho.push(`servidor: ${limpar(s)}`);
    if (!/^\* OK\b/i.test(s)) throw new Error(limpar(s));
    etapa = "capacidade"; await comando("a1", "CAPABILITY", "CAPABILITY");
    if (caminho.some((x) => /LOGINDISABLED/i.test(x))) throw new Error("LOGINDISABLED");
    etapa = "login"; await comando("a2", "LOGIN", `LOGIN ${aspas(usuario)} ${aspas(senha)}`);
    etapa = "fim"; await comando("a3", "LOGOUT", "LOGOUT").catch(() => {});
  };
  try {
    await Promise.race([roteiro(), new Promise((_, rej) => { relogio = setTimeout(() => rej(new Error("tempo esgotado")), prazoMs); })]);
    return { ok: true, etapa, caminho, erro: null };
  } catch (e) { return { ok: false, etapa, caminho, erro: limpar(e instanceof Error ? e.message : String(e)) }; }
  finally { clearTimeout(relogio); try { (c as ConexaoCrua | null)?.close(); } catch { /* ja fechada */ } }
}

/** A Hostinger fecha a conexao quando recebe o comando ID antes do login (provado em 29/12/2026 pelo "Testar caixa"; o imapflow manda ID sempre que o servidor
 *  anuncia). Aqui o cliente fica com a mesma conversa do testarImapCru, que entrou: sem ID e com LOGIN no lugar de AUTHENTICATE. */
export function conversaSimples<T>(cliente: T): T {
  const cmds = (cliente as unknown as { commands: Map<string, (con: unknown, ...a: unknown[]) => Promise<unknown>> }).commands;
  const login = cmds.get("LOGIN");
  if (!login) throw new Error("biblioteca IMAP sem o comando LOGIN");
  cmds.delete("ID");
  cmds.set("AUTHENTICATE", (con, usuario, cred) => login(con, usuario, (cred as { password: string }).password));
  return cliente;
}
