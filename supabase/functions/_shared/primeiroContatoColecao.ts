// Primeiro contato SEM IA: colecao de textos por familia de ramo, com variacoes. Escolhe a variacao menos usada (sem repetir sempre a mesma),
// limpa nome e cidade e preenche {saudacao}, {empresa}, {cidade}. Os textos em si ficam no banco (editaveis); aqui so a logica pura.
import { saudacaoDoHorario } from "./prospeccaoRegras.ts";

export type Familia =
  | "atacadistas" | "metalurgia" | "autopecas" | "maquinas" | "alimentos" | "plasticos" | "eletro_eletronicos" | "eventos_shows"
  | "moveis_colchoes" | "reciclagem_sucata" | "papel_embalagens" | "locacao_maquinas" | "bebidas" | "cimento" | "estruturas_galpoes" | "geral";

export interface Variacao { id: string; familia: Familia; texto: string; ativa?: boolean }
export interface EmpresaTexto { cnpj: string; razao_social?: string | null; nome_fantasia?: string | null; municipio?: string | null; segmento?: string | null; cnae_descricao?: string | null }

const FAMILIAS: Familia[] = ["atacadistas", "metalurgia", "autopecas", "maquinas", "alimentos", "plasticos", "eletro_eletronicos", "eventos_shows", "moveis_colchoes", "reciclagem_sucata", "papel_embalagens", "locacao_maquinas", "bebidas", "cimento", "estruturas_galpoes"];

const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Familia pelo segmento do TMS; se vazio/desconhecido, tenta pela descricao do CNAE; senao "geral". */
export function familiaDoRamo(segmento?: string | null, cnaeDescricao?: string | null): Familia {
  const s = semAcento(String(segmento ?? "")).trim();
  if ((FAMILIAS as string[]).includes(s)) return s as Familia;
  const d = semAcento(String(cnaeDescricao ?? ""));
  if (/atacadista|comercio por atacado/.test(d)) return "atacadistas";
  if (/fundicao|siderurg|metalurg|metal|trefil|estrutura(s)? metalic/.test(d)) return "metalurgia";
  if (/autopeca|pecas e acessorios para veiculos|veiculos automotores/.test(d)) return "autopecas";
  if (/maquinas|equipamentos mecanic/.test(d)) return "maquinas";
  if (/alimento|abate|laticin|panific|racao/.test(d)) return "alimentos";
  if (/plastic|borracha/.test(d)) return "plasticos";
  if (/eletric|eletronic|aparelhos de medida/.test(d)) return "eletro_eletronicos";
  if (/feiras|congressos|exposico|festas|eventos/.test(d)) return "eventos_shows";
  if (/moveis|colchoes/.test(d)) return "moveis_colchoes";
  if (/sucata|residuos|reciclag/.test(d)) return "reciclagem_sucata";
  if (/papel|papelao|embalagens de papel/.test(d)) return "papel_embalagens";
  if (/aluguel de maquinas|locacao/.test(d)) return "locacao_maquinas";
  if (/bebida|aguardente|cerveja|refrigerante/.test(d)) return "bebidas";
  if (/cimento|concreto|argamassa|cal\b/.test(d)) return "cimento";
  if (/pre-?moldad|pre-?fabric|galpoes/.test(d)) return "estruturas_galpoes";
  return "geral";
}

/** Produto vendido/feito pela empresa, tirado da descricao do CNAE ("Comercio atacadista de bebidas" -> "bebidas"). Vago, comprido ou fora dos padroes -> null (o texto sem produto entra no lugar). */
export function produtoDoCnae(desc?: string | null): string | null {
  const d = String(desc ?? "").replace(/\s+/g, " ").trim();
  const m = d.match(/^(?:com[eé]rcio (?:atacadista|varejista|a varejo|por atacado)(?: de| do| da)?|fabrica[cç][aã]o de|aluguel de|loca[cç][aã]o de)\s+(.+)$/i);
  if (!m) return null;
  let p = m[1].split(/,| exceto | n[aã]o especificad| para outros usos| sem operador| inclusive /i)[0].trim().toLowerCase();
  if (/^(outros|outras|produtos? em geral|mercadorias em geral|artigos? )/.test(semAcento(p))) return null;
  if (p.length > 42 || p.length < 4) return null;
  return p;
}

