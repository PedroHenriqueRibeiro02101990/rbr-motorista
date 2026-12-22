// O dia das cargas, para o Início: em que ponto da esteira cada uma está, o que coleta e entrega agora e o que ainda é pendência.
// Regras puras; quem lê o banco é cargasDoDiaDb.
import type { ColunaOperacao, PosicaoOperacao } from './quadros.ts'
import { JA_COLETOU } from './situacaoCarga.ts'

export interface CargaDia {
  id: string; status: string; cliente: string; origem: string; destino: string
  pos: PosicaoOperacao | null
  pendencia: { texto: string; onde: 'operacoes' | 'fiscal'; peso: number } | null
  coleta_prevista: string | null; entrega_prevista: string | null; desde: string
}

export const FASES: { id: string; rotulo: string; colunas: ColunaOperacao[] }[] = [
  { id: 'chegou', rotulo: 'Chegou do Comercial', colunas: ['para_assumir'] },
  { id: 'preparo', rotulo: 'Preparando', colunas: ['sem_motorista', 'alocado'] },
  { id: 'fiscal', rotulo: 'No fiscal', colunas: ['trava_saida'] },
  { id: 'coleta', rotulo: 'Na coleta', colunas: ['liberado', 'carregando'] },
  { id: 'estrada', rotulo: 'Na estrada', colunas: ['transito'] },
  { id: 'fechar', rotulo: 'Entregue, falta fechar', colunas: ['aguardando_canhoto', 'trava_baixa'] },
]
export function contarFases(cargas: Pick<CargaDia, 'pos'>[]): { id: string; rotulo: string; n: number }[] {
  return FASES.map((f) => ({ id: f.id, rotulo: f.rotulo, n: cargas.filter((c) => c.pos && f.colunas.includes(c.pos.coluna)).length }))
}

export interface ItemAgenda { id: string; tipo: 'coleta' | 'entrega'; em: string; cliente: string; cidade: string; atrasada: boolean }
const JA_ENTREGOU = new Set<string>(['aguardando_canhoto', 'trava_baixa', 'finalizada'])
/** Coletas e entregas que ainda não aconteceram: as atrasadas e as dos próximos `dias` dias, na ordem do relógio. */
export function agendaCargas(cargas: CargaDia[], agora: number, dias = 3): ItemAgenda[] {
  const fim = new Date(agora)
  fim.setHours(24 * dias, 0, 0, 0)
  const itens: ItemAgenda[] = []
  for (const c of cargas) {
    const col = c.pos?.coluna
    if (!col || JA_ENTREGOU.has(col)) continue
    const por = (tipo: ItemAgenda['tipo'], em: string | null, cidade: string) => {
      if (em && Date.parse(em) < fim.getTime()) itens.push({ id: c.id, tipo, em, cliente: c.cliente, cidade, atrasada: Date.parse(em) < agora })
    }
    if (!JA_COLETOU.has(col)) por('coleta', c.coleta_prevista, c.origem)
    por('entrega', c.entrega_prevista, c.destino)
  }
  return itens.sort((a, b) => a.em.localeCompare(b.em))
}
export function diaAgenda(iso: string, agora: number): string {
  const dia = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime() }
  const n = Math.round((dia(Date.parse(iso)) - dia(agora)) / 86_400_000)
  if (n < 0) return 'Atrasadas'
  return n === 0 ? 'Hoje' : n === 1 ? 'Amanhã' : new Date(iso).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' })
}

// ---------------------------------------------------------------- Avisos
export interface AvisoAberto { id: string; tipo: string; referencia_id: string | null; conteudo: string | null; criado_em: string }
const ACABOU = new Set(['finalizada', 'fechada', 'cancelada'])
/** O aviso some sozinho quando a carga dele terminou: ninguém precisa voltar aqui só para marcar como lido. */
export function avisosQueValem<T extends AvisoAberto>(avisos: T[], statusDaCarga: Map<string, string>): T[] {
  return avisos.filter((a) => !a.referencia_id || !ACABOU.has(statusDaCarga.get(a.referencia_id) ?? ''))
}
/** No Início, o aviso de uma carga que já está na lista não vira uma segunda linha sobre a mesma coisa. */
export const avisosSemRepetir = <T extends AvisoAberto>(avisos: T[], cargasNaLista: Set<string>): T[] => avisos.filter((a) => !a.referencia_id || !cargasNaLista.has(a.referencia_id))
