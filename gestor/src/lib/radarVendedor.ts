// Radar do vendedor e Minhas empresas: regras PURAS (sem rede, sem React). Testadas em gestor/test/radarVendedor.test.ts.
// O banco decide quem está livre e quem pode ver (funções prospeccao_radar_*, migration 20261222-1200).
import { CIDADES_SP } from './cidadesSp.ts'
import { SEGMENTOS_RADAR } from './radar.ts'
import { textoRetorno, type ItemTrab } from './prospeccaoTrab.ts'

export type FiltrosRadar = { q: string; raio: number; nota: number; segmentos: string[]; cidades: string[]; email: boolean; whatsapp: boolean; fora_sp: boolean; exporta: boolean; pagina: number }
export const FILTROS_RADAR: FiltrosRadar = { q: '', raio: 150, nota: 0, segmentos: [], cidades: [], email: false, whatsapp: false, fora_sp: false, exporta: false, pagina: 1 }
export const POR_PAGINA = 20

export type EmpresaRadar = {
  cnpj: string; empresa: string; municipio: string | null; uf: string | null; km: number | null; segmento: string | null; atividade: string | null; porte: string | null; gigante: boolean
  nota: number | null; veiculo: string | null; tem_email: boolean; tem_whatsapp: boolean; site: boolean; fora_sp: boolean; exporta: boolean; frota_propria: boolean; vaga_logistica: boolean; unidades: number | null
}
export type CidadeRadar = { cidade: string; km: number | null; n: number }
export type RespostaRadar = { total: number; cidades: CidadeRadar[]; segmentos: Record<string, number>; vagas: number; vagas_max: number; itens: EmpresaRadar[] }

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '')
/** "Santo André" vira "SANTO ANDRE", como a base da Receita escreve. Cidade que não conhecemos (ou ainda sendo digitada) vira ''. */
export function chaveCidade(s: string): string {
  const k = semAcento(s).trim().toUpperCase()
  return k in CIDADES_SP ? k : ''
}
export const nomeCidade = (m: string | null | undefined): string | null => (m ? CIDADES_SP[m]?.[0] ?? m : null)
const LABEL_SEG: Record<string, string> = Object.fromEntries(SEGMENTOS_RADAR.map((s) => [s.slug, s.label]))
export const nomeSegmento = (s: string | null | undefined): string | null => (s ? LABEL_SEG[s] ?? s : null)

const MINUSCULAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'para', 'com'])
const SIGLAS = new Set(['SA', 'S/A', 'S.A', 'S.A.', 'ME', 'EPP', 'EIRELI', 'ABC', 'SP', 'II', 'III', 'IV'])
/** A Receita escreve tudo em maiúsculas; na tela o nome fica legível. Nome que já tem minúscula não muda. */
export function nomeEmpresa(s: string): string {
  if (/[a-zà-ú]/.test(s)) return s
  return s.trim().split(/\s+/).map((p, i) => {
    if (SIGLAS.has(p) || /\d/.test(p) || !/[AEIOUÀ-Ü]/.test(p)) return p
    const m = p.toLowerCase()
    return i > 0 && MINUSCULAS.has(m) ? m : m.replace(/(^|[-/.(&'])([a-zà-ú])/g, (_, a: string, b: string) => a + b.toUpperCase())
  }).join(' ')
}
/** Nome, cidade e segmento do jeito que a pessoa lê. */
export const legivel = <T extends { empresa: string; municipio: string | null; segmento?: string | null }>(i: T): T => ({ ...i, empresa: nomeEmpresa(i.empresa), municipio: nomeCidade(i.municipio), ...('segmento' in i ? { segmento: nomeSegmento(i.segmento) } : {}) })

export const RAIO_MAX = 150
const [, LAT0, LON0] = CIDADES_SP['SAO PAULO']
/** Distância no desenho (0 a 1). Raiz quadrada: abre a Grande São Paulo, que é onde está a maioria. */
export const escalaKm = (km: number) => Math.sqrt(Math.min(Math.max(km, 0), RAIO_MAX) / RAIO_MAX)
/** Onde a cidade cai no radar: direção real a partir da capital, x para leste e y para baixo, de -1 a 1. Null se não conhecemos a cidade. */
export function posicaoCidade(cidade: string, km: number | null): { x: number; y: number } | null {
  const c = CIDADES_SP[cidade]
  if (!c) return null
  const dx = (c[2] - LON0) * Math.cos((LAT0 * Math.PI) / 180) * 111.32, dy = (c[1] - LAT0) * 110.9
  const d = Math.hypot(dx, dy)
  if (d < 1) return { x: 0, y: 0 }
  const r = escalaKm(km ?? d)
  return { x: (dx / d) * r, y: (-dy / d) * r }
}

/** Por que vale falar com ela: no máximo 3, do mais forte para o mais fraco. */
export function motivos(e: EmpresaRadar): string[] {
  return [
    e.vaga_logistica && 'Contratando em logística', e.fora_sp && 'Vende para outros estados', e.exporta && 'Exporta',
    (e.unidades ?? 0) > 1 && `${e.unidades} unidades em SP`, e.gigante && 'Empresa grande', e.site && 'Site no ar',
  ].filter((x): x is string => !!x).slice(0, 3)
}

export type ItemMeu = Omit<ItemTrab, 'status'> & {
  status: 'reservada' | 'atendeu' | 'ligar_depois' | 'virou_lead' | 'sem_resposta' | 'sem_interesse' | 'telefone_errado' | 'nao_contatar'
  meu: boolean; lead_id: string | null; ultimo_canal: string | null; ultimo_em: string | null
}
export type NumerosMeus = { hoje: number; contatos: number; conversas: number; leads: number }
export type EtapaMinha = 'comecar' | 'voltar' | 'esperando' | 'conversa' | 'lead' | 'encerrada'
export const ETAPAS_MINHAS: readonly { id: EtapaMinha; nome: string; cor: string }[] = [
  { id: 'comecar', nome: 'Para começar', cor: '#8b93a3' }, { id: 'voltar', nome: 'Voltar a falar', cor: '#c47f12' }, { id: 'esperando', nome: 'Esperando resposta', cor: '#7a86c9' }, { id: 'conversa', nome: 'Em conversa', cor: 'var(--ac)' },
  { id: 'lead', nome: 'Virou lead', cor: '#1f8a5b' }, { id: 'encerrada', nome: 'Encerrada', cor: '#c4c9d2' },
]
export function etapaDe(i: Pick<ItemMeu, 'status' | 'tentativas'>): EtapaMinha {
  if (i.status === 'virou_lead') return 'lead'
  if (i.status === 'ligar_depois') return 'voltar'
  if (i.status === 'atendeu') return 'conversa'
  if (i.status === 'reservada') return i.tentativas ? 'esperando' : 'comecar'
  return 'encerrada'
}
export const aberta = (i: Pick<ItemMeu, 'status'>) => i.status === 'reservada' || i.status === 'atendeu' || i.status === 'ligar_depois'
export function proximoPasso(i: Pick<ItemMeu, 'status' | 'tentativas' | 'retornar_em'>, agora: Date): string {
  switch (i.status) {
    case 'virou_lead': return 'Fazer a cotação no Quadro'
    case 'ligar_depois': return textoRetorno(i, agora)?.texto ?? 'Marcar quando voltar'
    case 'atendeu': return 'Pedir a carga para cotar'
    case 'reservada': return i.tentativas ? 'Aguardar a resposta' : 'Fazer o primeiro contato'
    case 'sem_resposta': return 'Não respondeu, descansa 30 dias'
    case 'sem_interesse': return 'Sem interesse por agora'
    case 'telefone_errado': return 'Telefone errado'
    default: return 'Pediu para não ser contatada'
  }
}
const CANAL: Record<string, string> = { ligacao: 'Ligação', whatsapp: 'WhatsApp', email: 'E-mail', nota: 'Anotação' }
export function ultimoContato(i: Pick<ItemMeu, 'ultimo_canal' | 'ultimo_em'>, agora: Date): string {
  if (!i.ultimo_em || !i.ultimo_canal) return 'Nenhum contato ainda'
  const dia = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const d = Math.max(0, Math.round((dia(agora) - dia(new Date(i.ultimo_em))) / 86_400_000))
  return `${CANAL[i.ultimo_canal] ?? i.ultimo_canal} ${d === 0 ? 'hoje' : d === 1 ? 'ontem' : `há ${d} dias`}`
}

/** O que dizer depois de pegar as escolhidas. */
export function textoPegou(r: { pegas: number; ocupadas: number; limite: boolean; ia: number }): string {
  const p = [r.pegas === 1 ? '1 empresa agora é sua.' : `${r.pegas} empresas agora são suas.`]
  if (r.ia) p.push(r.ia === 1 ? 'A IA está escrevendo 1 e-mail.' : `A IA está escrevendo ${r.ia} e-mails.`)
  if (r.ocupadas) p.push(r.ocupadas === 1 ? '1 já estava com outra pessoa.' : `${r.ocupadas} já estavam com outra pessoa.`)
  if (r.limite) p.push('Você chegou ao máximo de empresas abertas.')
  return p.join(' ')
}
