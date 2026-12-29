// Leitura das caixas por IMAP, SEM biblioteca. Motivo (29/12/2026, "Testar caixa" na pedro@): a Hostinger fechava a conexao no primeiro comando escrito pelo
// imapflow (ID e depois LOGIN), e a conversa simples (Deno.connectTls, CAPABILITY, LOGIN) entrava com a mesma senha. Aqui a leitura inteira usa essa conversa:
// um comando por vez, escreve e so depois le, ate a resposta final. Puro (sem Deno): a conexao entra por `abrir`. Testes: prospeccaoImap.test.ts e supabase/tests/imap-dovecot.ts (servidor de verdade).
import { classificarFalha, type Falha } from "./prospeccaoConexao.ts";

export interface ConexaoCrua { read(b: Uint8Array): Promise<number | null>; write(b: Uint8Array): Promise<number>; close(): void }
export interface OpcoesImap { abrir: () => Promise<ConexaoCrua>; usuario: string; senha: string; prazoMs?: number; esperaMs?: number }
export interface PastaListada { path: string; specialUse: string | null; flags: string[] }
export interface PastaAberta { path: string; uidValidity: number; uidNext: number; total: number; somenteLeitura: boolean }
export interface MensagemLida { uid: number; flags: string[]; tamanho: number | null; corpo: Uint8Array | null }

const MAX_LITERAL = 64 * 1024 * 1024, PEDACO = 1024 * 1024;
const enc = new TextEncoder(), dec = new TextDecoder();
const latin = (b: Uint8Array) => { let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return s; };
const deLatin = (s: string) => { const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; };
const espera = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export class ErroImap extends Error {
  falha: Falha; caminho: string[];
  constructor(mensagem: string, falha: Falha, caminho: string[]) { super(mensagem); this.name = "ErroImap"; this.falha = falha; this.caminho = caminho; }
}

// ---- texto do protocolo --------------------------------------------------------------------------------
/** Texto entre aspas. Quebra de linha e recusada: abriria espaco para um segundo comando. */
export function aspas(s: string): string {
  if (/[\r\n\0]/.test(s)) throw new Error("texto invalido para o servidor de e-mail");
  return `"${s.replace(/([\\"])/g, "\\$1")}"`;
}
/** Nome de pasta com acento no formato do IMAP (UTF-7 modificado, RFC 3501 5.1.3). */
export function codificarPasta(nome: string): string {
  return nome.replace(/&/g, "&-").replace(/[^\x20-\x7e]+/g, (t) => {
    let bin = ""; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); bin += String.fromCharCode(c >> 8, c & 255); }
    return `&${btoa(bin).replace(/=+$/, "").replace(/\//g, ",")}-`;
  });
}
export function decodificarPasta(nome: string): string {
  return nome.replace(/&([^-]*)-/g, (tudo, b: string) => {
    if (!b) return "&";
    try { const bin = atob(b.replace(/,/g, "/")); let s = ""; for (let i = 0; i + 1 < bin.length; i += 2) s += String.fromCharCode((bin.charCodeAt(i) << 8) | bin.charCodeAt(i + 1)); return s; } catch { return tudo; }
  });
}

