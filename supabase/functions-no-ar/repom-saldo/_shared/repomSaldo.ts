// Saldo Repom (contas 9520 Frete e 9501 Vale-pedágio). Sem Deno e sem rede: tudo entra por `deps` (testes em repomSaldo.test.ts).
// O que os documentos dizem (docs/repom/SALDO-LEITURA-COMPLETA-2026-11-26.md):
//  - 9520: o guia 3.0 só cita o NOME `GET /Balance/Financial/GetByDateInicialDateFinal`; formato, host e login do Relatório NÃO constam.
//  - 9501: NÃO há API de saldo (só tela inicial do portal e relatório "Extrato VPR Pré-Pago").
// Por isso: 9520 só devolve saldo da API quando `interpretarSaldoFrete` (a ÚNICA camada a ajustar) souber ler a resposta e a trava
// REPOM_FRETE_SALDO_API_CONFIRMADA estiver "sim"; senão "saldo por API ainda não configurado". Nunca inventa campo. 9501 é sempre manual.
import type { SaidaFluxo } from './repomFluxos.ts'

export type ContaRepom = '9520' | '9501'
export const CONTAS: ContaRepom[] = ['9520', '9501']
export const NOME_CONTA: Record<ContaRepom, string> = { '9520': 'Frete 9520', '9501': 'Vale-pedágio 9501' }

export const CACHE_MS = 60_000 // não martelar a API
export const FORCAR_MIN_MS = 15_000 // "Consultar saldo" força nova consulta no máximo 1 vez a cada 15 s
export const VALIDADE_MANUAL_MS = 24 * 3_600_000 // saldo digitado vale como "conhecido" por 24 h
export const VALIDADE_API_PARA_EMITIR_MS = 10 * 60_000 // na hora de emitir usa a última consulta de até 10 min (não chama a Repom de novo)
export const MSG_SALDO_DESLIGADO = 'Consulta de saldo Repom desligada'
export const MSG_API_NAO_CONFIGURADA = 'Saldo por API ainda não configurado'
export const MSG_SEM_API = 'A API não informa saldo desta conta'

export type OrigemSaldo = 'api' | 'manual'
export interface SaldoManual { valor: number; informado_por: string; informado_em: string }
export type EstadoSaldo = 'ok' | 'nao_configurado' | 'sem_api' | 'erro'
export interface SaldoConta {
  conta: ContaRepom
  nome: string
  estado: EstadoSaldo
  saldo: number | null
  moeda: 'BRL'
  consultado_em: string | null
  ambiente: 'qa' | 'prd'
  origem: OrigemSaldo | null
  mensagem: string | null
  /** último valor digitado à mão (aparece mesmo quando a API responde, só para conferência) */
  manual: SaldoManual | null
}

/** ÚNICO PONTO a ajustar quando a Karen responder o formato do Balance. Enquanto não souber, devolve null (nunca adivinha campo). */
export function interpretarSaldoFrete(_bruto: unknown): number | null {
  return null
}

export type ResultadoApi9520 = { estado: 'ok'; saldo: number; consultado_em: string } | { estado: 'nao_configurado' } | { estado: 'erro'; mensagem: string }

/** Chama a API do saldo da 9520 por UMA função (injetada), sem expor token nem corpo bruto. */
export async function saldoApi9520(p: {
  confirmada: boolean
  consultar: () => Promise<{ ok: boolean; http: number; erro?: string; bruto?: unknown; dados?: unknown }>
  interpretar?: (bruto: unknown) => number | null
  agora: number
}): Promise<ResultadoApi9520> {
  if (!p.confirmada) return { estado: 'nao_configurado' }
  const r = await p.consultar()
  if (!r.ok) return { estado: 'erro', mensagem: r.http === 401 ? 'A Repom recusou o login do saldo (o Relatório pode exigir login financeiro separado).' : r.erro ?? 'A Repom não respondeu o saldo.' }
  const v = (p.interpretar ?? interpretarSaldoFrete)(r.dados ?? r.bruto)
  if (v == null || !Number.isFinite(v)) return { estado: 'nao_configurado' } // resposta que não sabemos ler: não inventa
  return { estado: 'ok', saldo: Math.round(v * 100) / 100, consultado_em: new Date(p.agora).toISOString() }
}

export type DecisaoConsulta = { usar: 'cache' } | { usar: 'consultar' } | { usar: 'cache'; aguarde: true }
/** Cache de 60 s; "forçar" só vale depois de 15 s da última consulta (antes disso devolve o cache com aviso). */
export function decidirConsulta(ultimaEm: number | null, forcar: boolean, agora: number): DecisaoConsulta {
  if (ultimaEm == null) return { usar: 'consultar' }
  const idade = agora - ultimaEm
  if (forcar) return idade >= FORCAR_MIN_MS ? { usar: 'consultar' } : { usar: 'cache', aguarde: true }
  return idade < CACHE_MS ? { usar: 'cache' } : { usar: 'consultar' }
}

export const manualRecente = (m: SaldoManual | null | undefined, agora: number): boolean => {
  if (!m) return false
  const t = new Date(m.informado_em).getTime()
  return Number.isFinite(t) && agora - t >= 0 && agora - t <= VALIDADE_MANUAL_MS
}

export const validarContaValor = (conta: unknown, valor: unknown): string | null => {
  if (!CONTAS.includes(conta as ContaRepom)) return 'Conta desconhecida.'
  const n = Number(valor)
  if (valor == null || valor === '' || !Number.isFinite(n) || n < 0 || n > 100_000_000) return 'Informe um saldo válido (zero ou mais).'
  return null
}

