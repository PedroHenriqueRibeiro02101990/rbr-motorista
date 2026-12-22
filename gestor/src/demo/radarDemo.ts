// @ts-nocheck
// Radar da prévia: empresas INVENTADAS espalhadas por cidades de verdade. O tamanho das bolhas imita a base (muitas em São Paulo), sem nenhum dado real.
import { CIDADES_SP } from '../lib/cidadesSp'

const PESO = { 'SAO PAULO': 90, GUARULHOS: 22, CAMPINAS: 19, SOROCABA: 17, 'SAO BERNARDO DO CAMPO': 15, 'SANTO ANDRE': 13, BARUERI: 12, PIRACICABA: 12, DIADEMA: 11, 'SAO JOSE DOS CAMPOS': 11, OSASCO: 10, LIMEIRA: 10, JUNDIAI: 10, INDAIATUBA: 9, COTIA: 8, AMERICANA: 8, 'MOGI DAS CRUZES': 7, ATIBAIA: 6, VALINHOS: 5, SUMARE: 6, SANTOS: 6, TAUBATE: 6, ITU: 6, TATUI: 4, ITAPETININGA: 3, 'BRAGANCA PAULISTA': 5, CUBATAO: 4, 'MOGI GUACU': 5, SUZANO: 5, SALTO: 4, BOITUVA: 3, REGISTRO: 0, PAULINIA: 5, CAJAMAR: 6, EMBU: 0, 'EMBU DAS ARTES': 5, ITAPEVI: 4, CAIEIRAS: 3, JACAREI: 5, VINHEDO: 4, LOUVEIRA: 3, ITATIBA: 4, AMPARO: 3, 'SERRA NEGRA': 2, SOCORRO: 2, PERUIBE: 1, CARAGUATATUBA: 1, 'PILAR DO SUL': 1, IBIUNA: 2, JUQUIA: 1, CAPIVARI: 3, TIETE: 2, PIRACAIA: 1 }
const SEGS = { alimentos: ['Alimentos', 'Laticínios', 'Massas'], bebidas: ['Bebidas', 'Águas'], plasticos: ['Plásticos', 'Embalagens Plásticas'], metalurgia: ['Metalúrgica', 'Aços', 'Fundição'], maquinas: ['Máquinas', 'Equipamentos'], estruturas_galpoes: ['Estruturas Metálicas', 'Galpões'], eventos_shows: ['Eventos', 'Palcos e Tendas'], papel_embalagens: ['Papelão Ondulado', 'Embalagens'], atacadistas: ['Distribuidora', 'Atacado'], autopecas: ['Autopeças', 'Componentes Automotivos'], moveis_colchoes: ['Móveis', 'Colchões'], ceramica: ['Cerâmica', 'Pisos'] }
const NOMES = ['Horizonte', 'Santa Rita', 'Paulista', 'Nova Era', 'Três Irmãos', 'Bandeirantes', 'Primavera', 'Vale do Sol', 'Aliança', 'Progresso', 'São Jorge', 'Boa Vista', 'Planalto', 'Continental', 'Estrela', 'Ipiranga', 'União', 'Serra Azul', 'Modelo', 'Central']
const VEIC = ['Truck baú', 'Carreta sider', 'Truck sider', 'Carreta aberta', 'Munck']
let semente = 7
const sorte = (n) => { semente = (semente * 48271) % 2147483647; return semente % n }
const [, LAT, LON] = CIDADES_SP['SAO PAULO']
const kmDe = (c) => { const p = CIDADES_SP[c]; return p ? Math.round(Math.hypot((p[2] - LON) * 102.1, (p[1] - LAT) * 110.9)) : null }