const MINUSCULAS = new Set(["de", "da", "do", "das", "dos", "e"]);
const SUFIXOS = /\b(ltda\.?|s\.?\s?\/?\s?a\.?|sa|epp|eireli|me|mei|ss|cia\.?|companhia)\b\.?/gi;
const GENERICAS = new Set(["industria", "ind", "comercio", "com", "importacao", "exportacao", "servicos", "participacoes"]);
const SIGLAS = new Set(["rbr", "sp", "abc", "ge", "bmw", "jv", "cz", "tv", "pvc", "epi"]);

function titulo(s: string): string {
  return s.split(/\s+/).filter(Boolean).map((w, i) => {
    const l = w.toLowerCase();
    if (i > 0 && MINUSCULAS.has(semAcento(l))) return l;
    if (SIGLAS.has(l)) return l.toUpperCase();
    return l.charAt(0).toUpperCase() + l.slice(1);
  }).join(" ");
}

/** Nome para o texto: nome fantasia se houver, senao a razao social sem LTDA/S.A./"Industria e Comercio". Tudo maiusculo vira Titulo. Vazio -> null. */
export function nomeParaTexto(razao?: string | null, fantasia?: string | null): string | null {
  const bruto = String(fantasia ?? "").trim() || String(razao ?? "").trim();
  if (!bruto) return null;
  let n = bruto.replace(/[.,]/g, " ");
  const original = n;
  n = n.replace(SUFIXOS, " ");
  if (!fantasia?.trim()) {
    // tira "Industria e Comercio", "Importacao e Exportacao"...: palavras genericas e os conectores colados nelas; nunca esvazia o nome
    const t = n.split(/\s+/).filter(Boolean), manter: string[] = [];
    for (let i = 0; i < t.length; i++) {
      const w = semAcento(t[i]);
      if (i > 0 && GENERICAS.has(w)) continue;
      if (MINUSCULAS.has(w) && (i === 0 || i === t.length - 1 || (i > 0 && GENERICAS.has(semAcento(t[i - 1]))) || (i < t.length - 1 && GENERICAS.has(semAcento(t[i + 1]))))) continue;
      manter.push(t[i]);
    }
    if (manter.length) n = manter.join(" ");
  }
  n = n.replace(/\s+/g, " ").trim();
  if (n.length < 2) n = original.replace(/\s+/g, " ").trim();
  if (n.length < 2) return null;
  const letras = n.replace(/[^A-Za-zÀ-ÿ]/g, "");
  const gritando = letras.length > 0 && letras === letras.toUpperCase();
  return gritando || n === n.toLowerCase() ? titulo(n) : n;
}

const CIDADES: Record<string, string> = { "sao paulo": "São Paulo", "sao bernardo do campo": "São Bernardo do Campo", "sao caetano do sul": "São Caetano do Sul", "santo andre": "Santo André", "taboao da serra": "Taboão da Serra", "embu das artes": "Embu das Artes", "mogi das cruzes": "Mogi das Cruzes", "jacarei": "Jacareí", "guarulhos": "Guarulhos", "itaquaquecetuba": "Itaquaquecetuba", "sao jose dos campos": "São José dos Campos", "ribeirao preto": "Ribeirão Preto", "sao jose do rio preto": "São José do Rio Preto", "jundiai": "Jundiaí", "maua": "Mauá", "aruja": "Arujá", "suzano": "Suzano", "cotia": "Cotia", "osasco": "Osasco", "barueri": "Barueri", "limeira": "Limeira", "piracicaba": "Piracicaba", "campinas": "Campinas", "sorocaba": "Sorocaba", "monte mor": "Monte Mor", "diadema": "Diadema" };
/** Cidade com acento e caixa certos. Vazia ou so numeros/lixo -> null. */
export function cidadeParaTexto(c?: string | null): string | null {
  const s = String(c ?? "").replace(/\s+/g, " ").trim();
  if (s.length < 2 || !/[A-Za-zÀ-ÿ]/.test(s)) return null;
  return CIDADES[semAcento(s)] ?? titulo(s);
}

