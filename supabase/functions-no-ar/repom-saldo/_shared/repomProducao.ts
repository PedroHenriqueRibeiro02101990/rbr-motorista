// Proteções da PRIMEIRA emissão real na Repom (produção). Sem Deno e sem rede (testes em repomProducao.test.ts).
// Interruptor REPOM_PRODUCAO_LIBERADA (padrão "nao"; só o texto exato "sim" libera). Em QA nada disto bloqueia.
// Regras em produção: só gestor_rbr (já garantido pelo servir); interruptor ligado; no máximo N emissões por dia e por tipo
// (REPOM_LIMITE_EMISSAO_DIA, padrão 1: 1 vale e 1 contrato por dia no início); uma emissão por vez; TAG apta para o vale.
// Erros (inclusive 316) NUNCA geram nova tentativa automática: a nova tentativa só acontece quando alguém clica de novo.
import { travaLiberada } from './repomTrava.ts'

export const LIMITE_EMISSAO_DIA_PADRAO = 1
export const PRAZO_CANCELAR_MS = 15 * 60_000 // prazo para cancelar informado pela Repom (TAG: 15 min)
export const MSG_PRODUCAO_DESLIGADA = 'Produção da Repom ainda não liberada para emitir.'
export const MSG_EM_ANDAMENTO = 'Há uma emissão da Repom em andamento. Aguarde terminar: uma por vez.'
export const MSG_TAG_NAO_APTA = 'A TAG desta placa não está ativa e apta para vale-pedágio. Não emito.'

export const produtoLiberada = (v: string | null | undefined) => travaLiberada(v)

export function limiteEmissaoDia(v: string | null | undefined): number {
  const n = Number(String(v ?? '').trim())
  return Number.isInteger(n) && n > 0 ? n : LIMITE_EMISSAO_DIA_PADRAO
}

export type TipoEmissao = 'vpo' | 'frete'
export type VereditoProducao = { permitido: true } | { permitido: false; status: 503 | 409 | 429 | 422; erro: string }

export function decidirProducao(p: { ambiente: 'qa' | 'prd'; liberada: boolean; tipo: TipoEmissao; emitidasHoje: number; limite: number; emAndamento: boolean; tagApta?: boolean }): VereditoProducao {
  if (p.ambiente !== 'prd') return { permitido: true }
  if (!p.liberada) return { permitido: false, status: 503, erro: MSG_PRODUCAO_DESLIGADA }
  if (p.emAndamento) return { permitido: false, status: 409, erro: MSG_EM_ANDAMENTO }
  if (p.emitidasHoje >= p.limite) return { permitido: false, status: 429, erro: `Limite de hoje atingido: ${p.limite} ${p.tipo === 'vpo' ? 'vale(s)' : 'contrato(s)'} por dia no início. Faça o próximo amanhã ou peça para aumentar o limite.` }
  if (p.tipo === 'vpo' && p.tagApta === false) return { permitido: false, status: 422, erro: MSG_TAG_NAO_APTA }
  return { permitido: true }
}

/** Segundos que faltam para o fim do prazo de cancelamento (0 = acabou). A contagem regressiva da tela usa só isto. */
export function segundosParaCancelar(emitidoEm: string | number, agora = Date.now(), prazoMs = PRAZO_CANCELAR_MS): number {
  const t = typeof emitidoEm === 'number' ? emitidoEm : new Date(emitidoEm).getTime()
  if (!Number.isFinite(t)) return 0
  return Math.max(0, Math.ceil((t + prazoMs - agora) / 1000))
}
export const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
