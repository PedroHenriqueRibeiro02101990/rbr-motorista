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
export function candidatas(vars: Variacao[], familia: Familia, temCidade: boolean, temNome: boolean): Variacao[] {
  const ok = (v: Variacao) => v.ativa !== false && (temCidade || !v.texto.includes("{cidade}")) && (temNome || !v.texto.includes("{empresa}"));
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

export interface TextoPronto { ok: true; texto: string; variacao_id: string; familia: Familia }
export interface TextoFalha { ok: false; erro: "sem_variacao" | "marcador_sobrando" }

/** Preenche {saudacao} ("Bom dia"/"Boa tarde"), {empresa} e {cidade}. Se sobrar qualquer {marcador}, falha em vez de mandar texto quebrado. */
export function montarTexto(vars: Variacao[], e: EmpresaTexto, usos: Record<string, number>, agora: Date = new Date()): TextoPronto | TextoFalha {
  const familia = familiaDoRamo(e.segmento, e.cnae_descricao);
  const nome = nomeParaTexto(e.razao_social, e.nome_fantasia), cidade = cidadeParaTexto(e.municipio);
  const v = escolherVariacao(candidatas(vars, familia, !!cidade, !!nome), usos, e.cnpj);
  if (!v) return { ok: false, erro: "sem_variacao" };
  const sd = saudacaoDoHorario(agora);
  const texto = v.texto.replaceAll("{saudacao}", sd.charAt(0).toUpperCase() + sd.slice(1)).replaceAll("{empresa}", nome ?? "").replaceAll("{cidade}", cidade ?? "");
  if (/\{[a-z_]+\}/i.test(texto)) return { ok: false, erro: "marcador_sobrando" };
  return { ok: true, texto, variacao_id: v.id, familia: v.familia === "geral" ? "geral" : familia };
}