export function criarRadarDemo({ LIVRES, MINHAS, item, h, IA_PRONTA }) {
  const extra = (e, forca) => Object.assign(e, { fora_sp: sorte(10) < forca, exporta: sorte(10) < forca - 2, vaga_logistica: sorte(14) === 0, site: sorte(3) > 0, unidades: sorte(5) === 0 ? 2 + sorte(4) : 1, gigante: sorte(12) === 0, veiculo: VEIC[sorte(VEIC.length)] })
  LIVRES.forEach((e) => extra(e, 5))
  const chaves = Object.keys(SEGS)
  let n = 100
  for (const [c, peso] of Object.entries(PESO)) for (let k = 0; k < peso && CIDADES_SP[c]; k++) {
    const seg = chaves[sorte(chaves.length)], nota = 38 + sorte(48)
    const nome = `${SEGS[seg][sorte(SEGS[seg].length)]} ${NOMES[sorte(NOMES.length)]}`
    const e = item(String(n++), nome, c, 'SP', seg, nota)
    if (sorte(5) < 2) e.email = null
    if (sorte(5) < 2) e.whatsapp = null
    LIVRES.push(extra(e, nota > 70 ? 6 : 3))
  }
  const fechada = (cnpj, nome, c, seg, nota, status, canal, horas, nota2, x = {}) => ({ ...item(cnpj, nome, c, 'SP', seg, nota), status, tentativas: 2, ultimo_canal: canal, ultimo_em: h(horas), ultima_anotacao: nota2, lead_id: status === 'virou_lead' ? 'l1' : null, responsavel_nome: 'Pedro', ...x })
  Object.assign(MINHAS.find((m) => m.cnpj === '4') ?? {}, { ultimo_canal: 'ligacao', ultimo_em: h(26), tentativas: 1 })
  const OUTRAS = [
    fechada('9001', 'Bebidas Cantareira', 'MAIRIPORA', 'bebidas', 84, 'virou_lead', 'ligacao', 50, 'Pediu cotação de 2 carretas por semana para o Rio.'),
    fechada('9002', 'Plásticos Anhanguera', 'JUNDIAI', 'plasticos', 73, 'sem_interesse', 'ligacao', 74, 'Tem contrato até junho.'),
    fechada('9003', 'Móveis Bela Vista', 'ITATIBA', 'moveis_colchoes', 66, 'sem_resposta', 'ligacao', 120, null),
    fechada('9004', 'Aços Tamanduateí', 'SANTO ANDRE', 'metalurgia', 81, 'atendeu', 'whatsapp', 27, 'Manda carga de bobina toda sexta.', { responsavel_nome: 'José Carlos', meu: false }),
    fechada('9005', 'Papelão Mantiqueira', 'TAUBATE', 'papel_embalagens', 78, 'ligar_depois', 'ligacao', 48, 'Falar com a Denise.', { responsavel_nome: 'José Carlos', meu: false, retornar_em: h(-20) }),
  ]
  MINHAS.push(fechada('9010', 'Cerâmica Porto Feliz', 'PORTO FELIZ', 'ceramica', 83, 'atendeu', 'ligacao', 28, 'Manda piso para Minas, quer preço de truck.'))
  let feitos = 0
  const max = 30
  return {
    prospeccao_radar_buscar: ({ p_filtros: f }) => {
      const base = LIVRES.map((e) => ({ ...e, km: kmDe(e.municipio) })).filter((e) => e.km <= f.raio && e.nota >= f.nota && (!f.email || e.email) && (!f.whatsapp || e.whatsapp) && (!f.fora_sp || e.fora_sp) && (!f.exporta || e.exporta)
        && (!f.q || `${e.empresa} ${CIDADES_SP[e.municipio]?.[0]}`.toLowerCase().includes(f.q.toLowerCase())))
      const naCidade = (e) => !f.cidades.length || f.cidades.includes(e.municipio), noSeg = (e) => !f.segmentos.length || f.segmentos.includes(e.segmento)
      const alvo = base.filter((e) => naCidade(e) && noSeg(e)).sort((a, b) => b.nota - a.nota || a.km - b.km)
      const cid = {}, seg = {}
      base.filter(noSeg).forEach((e) => { (cid[e.municipio] ??= { cidade: e.municipio, km: e.km, n: 0 }).n++ })
      base.filter(naCidade).forEach((e) => { seg[e.segmento] = (seg[e.segmento] ?? 0) + 1 })
      return { total: alvo.length, cidades: Object.values(cid), segmentos: seg, vagas: Math.max(0, max - MINHAS.length), vagas_max: max,
        itens: alvo.slice((f.pagina - 1) * 20, f.pagina * 20).map(({ telefone, whatsapp, email, ...e }) => ({ ...e, tem_email: !!email, tem_whatsapp: !!whatsapp })) }
    },
    prospeccao_radar_pegar: ({ p_cnpjs, p_ia }) => {
      let pegas = 0, ia = 0
      for (const c of p_cnpjs) {
        const k = LIVRES.findIndex((e) => e.cnpj === c)
        if (k < 0 || MINHAS.length >= max) continue
        const e = LIVRES.splice(k, 1)[0]
        MINHAS.push(Object.assign(e, { status: 'reservada', tentativas: 0 })); pegas++
        if (p_ia && e.email) { ia++; IA_PRONTA.set(c, { id: `s${c}`, status: 'ok', criado_em: h(0), motivo: 'Primeiro contato: fala do que a empresa faz e pergunta quem cuida do frete.', texto: `Oi, tudo bem?\n\nAqui é da RBR Cargo. Vi que vocês ficam em ${CIDADES_SP[e.municipio]?.[0] ?? e.municipio} e trabalhamos com carga fechada na região, em truck e carreta, com caminhoneiros parceiros credenciados e homologados.\n\nQuem cuida do frete aí? Queria entrar na próxima cotação de vocês.` }) }
      }
      return { pegas, ocupadas: 0, limite: false, ia }
    },
    prospeccao_radar_minhas: ({ p_todos }) => {
      feitos = MINHAS.filter((m) => m.ultimo_em && Date.now() - Date.parse(m.ultimo_em) < 12 * 3_600_000).length
      const itens = [...MINHAS, ...OUTRAS.filter((o) => p_todos || o.meu !== false)].map((m) => ({ meu: true, lead_id: null, ultimo_canal: null, ultimo_em: null, ...m, responsavel_nome: m.responsavel_nome ?? 'Pedro' }))
      return { itens: structuredClone(itens), numeros: p_todos ? { hoje: feitos + 7, contatos: 64, conversas: 18, leads: 3 } : { hoje: feitos + 3, contatos: 34, conversas: 11, leads: 2 } }
    },
  }
}
