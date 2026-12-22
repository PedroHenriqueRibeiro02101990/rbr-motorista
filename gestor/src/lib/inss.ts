import { formatDate as fmtData, formatMoney as brl } from '../../../shared/format.ts'

// Ciclo do INSS retido do motorista autônomo: avisar no fechamento, pagar o líquido, recolher até o dia 20 e entregar o comprovante.

export interface LinhaInss {
  competencia: string
  vencimento: string
  parceiro_id: string
  parceiro_nome: string
  parceiro_cpf: string | null
  operacoes: number
  frete_bruto: number
  base: number
  inss_retido: number
}

const vespera = (iso: string) => new Date(Date.parse(`${iso}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10)

/** O vencimento cai no dia útil anterior quando o dia 20 é fim de semana ou feriado. */
export function diaUtilAnterior(iso: string, feriados: Set<string>): string {
  let d = iso
  for (let i = 0; i < 15; i++) {
    const semana = new Date(`${d}T12:00:00`).getDay()
    if (semana !== 0 && semana !== 6 && !feriados.has(d)) return d
    d = vespera(d)
  }
  return d
}

export const nomeMes = (d: string) => new Date(`${d.slice(0, 7)}-15T12:00:00`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })

export interface MesInss {
  competencia: string
  vencimento: string
  total: number
  linhas: LinhaInss[]
  /** Contas a pagar do INSS desse mês. Vazio = mês anterior à regra: o sistema não sabe se a guia foi paga. */
  contas: { id: string; aberto: number }[]
  situacao: 'pago' | 'a_pagar' | 'vencido' | 'sem_conta'
}

export function mesesInss(linhas: LinhaInss[], contas: { id: string; competencia: string; saldo_aberto: number }[], feriados: Set<string>, hoje: string): MesInss[] {
  const comps = [...new Set(linhas.map((l) => l.competencia))].sort().reverse()
  return comps.map((c) => {
    const ls = linhas.filter((l) => l.competencia === c)
    const cs = contas.filter((x) => x.competencia === c).map((x) => ({ id: x.id, aberto: Number(x.saldo_aberto) }))
    const vencimento = diaUtilAnterior(ls[0].vencimento, feriados)
    const situacao = !cs.length ? 'sem_conta' : cs.every((x) => x.aberto <= 0) ? 'pago' : vencimento < hoje ? 'vencido' : 'a_pagar'
    return { competencia: c, vencimento, total: ls.reduce((s, l) => s + Number(l.inss_retido), 0), linhas: ls, contas: cs, situacao }
  })
}

const primeiro = (nome: string | null | undefined) => (nome ?? '').trim().split(/\s+/)[0] || 'motorista'

/** Mensagem do fechamento: o motorista sabe do desconto antes de carregar. */
export const avisoDesconto = (nome: string | null | undefined, r: { frete_bruto: number; inss_retido: number; valor_liquido: number }) =>
  `Olá, ${primeiro(nome)}. O frete combinado é ${brl(r.frete_bruto)}. Como você é autônomo, a lei manda a transportadora descontar o INSS: ${brl(r.inss_retido)}. ` +
  `Você recebe ${brl(r.valor_liquido)}. Esse valor conta para a sua aposentadoria e depois eu te mando o comprovante. RBR Cargo`

export const avisoComprovante = (l: LinhaInss) =>
  `Olá, ${primeiro(l.parceiro_nome)}. Segue o comprovante do INSS descontado dos seus fretes de ${nomeMes(l.competencia)}: ${brl(Number(l.inss_retido))} sobre ${brl(Number(l.frete_bruto))} de frete. RBR Cargo`

export const resumoMes = (m: MesInss) => `${brl(m.total)} de ${nomeMes(m.competencia)}, vence ${fmtData(m.vencimento)}`