function hash(s: string): number { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

/** Variacoes da familia (ou da geral, se a familia nao tiver). Sem {cidade} no texto quando a cidade e desconhecida. */
export function candidatas(vars: Variacao[], familia: Familia, temCidade: boolean, temNome: boolean, temProduto = true): Variacao[] {
  const ok = (v: Variacao) => v.ativa !== false && (temCidade || !v.texto.includes("{cidade}")) && (temNome || !v.texto.includes("{empresa}")) && (temProduto || !v.texto.includes("{produto}"));
  const da = vars.filter((v) => v.familia === familia && ok(v));
  return da.length ? da : vars.filter((v) => v.familia === "geral" && ok(v));
}

/** Escolhe a variacao MENOS usada ate agora (usos = contagem por id); empate resolvido pelo CNPJ, para nao cair sempre na primeira. */
export function escolherVariacao(cands: Variacao[], usos: Record<string, number>, cnpj: string): Variacao | null {
  if (!cands.length) return null;
  const min = Math.min(...cands.map((v) => usos[v.id] ?? 0));
  const menos = cands.filter((v) => (usos[v.id] ?? 0) === min).sort((a, b) => a.id.localeCompare(b.id));
  return menos[hash(cnpj) % menos.length];
}

const QUEM = "transportadora de carga fechada de São Paulo";
export const ABERTURAS_COM_NOME = [`Meu nome é {vendedor}, sou da RBR Cargo, ${QUEM}.`, `Aqui é {vendedor}, da RBR Cargo, ${QUEM}.`, `Me chamo {vendedor} e falo da RBR Cargo, ${QUEM}.`];
export const ABERTURAS_SEM_NOME = [`Aqui é da RBR Cargo, ${QUEM}.`, `Sou da RBR Cargo, ${QUEM}.`, `Falo da RBR Cargo, ${QUEM}.`];

// Chamada para acao (CTA) no fim do texto, antes da assinatura (a assinatura entra sozinha no envio: nao esta aqui). O WhatsApp e o do dono da caixa.
export const CTAS_COM_WHATSAPP = [
  "Se tiver alguma carga para cotar, é só responder este e-mail ou me chamar no WhatsApp {whatsapp} que eu já vejo para você.",
  "Quando surgir uma carga, me chame no WhatsApp {whatsapp} ou responda este e-mail e eu cuido da cotação.",
  "Qualquer carga que precisar de cotação, me mande por aqui ou pelo WhatsApp {whatsapp}, que eu retorno rápido.",
  "Se fizer sentido conversar, responda este e-mail ou fale comigo no WhatsApp {whatsapp}.",
  "Tem uma carga parada esperando caminhão? Me chama no WhatsApp {whatsapp} que eu vejo na hora.",
  "Se quiser conhecer melhor o nosso trabalho, é só responder aqui ou me chamar no WhatsApp {whatsapp}.",
  "Se precisar de um frete, me passe por e-mail ou WhatsApp ({whatsapp}) e eu volto com o valor o quanto antes.",
  "Fico no WhatsApp {whatsapp} e neste e-mail para quando vocês precisarem.",
];
export const CTAS_SEM_WHATSAPP = [
  "Se tiver alguma carga para cotar, é só responder este e-mail que eu já vejo para você.",
  "Quando surgir uma carga, responda este e-mail e eu cuido da cotação.",
  "Qualquer carga que precisar de cotação, me mande por aqui que eu retorno rápido.",
  "Se fizer sentido conversar, é só responder este e-mail.",
  "Tem uma carga parada esperando caminhão? Responde aqui que eu vejo na hora.",
  "Se quiser conhecer melhor o nosso trabalho, é só responder este e-mail.",
  "Se precisar de um frete, me passe por aqui e eu volto com o valor o quanto antes.",
  "Fico neste e-mail para quando vocês precisarem.",
];
/** WhatsApp para o texto: so digitos (10 a 13); 11 digitos viram (11) 91234-5678. Vazio ou invalido -> null (a chamada fala so em responder o e-mail). */
export function whatsappParaTexto(w?: string | null): string | null {
  let d = String(w ?? "").replace(/\D/g, "");
  if (d.length >= 12 && d.startsWith("55")) d = d.slice(2);
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return null;
}

/** Nome do vendedor como esta no cadastro (dono da caixa que envia), com o sobrenome se tiver. Vazio, so numero ou muito curto -> null (a abertura sai sem nome; nunca o nome de outra pessoa). */
export function primeiroNome(nome?: string | null): string | null {
  const n = String(nome ?? "").replace(/\|.*$/, "").replace(/\s+/g, " ").trim(); // "José Carlos | RBR Cargo" (assinatura da caixa) -> "José Carlos"
  if (n.length < 2 || n.length > 40 || !/^[A-Za-zÀ-ÿ'\- ]+$/.test(n)) return null;
  return titulo(n);
}

export interface TextoPronto { ok: true; texto: string; variacao_id: string; familia: Familia }
export interface TextoFalha { ok: false; erro: "sem_variacao" | "marcador_sobrando" }

/** Preenche {saudacao} ("Bom dia"/"Boa tarde"), {empresa} e {cidade}. Se sobrar qualquer {marcador}, falha em vez de mandar texto quebrado. */
export function montarTexto(vars: Variacao[], e: EmpresaTexto, usos: Record<string, number>, agora: Date = new Date(), vendedor?: string | null, whatsapp?: string | null): TextoPronto | TextoFalha {
  const familia = familiaDoRamo(e.segmento, e.cnae_descricao);
  const nome = nomeParaTexto(e.razao_social, e.nome_fantasia), cidade = cidadeParaTexto(e.municipio), produto = produtoDoCnae(e.cnae_descricao);
  const v = escolherVariacao(candidatas(vars, familia, !!cidade, !!nome, !!produto), usos, e.cnpj);
  if (!v) return { ok: false, erro: "sem_variacao" };
  const wa = whatsappParaTexto(whatsapp);
  const cta = (wa ? CTAS_COM_WHATSAPP : CTAS_SEM_WHATSAPP)[hash(e.cnpj + "c") % 8].replaceAll("{whatsapp}", wa ?? "");
  const sd = saudacaoDoHorario(agora), nomeV = primeiroNome(vendedor);
  const ab = nomeV ? ABERTURAS_COM_NOME[hash(e.cnpj + "a") % ABERTURAS_COM_NOME.length].replaceAll("{vendedor}", nomeV) : ABERTURAS_SEM_NOME[hash(e.cnpj + "a") % ABERTURAS_SEM_NOME.length];
  const texto = v.texto.replaceAll("{abertura}", ab).replaceAll("{cta}", cta).replaceAll("{saudacao}", sd.charAt(0).toUpperCase() + sd.slice(1)).replaceAll("{empresa}", nome ?? "").replaceAll("{produto}", produto ?? "").replaceAll("{cidade}", cidade ?? "");
  if (/\{[a-z_]+\}/i.test(texto)) return { ok: false, erro: "marcador_sobrando" };
  return { ok: true, texto, variacao_id: v.id, familia: v.familia === "geral" ? "geral" : familia };
}
