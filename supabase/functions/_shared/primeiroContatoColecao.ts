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

/** Nome de dia a dia do que a empresa faz/vende, a partir da descricao do CNAE da fila ("Fabricacao de produtos de trefilados de metal" -> "cabos e arames"). Sem nome bom -> null: a variacao sem {produto} entra no lugar. */
const PRODUTOS_CNAE: [RegExp, string | null][] = [
  [/produtos alimenticios|predominancia de produtos alimenticios/, "alimentos"],
  [/feiras, congressos/, "eventos e feiras"],
  [/outros equipamentos e artigos de uso pessoal|mercadorias em geral, sem predominancia/, null],
  [/outras maquinas e equipamentos de uso geral/, "máquinas e equipamentos"],
  [/pecas e acessorios novos para veiculos|pecas e acessorios para veiculos|sistema (de freios|motor)/, "autopeças"],
  [/vestuario/, "roupas"],
  [/roupas e acessorios para uso profissional/, "uniformes e roupas de segurança"],
  [/outros produtos de metal/, "peças de metal"],
  [/artefatos de material plastico para uso pessoal/, "utilidades plásticas"],
  [/artefatos de material plastico/, "peças plásticas"],
  [/embalagens de material plastico/, "embalagens plásticas"],
  [/laminados planos e tubulares de material plastico/, "laminados plásticos"],
  [/moveis com predominancia de madeira/, "móveis de madeira"],
  [/moveis com predominancia de metal/, "móveis de metal"],
  [/moveis e artigos de colchoaria/, "móveis e colchões"],
  [/aluguel de maquinas e equipamentos para construcao/, "equipamentos para obra"],
  [/aluguel de outras maquinas/, "máquinas e equipamentos"],
  [/pneumaticos/, "pneus"],
  [/artigos de metal para uso domestico/, "utensílios de metal"],
  [/artefatos estampados de metal/, "peças estampadas de metal"],
  [/residuos e sucatas metalicos/, "sucata metálica"],
  [/residuos e sucatas nao-metalicos/, "sucata e resíduos"],
  [/trefilados|arames|laminados planos de aco|relaminados/, "cabos e arames"],
  [/panificacao industrial|padaria e confeitaria/, "pães e confeitaria"],
  [/paes, bolos, biscoitos/, "pães e biscoitos"],
  [/biscoitos e bolachas/, "biscoitos"],
  [/equipamentos eletricos de uso pessoal/, "equipamentos elétricos"],
  [/aparelhos e equipamentos de medida/, "equipamentos de medição"],
  [/refrigeracao e ventilacao/, "equipamentos de refrigeração"],
  [/massas alimenticias/, "massas"],
  [/tratamento e revestimento em metais/, "tratamento de metais"],
  [/distribuicao e controle de energia|transformadores|geradores de corrente/, "equipamentos elétricos"],
  [/artefatos de material plastico para usos industriais/, "peças plásticas"],
  [/artigos de escritorio e de papelaria/, "papelaria"],
  [/livros, jornais/, "livros"],
  [/sorvetes/, "sorvetes"],
  [/alimentos para animais/, "ração"],
  [/alimentos e pratos prontos/, "refeições prontas"],
  [/valvulas, registros/, "válvulas"],
  [/uso industrial especifico/, "máquinas industriais"],
  [/ferramentas/, "ferramentas"],
  [/papel, cartolina|embalagens de papel|fabricacao de papel$/, "papel e embalagens"],
  [/tecidos/, "tecidos"],
  [/sucos concentrados/, "sucos"],
  [/aguas envasadas/, "água envasada"],
  [/aguardente/, "aguardente"],
  [/higiene, limpeza/, "produtos de limpeza"],
  [/chocolates, confeitos/, "chocolates e balas"],
  [/saneamento basico/, "equipamentos de saneamento"],
  [/conservas de legumes/, "conservas"],
  [/fios, cabos e condutores/, "fios e cabos elétricos"],
  [/elevacao de cargas/, "equipamentos de elevação de carga"],
  [/metais nao-ferrosos/, "metais"],
  [/cama, mesa e banho/, "cama, mesa e banho"],
  [/frutas, verduras/, "frutas e verduras"],
  [/margarina/, "margarina e óleos"],
  [/fornos industriais/, "fornos industriais"],
  [/cafe torrado/, "café"],
  [/luminarias/, "luminárias"],
  [/embalagens metalicas/, "embalagens metálicas"],
  [/carnes bovinas|frigorifico|abate de aves/, "carnes"],
  [/artefatos de cimento/, "artefatos de cimento"],
  [/estruturas pre-moldadas/, "pré-moldados de concreto"],
  [/bebidas nao-alcoolicas|cerveja, chope|bebidas nao especificadas|bebidas/, "bebidas"],
  [/perifericos para equipamentos de informatica/, "periféricos de informática"],
  [/rolamentos/, "rolamentos"],
  [/joias, relogios/, "joias e bijuterias"],
  [/higienico-sanitario/, "papel e descartáveis"],
  [/peixes, crustaceos/, "pescados"],
  [/hidraulicos e pneumaticos/, "equipamentos hidráulicos"],
  [/acucar/, "açúcar"],
  [/bolsas, malas/, "bolsas e malas"],
  [/fundicao/, "peças fundidas"],
  [/carrocerias e reboques/, "carrocerias e reboques"],
  [/farinhas, amidos/, "farinhas"],
  [/maquinas-ferramenta/, "máquinas-ferramenta"],
  [/alimentos, bebidas e fumo/, "máquinas para alimentos e bebidas"],
  [/usinagem, tornearia/, "usinagem"],
  [/sinalizacao e alarme/, "equipamentos de sinalização"],
];
export function produtoDoCnae(desc?: string | null): string | null {
  const d = semAcento(String(desc ?? "")).replace(/\s+/g, " ").trim();
  if (!d) return null;
  for (const [re, nome] of PRODUTOS_CNAE) if (re.test(d)) return nome;
  return null;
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

// So cidades conferidas (com acento certo). Fora desta lista -> null: o texto usa a variacao sem cidade (nada de "Sao Roque" sem acento).
const CIDADES: Record<string, string> = { "sao paulo": "São Paulo", "guarulhos": "Guarulhos", "santo andre": "Santo André", "sao bernardo do campo": "São Bernardo do Campo", "diadema": "Diadema", "campinas": "Campinas", "sorocaba": "Sorocaba", "osasco": "Osasco", "itu": "Itu", "indaiatuba": "Indaiatuba", "barueri": "Barueri", "taboao da serra": "Taboão da Serra", "itupeva": "Itupeva", "aruja": "Arujá", "santana de parnaiba": "Santana de Parnaíba", "itaquaquecetuba": "Itaquaquecetuba", "franco da rocha": "Franco da Rocha", "monte mor": "Monte Mor", "embu das artes": "Embu das Artes", "maua": "Mauá", "piracicaba": "Piracicaba", "ribeirao pires": "Ribeirão Pires", "itapira": "Itapira", "valinhos": "Valinhos", "americana": "Americana", "pindamonhangaba": "Pindamonhangaba", "limeira": "Limeira", "suzano": "Suzano", "jundiai": "Jundiaí", "vargem grande paulista": "Vargem Grande Paulista", "santa isabel": "Santa Isabel", "sao caetano do sul": "São Caetano do Sul", "sao jose dos campos": "São José dos Campos", "santa barbara d'oeste": "Santa Bárbara d'oeste", "nova odessa": "Nova Odessa", "porto feliz": "Porto Feliz", "vinhedo": "Vinhedo", "caieiras": "Caieiras", "braganca paulista": "Bragança Paulista", "ferraz de vasconcelos": "Ferraz de Vasconcelos", "aguas de lindoia": "Águas de Lindóia", "louveira": "Louveira", "itapecerica da serra": "Itapecerica da Serra", "elias fausto": "Elias Fausto", "sumare": "Sumaré", "rafard": "Rafard", "aracariguama": "Araçariguama", "jacarei": "Jacareí", "cajamar": "Cajamar", "cabreuva": "Cabreúva", "mogi guacu": "Mogi Guaçu", "cotia": "Cotia", "carapicuiba": "Carapicuíba", "itatiba": "Itatiba", "cubatao": "Cubatão", "nazare paulista": "Nazaré Paulista", "boituva": "Boituva", "cordeiropolis": "Cordeirópolis", "mogi das cruzes": "Mogi das Cruzes", "sao jose do rio preto": "São José do Rio Preto", "ribeirao preto": "Ribeirão Preto", "sao roque": "São Roque", "santos": "Santos", "sao vicente": "São Vicente", "guaruja": "Guarujá", "bauru": "Bauru", "jaguariuna": "Jaguariúna", "paulinia": "Paulínia", "hortolandia": "Hortolândia", "atibaia": "Atibaia", "salto": "Salto" };
/** Cidade com acento e caixa certos. Vazia ou fora da lista conferida -> null. */
export function cidadeParaTexto(c?: string | null): string | null {
  return CIDADES[semAcento(String(c ?? "").replace(/\s+/g, " ").trim())] ?? null;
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
// Chamadas NUNCA sao pergunta (a pergunta ja foi feita) e nao prometem prazo nem resposta imediata.
export const CTAS_COM_WHATSAPP = [
  "Se tiver alguma carga para cotar, é só responder este e-mail ou me chamar no WhatsApp {whatsapp} que eu já vejo para você.",
  "Quando surgir uma carga, me chame no WhatsApp {whatsapp} ou responda este e-mail e eu cuido da cotação.",
  "Para cotar uma carga, pode me mandar por aqui ou pelo WhatsApp {whatsapp}.",
  "Se fizer sentido conversar, responda este e-mail ou fale comigo no WhatsApp {whatsapp}.",
  "Fico à disposição neste e-mail e no WhatsApp {whatsapp} para quando vocês precisarem de um frete.",
  "Se quiser conhecer melhor o nosso trabalho, é só responder aqui ou me chamar no WhatsApp {whatsapp}.",
  "Qualquer necessidade de frete, me chame no WhatsApp {whatsapp} ou por e-mail que eu atendo pessoalmente.",
  "Deixo meu WhatsApp {whatsapp} e este e-mail para quando precisarem cotar um frete.",
];
export const CTAS_SEM_WHATSAPP = [
  "Se tiver alguma carga para cotar, é só responder este e-mail que eu já vejo para você.",
  "Quando surgir uma carga, responda este e-mail e eu cuido da cotação.",
  "Para cotar uma carga, pode me mandar por aqui mesmo.",
  "Se fizer sentido conversar, é só responder este e-mail.",
  "Fico à disposição neste e-mail para quando vocês precisarem de um frete.",
  "Se quiser conhecer melhor o nosso trabalho, é só responder este e-mail.",
  "Qualquer necessidade de frete, me escreva por aqui que eu atendo pessoalmente.",
  "Deixo este e-mail para quando precisarem cotar um frete.",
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

/** manterSaudacao: deixa {saudacao} no texto para ser preenchida na hora do ENVIO (o robo cria o rascunho horas ou dias antes e a saudacao depende da hora em que sai).
 * Preenche {saudacao} ("Bom dia"/"Boa tarde"), {empresa} e {cidade}. Se sobrar qualquer {marcador}, falha em vez de mandar texto quebrado. */
export function montarTexto(vars: Variacao[], e: EmpresaTexto, usos: Record<string, number>, agora: Date = new Date(), vendedor?: string | null, whatsapp?: string | null, manterSaudacao = false): TextoPronto | TextoFalha {
  const familia = familiaDoRamo(e.segmento, e.cnae_descricao);
  const nome = nomeParaTexto(e.razao_social, e.nome_fantasia), cidade = cidadeParaTexto(e.municipio), produto = produtoDoCnae(e.cnae_descricao);
  const v = escolherVariacao(candidatas(vars, familia, !!cidade, !!nome, !!produto), usos, e.cnpj);
  if (!v) return { ok: false, erro: "sem_variacao" };
  const wa = whatsappParaTexto(whatsapp);
  const cta = (wa ? CTAS_COM_WHATSAPP : CTAS_SEM_WHATSAPP)[hash(e.cnpj + "c") % 8].replaceAll("{whatsapp}", wa ?? "");
  const sd = saudacaoDoHorario(agora), nomeV = primeiroNome(vendedor);
  const ab = nomeV ? ABERTURAS_COM_NOME[hash(e.cnpj + "a") % ABERTURAS_COM_NOME.length].replaceAll("{vendedor}", nomeV) : ABERTURAS_SEM_NOME[hash(e.cnpj + "a") % ABERTURAS_SEM_NOME.length];
  const texto = v.texto.replaceAll("{abertura}", ab).replaceAll("{cta}", cta).replaceAll("{saudacao}", manterSaudacao ? "{saudacao}" : sd.charAt(0).toUpperCase() + sd.slice(1)).replaceAll("{empresa}", nome ?? "").replaceAll("{produto}", produto ?? "").replaceAll("{cidade}", cidade ?? "");
  if (/\{[a-z_]+\}/i.test(manterSaudacao ? texto.replaceAll("{saudacao}", "") : texto)) return { ok: false, erro: "marcador_sobrando" };
  return { ok: true, texto, variacao_id: v.id, familia: v.familia === "geral" ? "geral" : familia };
}
