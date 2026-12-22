// O que a lista precisa dizer de cada carga em uma olhada: onde ela está, o que falta e se é urgente.
// Lê a mesma posição do Quadro. Regras puras.
import { continuarCarga, type LinkContinuar } from './continuarCarga.ts'
import { COLUNAS_OPERACAO, type PosicaoOperacao } from './quadros.ts'

export type Tom = 'perigo' | 'agir' | 'andando' | 'fim'
export interface Situacao { onde: string; cor: string; falta: string; tom: Tom }

const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export function situacaoCarga(pos: PosicaoOperacao | null | undefined, link: LinkContinuar | null | undefined): Situacao | null {
  if (!pos) return null
  if (pos.travado) return { onde: 'Travada', cor: '#d64545', falta: `${pos.travado.motivo} · com ${pos.travado.dono}`, tom: 'perigo' }
  const col = COLUNAS_OPERACAO.find((c) => c.id === pos.coluna)
  const base = { onde: col?.rotulo ?? '', cor: col?.cor ?? '#8a93a6' }
  if (pos.coluna === 'finalizada') return { ...base, falta: '', tom: 'fim' }
  if (pos.coluna === 'para_assumir') return { ...base, falta: 'Alguém da Operação precisa assumir', tom: 'agir' }
  if (pos.coluna === 'sem_motorista') return { ...base, falta: 'Escolher o motorista', tom: 'agir' }
  if (pos.coluna === 'alocado' && pos.faltam.length) return { ...base, falta: `Falta: ${pos.faltam.join(', ')}`, tom: 'agir' }
  const c = continuarCarga(pos, link ?? null)
  if (c && c.acao !== 'esperar' && c.acao !== 'sem_link') return { ...base, falta: maiuscula(c.resumo), tom: 'agir' }
  if (pos.faltam.length) return { ...base, falta: `Falta: ${pos.faltam.join(', ')}`, tom: pos.coluna === 'carregando' ? 'agir' : 'andando' }
  return { ...base, falta: c?.titulo ?? '', tom: 'andando' }
}

/** Carga que está esperando alguém da equipe, com a tela onde se resolve. Nulo = está andando sozinha (ou com o motorista). */
export function pendenciaDaCarga(pos: PosicaoOperacao | null | undefined, link: LinkContinuar | null | undefined): { texto: string; onde: 'operacoes' | 'fiscal'; peso: number } | null {
  const s = situacaoCarga(pos, link)
  if (!pos || !s || s.tom === 'fim') return null
  if (s.tom === 'perigo') return { texto: s.falta, onde: /^(CT-e|MDF-e|CIOT|Vale)/.test(pos.travado?.motivo ?? '') ? 'fiscal' : 'operacoes', peso: 0 }
  const emitir = pos.faltam.filter((f) => ['CT-e', 'Vale-pedágio', 'CIOT', 'MDF-e'].includes(f))
  if (pos.coluna === 'carregando' && emitir.length) return { texto: `Já está carregando. Emitir: ${emitir.join(', ')}`, onde: 'fiscal', peso: 0 }
  if (pos.coluna === 'trava_saida' && emitir.length) return { texto: `Emitir: ${emitir.join(', ')}`, onde: 'fiscal', peso: 2 }
  if (s.tom !== 'agir') return null
  return { texto: s.falta, onde: 'operacoes', peso: pos.retomar ? 1 : pos.coluna === 'para_assumir' ? 1 : 3 }
}

/** Aviso ao lado da data de coleta. Só antes de coletar. */
export function avisoColeta(coleta: string | null | undefined, jaColetou: boolean, agora: number): 'atrasada' | 'hoje' | null {
  if (!coleta || jaColetou) return null
  const falta = Date.parse(coleta) - agora
  return falta < 0 ? 'atrasada' : falta < 24 * 3_600_000 ? 'hoje' : null
}
export const JA_COLETOU = new Set(['transito', 'aguardando_canhoto', 'trava_baixa', 'finalizada', 'carregando'])