export interface DepsSaldo {
  ambiente: 'qa' | 'prd'
  saldoLiberado: boolean
  agora?: number
  /** última consulta da API da 9520 (do cache) */
  ultimaApi(conta: ContaRepom): Promise<{ em: number; saldo: number } | null>
  consultarApi9520(): Promise<ResultadoApi9520>
  lerManual(conta: ContaRepom): Promise<SaldoManual | null>
  gravarManual(conta: ContaRepom, valor: number): Promise<SaldoManual>
}
export interface EntradaSaldo { acao: 'consultar' | 'registrar_manual'; forcar?: boolean; conta?: string; valor?: number }

const recusa = (status: number, erro: string): SaidaFluxo => ({ status, corpo: { ok: false, erro } })

export async function fluxoSaldo(e: EntradaSaldo, d: DepsSaldo): Promise<SaidaFluxo> {
  if (!d.saldoLiberado) return recusa(503, MSG_SALDO_DESLIGADO)
  const agora = d.agora ?? Date.now()

  if (e.acao === 'registrar_manual') {
    const inval = validarContaValor(e.conta, e.valor)
    if (inval) return recusa(422, inval)
    const m = await d.gravarManual(e.conta as ContaRepom, Math.round(Number(e.valor) * 100) / 100)
    return { status: 200, corpo: { ok: true, conta: e.conta, manual: m, aviso: 'Informado manualmente.' } }
  }
  if (e.acao !== 'consultar') return recusa(400, 'Ação desconhecida.')

  let cache = false
  let aguarde = false
  let api: ResultadoApi9520 | null = null
  const ult = await d.ultimaApi('9520')
  const dec = decidirConsulta(ult?.em ?? null, e.forcar === true, agora)
  if (dec.usar === 'cache' && ult) {
    cache = true
    aguarde = 'aguarde' in dec
    api = { estado: 'ok', saldo: ult.saldo, consultado_em: new Date(ult.em).toISOString() }
  } else {
    api = await d.consultarApi9520()
  }

  const contas: SaldoConta[] = []
  for (const conta of CONTAS) {
    const manual = await d.lerManual(conta)
    const base = { conta, nome: NOME_CONTA[conta], moeda: 'BRL' as const, ambiente: d.ambiente, manual }
    if (conta === '9501') {
      contas.push(manual && manualRecente(manual, agora)
        ? { ...base, estado: 'ok', saldo: manual.valor, consultado_em: manual.informado_em, origem: 'manual', mensagem: 'Informado manualmente.' }
        : { ...base, estado: 'sem_api', saldo: null, consultado_em: null, origem: null, mensagem: MSG_SEM_API })
      continue
    }
    if (api?.estado === 'ok') contas.push({ ...base, estado: 'ok', saldo: api.saldo, consultado_em: api.consultado_em, origem: 'api', mensagem: null })
    else if (manual && manualRecente(manual, agora)) contas.push({ ...base, estado: 'ok', saldo: manual.valor, consultado_em: manual.informado_em, origem: 'manual', mensagem: 'Informado manualmente.' })
    else if (api?.estado === 'erro') contas.push({ ...base, estado: 'erro', saldo: null, consultado_em: null, origem: null, mensagem: api.mensagem })
    else contas.push({ ...base, estado: 'nao_configurado', saldo: null, consultado_em: null, origem: null, mensagem: MSG_API_NAO_CONFIGURADA })
  }
  return { status: 200, corpo: { ok: true, ambiente: d.ambiente, emTeste: d.ambiente !== 'prd', cache, ...(aguarde ? { aguarde: 'Aguarde alguns segundos para consultar de novo.' } : {}), contas } }
}

// ---------- saldo conhecido na hora de emitir (sem chamar a Repom de novo) ----------

export interface SaldoConhecido { saldo: number | null; origem: OrigemSaldo | null }
/** Último saldo conhecido: API recente (até 10 min) ou valor manual recente (até 24 h); o mais novo vence. */
export function saldoConhecido(p: { api: { em: number; saldo: number } | null; manual: SaldoManual | null; agora: number }): SaldoConhecido {
  const api = p.api && p.agora - p.api.em <= VALIDADE_API_PARA_EMITIR_MS && p.agora >= p.api.em ? p.api : null
  const man = manualRecente(p.manual, p.agora) ? p.manual : null
  if (api && man) return new Date(man.informado_em).getTime() > api.em ? { saldo: man.valor, origem: 'manual' } : { saldo: api.saldo, origem: 'api' }
  if (api) return { saldo: api.saldo, origem: 'api' }
  if (man) return { saldo: man.valor, origem: 'manual' }
  return { saldo: null, origem: null }
}

const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export type DecisaoSaldoEmitir = { acao: 'liberar' } | { acao: 'bloquear'; mensagem: string; faltam: number } | { acao: 'confirmar'; mensagem: string }
/** Saldo conhecido menor que o valor: bloqueia. Saldo desconhecido: pede confirmação explícita. */
export function decidirSaldoParaEmitir(conta: ContaRepom, valor: number, s: SaldoConhecido): DecisaoSaldoEmitir {
  if (s.saldo == null) return { acao: 'confirmar', mensagem: `Não sei o saldo da conta ${conta} (a API não informa e não há valor digitado nas últimas 24 h). Confirme que conferiu o saldo no portal.` }
  if (s.saldo < valor) {
    const faltam = Math.round((valor - s.saldo) * 100) / 100
    return { acao: 'bloquear', faltam, mensagem: `Saldo insuficiente na conta ${conta}: faltam ${brl(faltam)}.` }
  }
  return { acao: 'liberar' }
}