/** Assunto e nomes com acento chegam como "=?utf-8?B?...?=" (RFC 2047). Letra partida entre dois pedacos seguidos e juntada antes de traduzir. */
export function decodificarCabecalho(s: string): string {
  return s.replace(/=\?[^?\s]+\?[bq]\?[^?]*\?=(?:\s*=\?[^?\s]+\?[bq]\?[^?]*\?=)*/gi, (grupo) => {
    try {
      const partes: { cs: string; bin: string }[] = [];
      for (const [, cs0, modo, dado] of grupo.matchAll(/=\?([^?\s]+)\?([bq])\?([^?]*)\?=/gi)) {
        const cs = cs0.replace(/\*.*$/, "").toLowerCase();
        const bin = modo.toLowerCase() === "b" ? atob(dado.replace(/\s/g, "")) : dado.replace(/_/g, " ").replace(/=([0-9a-f]{2})/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
        const u = partes[partes.length - 1];
        if (u?.cs === cs) u.bin += bin; else partes.push({ cs, bin });
      }
      return partes.map((x) => new TextDecoder(x.cs).decode(deLatin(x.bin))).join("").replace(/[\r\n\0]+/g, " ");
    } catch { return grupo; }
  });
}
/** Igual, para De/Para: tira do nome o que poderia se passar por endereco (o e-mail de verdade fica fora do trecho codificado). */
export function decodificarNomes(s: string): string {
  return s.replace(/=\?[^?\s]+\?[bq]\?[^?]*\?=(?:\s*=\?[^?\s]+\?[bq]\?[^?]*\?=)*/gi, (g) => decodificarCabecalho(g).replace(/[<>@",;]/g, " "));
}

/** Uma resposta do servidor: trechos de linha (latin1, 1 caractere = 1 byte) intercalados com os literais ({n} + n bytes). */
export interface Resposta { trechos: string[]; literais: Uint8Array[] }
export type Valor = string | Uint8Array | null | Valor[]; // atomo = string; texto (aspas ou literal) = bytes; NIL = null
/** Le os valores de uma resposta. BODY[HEADER.FIELDS (FROM TO)]<0> conta como um atomo so. */
export function lerValores(r: Resposta): Valor[] {
  let t = 0, i = 0;
  const lista = (dentro: boolean): Valor[] => {
    const v: Valor[] = [];
    for (;;) {
      const s = r.trechos[t];
      if (i >= s.length) { if (dentro) throw new Error("resposta IMAP incompleta"); return v; }
      const c = s[i];
      if (c === " ") { i++; continue; }
      if (c === "(") { i++; v.push(lista(true)); continue; }
      if (c === ")") { i++; if (dentro) return v; continue; }
      if (c === '"') {
        let x = ""; i++;
        while (i < s.length && s[i] !== '"') { if (s[i] === "\\") i++; x += s[i++] ?? ""; }
        i++; v.push(deLatin(x)); continue;
      }
      if ((c === "{" || c === "~") && t < r.literais.length && /^~?\{\d+\+?\}$/.test(s.slice(i))) { v.push(r.literais[t]); t++; i = 0; continue; }
      let x = "", colchete = 0;
      while (i < s.length && (colchete > 0 || !/[ ()"]/.test(s[i]))) { if (s[i] === "[") colchete++; else if (s[i] === "]") colchete--; x += s[i++]; }
      if (!x) { i++; continue; }
      v.push(x.toUpperCase() === "NIL" ? null : x);
    }
  };
  return lista(false);
}
const txt = (v: Valor | undefined): string => (typeof v === "string" ? v : v instanceof Uint8Array ? dec.decode(v) : "");

function mensagemDe(r: Resposta): MensagemLida | null {
  const m = r.trechos[0].match(/^\* \d+ FETCH /i);
  if (!m) return null;
  const campos = lerValores({ trechos: [r.trechos[0].slice(m[0].length), ...r.trechos.slice(1)], literais: r.literais })[0];
  if (!Array.isArray(campos)) return null;
  const msg: MensagemLida = { uid: 0, flags: [], tamanho: null, corpo: null };
  for (let i = 0; i + 1 < campos.length; i += 2) {
    const nome = txt(campos[i]).toUpperCase(), v = campos[i + 1];
    if (nome === "UID") msg.uid = Number(v);
    else if (nome === "FLAGS" && Array.isArray(v)) msg.flags = v.map(txt);
    else if (nome === "RFC822.SIZE") msg.tamanho = Number(v);
    else if (nome.startsWith("BODY[")) msg.corpo = v instanceof Uint8Array ? v : typeof v === "string" ? deLatin(v) : new Uint8Array(0);
  }
  return msg.uid ? msg : null; // sem UID = aviso solto do servidor, nao e resposta nossa
}

// ---- cliente -------------------------------------------------------------------------------------------
export class ImapSimples {
  /** Nome dos comandos e respostas de estado, para o diagnostico. Nunca guarda usuario, senha nem conteudo de mensagem. */
  caminho: string[] = [];
  conectou = false;
  capacidades = new Set<string>();
  pasta: PastaAberta | null = null;
  private o: OpcoesImap;
  private c: ConexaoCrua | null = null;
  private buf: Uint8Array = new Uint8Array(0);
  private n = 0;
  private fila: Promise<unknown> = Promise.resolve();
  constructor(o: OpcoesImap) { this.o = o; }

  tem(c: string) { return this.capacidades.has(c.toUpperCase()); }
  private limpar(s: string) { return s.split(this.o.senha).join("***").split(this.o.usuario).join("(caixa)").slice(0, 160); }
  private anotar(s: string) { if (this.caminho.length < 60) this.caminho.push(this.limpar(s)); }
  private erro(e: unknown): ErroImap {
    if (e instanceof ErroImap) return e;
    const m = this.limpar(e instanceof Error ? e.message : String(e));
    return new ErroImap(m, classificarFalha(new Error(m)), [...this.caminho]);
  }
  fechar() { const c = this.c; this.c = null; this.pasta = null; try { c?.close(); } catch { /* ja fechada */ } }

  /** Prazo por comando: estourou, fecha a conexao (a resposta atrasada nao pode cair no comando seguinte). */
  private async comPrazo<T>(p: Promise<T>, rotulo: string, ms = this.o.prazoMs ?? 30_000): Promise<T> {
    let r: ReturnType<typeof setTimeout> | undefined;
    try { return await Promise.race([p, new Promise<never>((_, rej) => { r = setTimeout(() => { rej(new Error(`tempo esgotado: ${rotulo}`)); this.fechar(); }, ms); })]); }
    finally { clearTimeout(r); }
  }
  private async encher(): Promise<void> {
    if (!this.c) throw new Error("connection closed");
    const b = new Uint8Array(65536), q = await this.c.read(b);
    if (q === null) throw new Error("o servidor fechou a conexao");
    const novo = new Uint8Array(this.buf.length - this.n + q);
    novo.set(this.buf.subarray(this.n)); novo.set(b.subarray(0, q), this.buf.length - this.n);
    this.buf = novo; this.n = 0;
  }
  private async linha(): Promise<string> {
    for (let de = this.n;;) {
      const i = this.buf.indexOf(10, de);
      if (i >= 0) { const l = latin(this.buf.subarray(this.n, i > this.n && this.buf[i - 1] === 13 ? i - 1 : i)); this.n = i + 1; return l; }
      const visto = this.buf.length - this.n;
      if (visto > 4 * 1024 * 1024) throw new Error("linha grande demais do servidor");
      await this.encher(); de = visto;
    }
  }
  private async bytes(q: number): Promise<Uint8Array> {
    if (q > MAX_LITERAL) throw new Error("mensagem grande demais do servidor");
    const s = new Uint8Array(q);
    let o = 0;
    while (o < q) {
      if (this.n >= this.buf.length) await this.encher();
      const p = this.buf.subarray(this.n, Math.min(this.buf.length, this.n + q - o));
      s.set(p, o); o += p.length; this.n += p.length;
    }
    return s;
  }
  private async resposta(): Promise<Resposta> {
    const r: Resposta = { trechos: [await this.linha()], literais: [] };
    // so respostas de DADOS trazem literal; texto livre de estado ("* OK ... {5}") nao
    if (!/^\* /.test(r.trechos[0]) || /^\* (OK|NO|BAD|BYE|PREAUTH)\b/i.test(r.trechos[0])) return r;
    for (;;) {
      const m = r.trechos[r.trechos.length - 1].match(/\{(\d+)\+?\}$/);
      if (!m) return r;
      r.literais.push(await this.bytes(Number(m[1])));
      r.trechos.push(await this.linha());
    }
  }
  private async escrever(b: Uint8Array) {
    while (b.length) { if (!this.c) throw new Error("connection closed"); b = b.subarray(await this.c.write(b.subarray(0, 16384))); }
  }

  private seq = 0;
  /** Um comando por vez. Devolve as respostas "*" e a linha final; NO/BAD viram erro. `literal` = bytes do APPEND, mandados so depois do "+". */
  private comando(nome: string, texto: string, literal?: Uint8Array, prazoMs?: number): Promise<{ dados: Resposta[]; final: string }> {
    const rodar = async () => {
      const tag = `a${++this.seq}`, dados: Resposta[] = [];
      let enviado = !literal, bye = "";
      this.anotar(`nos: ${nome}`);
      try {
        return await this.comPrazo((async () => {
          await this.escrever(enc.encode(`${tag} ${texto}\r\n`));
          for (;;) {
            let r: Resposta;
            try { r = await this.resposta(); } catch (e) { throw bye ? new Error(bye) : e; }
            const l = r.trechos[0];
            if (l.startsWith(`${tag} `)) {
              this.anotar(`servidor: ${l}`);
              const cap = l.match(/\[CAPABILITY ([^\]]*)\]/i); if (cap) this.guardarCapacidades(cap[1]);
              if (/^\S+ OK\b/i.test(l)) return { dados, final: l };
              const m = this.limpar(l.slice(tag.length + 1));
              // "senha" so na resposta ao LOGIN; NO/BAD de outro comando nao e senha
              throw new ErroImap(`${nome}: ${m}`, nome === "LOGIN" ? classificarFalha(new Error(m)) : "outro", [...this.caminho]);
            }
            if (/^\+/.test(l)) { if (enviado) throw new Error("resposta inesperada do servidor"); enviado = true; await this.escrever(literal!); await this.escrever(enc.encode("\r\n")); continue; }
            if (/^\* CAPABILITY /i.test(l)) this.guardarCapacidades(l.slice(13));
            if (/^\* BYE\b/i.test(l) && nome !== "LOGOUT") bye = `connection closed: ${l}`;
            if (/^\* (BYE|NO|BAD)\b/i.test(l)) this.anotar(`servidor: ${l}`);
            if (l.startsWith("* ")) dados.push(r);
          }
        })(), nome, prazoMs);
      } catch (e) {
        const x = this.erro(e);
        if (!(e instanceof ErroImap)) this.fechar(); // a conversa saiu do passo: nao reaproveita a conexao
        throw x;
      }
    };
    const p = this.fila.then(rodar, rodar);
    this.fila = p.catch(() => {});
    return p;
  }
  private guardarCapacidades(l: string) { this.capacidades = new Set(l.trim().toUpperCase().split(/\s+/)); }

  /** Saudacao, CAPABILITY e LOGIN, nesta ordem (a que a Hostinger aceitou). Se a conexao cair sem recusa de senha, tenta mais UMA vez. */
  async conectar(): Promise<void> {
    for (let vez = 1;; vez++) {
      try {
        this.buf = new Uint8Array(0); this.n = 0; this.seq = 0; this.capacidades.clear();
        const abrindo = this.o.abrir();
        let desistiu = false;
        abrindo.then((c) => { if (desistiu) try { c.close(); } catch { /* ignora */ } }, () => {});
        try { this.c = await this.comPrazo(abrindo, "conectar", Math.min(15_000, this.o.prazoMs ?? 15_000)); } catch (e) { desistiu = true; throw e; }
        this.conectou = true; this.anotar("conectou");
        const s = await this.comPrazo(this.linha(), "saudacao");
        this.anotar(`servidor: ${s}`);
        if (!/^\* OK\b/i.test(s)) throw new Error(s);
        await this.comando("CAPABILITY", "CAPABILITY");
        if (this.tem("LOGINDISABLED")) throw new Error("LOGINDISABLED");
        await this.comando("LOGIN", `LOGIN ${aspas(this.o.usuario)} ${aspas(this.o.senha)}`);
        await this.comando("CAPABILITY", "CAPABILITY"); // a lista depois do login e maior (UIDPLUS, MOVE, SPECIAL-USE)
        return;
      } catch (e) {
        const x = this.erro(e);
        this.fechar();
        if (vez >= 2 || x.falha !== "fechada") { x.caminho = [...this.caminho]; throw x; }
        this.anotar("caiu; tentando mais uma vez");
        await espera(this.o.esperaMs ?? 1_500);
      }
    }
  }
  async sair(): Promise<void> { if (!this.c) return; try { await this.comando("LOGOUT", "LOGOUT", undefined, 5_000); } catch { /* ignora */ } finally { this.fechar(); } }

  async listar(): Promise<PastaListada[]> {
    const { dados } = await this.comando("LIST", this.tem("SPECIAL-USE") ? 'LIST "" "*" RETURN (SPECIAL-USE)' : 'LIST "" "*"');
    const saida: PastaListada[] = [];
    for (const r of dados) {
      if (!/^\* LIST /i.test(r.trechos[0])) continue;
      const v = lerValores({ trechos: [r.trechos[0].slice(7), ...r.trechos.slice(1)], literais: r.literais });
      const flags = Array.isArray(v[0]) ? v[0].map(txt) : [];
      if (flags.some((f) => /^\\(Noselect|NonExistent)$/i.test(f))) continue;
      const path = decodificarPasta(v[2] === null ? "NIL" : txt(v[2]));
      saida.push({ path, flags, specialUse: flags.find((f) => /^\\(All|Archive|Drafts|Flagged|Junk|Sent|Trash)$/i.test(f)) ?? null });
    }
    return saida;
  }
  /** Abre a pasta. Padrao = somente leitura (EXAMINE): nada muda na caixa. */
  async abrirPasta(path: string, somenteLeitura = true): Promise<PastaAberta> {
    const nome = somenteLeitura ? "EXAMINE" : "SELECT";
    this.pasta = null;
    const { dados } = await this.comando(nome, `${nome} ${aspas(codificarPasta(path))}`);
    const p: PastaAberta = { path, uidValidity: 0, uidNext: 0, total: 0, somenteLeitura };
    for (const { trechos: [l] } of dados) {
      const m = l.match(/^\* OK \[(UIDVALIDITY|UIDNEXT) (\d+)\]/i);
      if (m) { if (m[1].toUpperCase() === "UIDNEXT") p.uidNext = Number(m[2]); else p.uidValidity = Number(m[2]); }
      const e = l.match(/^\* (\d+) EXISTS/i); if (e) p.total = Number(e[1]);
    }
    if (!p.uidValidity || !p.uidNext) throw new ErroImap("o servidor nao informou a numeracao da pasta", "outro", [...this.caminho]);
    return (this.pasta = p);
  }
  private async uidFetch(faixa: string, itens: string): Promise<MensagemLida[]> {
    const { dados } = await this.comando("FETCH", `UID FETCH ${faixa} (${itens})`);
    return dados.map(mensagemDe).filter((m): m is MensagemLida => m !== null);
  }
  /** So cabecalhos (BODY.PEEK nao marca como lido). */
  async cabecalhos(faixa: string, campos?: readonly string[]): Promise<{ uid: number; cabecalhos: Uint8Array }[]> {
    const item = campos ? `BODY.PEEK[HEADER.FIELDS (${campos.map((c) => c.toUpperCase()).join(" ")})]` : "BODY.PEEK[HEADER]";
    return (await this.uidFetch(faixa, `UID ${item}`)).filter((m) => m.corpo).map((m) => ({ uid: m.uid, cabecalhos: m.corpo! }));
  }
  /** Mensagem inteira, em pedacos de 1 MB, ate `limite` bytes. Nao marca como lida. */
  async baixar(uid: number, limite: number): Promise<{ bytes: Uint8Array; cortado: boolean }> {
    const tamanho = (await this.uidFetch(String(uid), "UID RFC822.SIZE")).find((m) => m.uid === uid)?.tamanho;
    if (tamanho == null) throw new ErroImap("a mensagem nao esta mais na caixa", "outro", [...this.caminho]);
    const partes: Uint8Array[] = [];
    let total = 0;
    while (total < limite) {
      const pedir = Math.min(PEDACO, limite - total);
      const p = (await this.uidFetch(String(uid), `UID BODY.PEEK[]<${total}.${pedir}>`)).find((m) => m.uid === uid && m.corpo)?.corpo;
      if (!p?.length) break;
      partes.push(p); total += p.length;
      if (p.length < pedir) break;
    }
    const bytes = new Uint8Array(total);
    let o = 0; for (const p of partes) { bytes.set(p, o); o += p.length; }
    return { bytes, cortado: total >= limite && tamanho > total };
  }
  async flags(uid: number): Promise<string[]> { return (await this.uidFetch(String(uid), "UID FLAGS")).find((m) => m.uid === uid)?.flags ?? []; }
  private async procurar(criterio: string): Promise<number[]> {
    const { dados } = await this.comando("SEARCH", `UID SEARCH ${criterio}`);
    return dados.flatMap(({ trechos: [l] }) => (/^\* SEARCH\b/i.test(l) ? l.slice(8).trim().split(/\s+/).filter((x) => /^\d+$/.test(x)).map(Number) : []));
  }
  todas() { return this.procurar("ALL"); }
  procurarMessageId(id: string) { return this.procurar(`HEADER Message-ID ${aspas(id)}`); }

  async anexar(path: string, raw: Uint8Array, flags: readonly string[] = []): Promise<void> {
    await this.comando("APPEND", `APPEND ${aspas(codificarPasta(path))} (${flags.join(" ")}) {${raw.length}}`, raw, 60_000);
  }
  async marcar(uid: number, flag: string): Promise<void> { await this.comando("STORE", `UID STORE ${uid} +FLAGS (${flag})`); }
  /** Apaga UMA mensagem. Sem UIDPLUS so marca como apagada: o EXPUNGE simples levaria junto outras que a pessoa marcou. */
  async apagar(uid: number): Promise<void> { await this.marcar(uid, "\\Deleted"); if (this.tem("UIDPLUS")) await this.comando("EXPUNGE", `UID EXPUNGE ${uid}`); }
  async mover(uid: number, destino: string): Promise<void> {
    const d = aspas(codificarPasta(destino));
    if (this.tem("MOVE")) { await this.comando("MOVE", `UID MOVE ${uid} ${d}`); return; }
    await this.comando("COPY", `UID COPY ${uid} ${d}`);
    await this.apagar(uid);
  }
  async criarPasta(path: string): Promise<void> { await this.comando("CREATE", `CREATE ${aspas(codificarPasta(path))}`); }
  async apagarPasta(path: string): Promise<void> {
    if (this.pasta?.path === path) { await this.comando("CLOSE", "CLOSE"); this.pasta = null; }
    await this.comando("DELETE", `DELETE ${aspas(codificarPasta(path))}`);
  }
}
