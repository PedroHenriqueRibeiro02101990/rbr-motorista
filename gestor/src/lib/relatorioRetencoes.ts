// Relatório mensal de retenções do frete por CPF, para a contabilidade (que faz o recolhimento e as declarações; o TMS não paga nem recolhe imposto).
// Pura e sem rede: node --test gestor/test/relatorioRetencoes.test.ts. Recalcula SEST, SENAT e IRRF com a MESMA regra da emissão (retencoesFrete.ts),
// em ordem de data, somando o mês de cada CPF. INSS vem do que o TMS gravou em cada carga.
import { calcularRetencoesFrete, type RegrasRetencao } from './retencoesFrete.ts'

export type OperacaoRetencao = {
  operacao_id: string
  numero: string
  parceiro_id: string
  parceiro_nome: string
  cpf: string | null
  ciot: string | null
  /** quem emitiu o CIOT: 'repom', 'manual'... */
  emissora: string | null
  /** data da entrega: é o que define a competência; o TMS não guarda a data em que a emissora pagou */
  data: string | null
  frete_bruto: number
  inss_base: number
  inss_retido: number
  retencao_aplica: boolean
}
export type LinhaRelatorio = OperacaoRetencao & { sest: number | null; senat: number | null; irrf: number | null; liquido: number | null; pendencia: string | null }
export type TotalCpf = { parceiro_id: string; parceiro_nome: string; cpf: string | null; frete_bruto: number; inss_base: number; inss: number; sest: number; senat: number; irrf: number; liquido: number; sem_calculo: number }

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

export function montarRelatorio(competencia: string, ops: OperacaoRetencao[], regras: RegrasRetencao | null | undefined): { linhas: LinhaRelatorio[]; totais: TotalCpf[] } {
  const linhas: LinhaRelatorio[] = []
  const porCpf = new Map<string, OperacaoRetencao[]>()
  for (const o of ops) porCpf.set(o.parceiro_id, [...(porCpf.get(o.parceiro_id) ?? []), o])
  for (const lista of porCpf.values()) {
    const ordem = [...lista].sort((a, b) => (a.data ?? '').localeCompare(b.data ?? '') || a.operacao_id.localeCompare(b.operacao_id))
    ordem.forEach((o, i) => {
      const antes = ordem.slice(0, i).map((x) => ({ frete: x.frete_bruto, inssBase: x.inss_base, inssRetido: x.inss_retido }))
      const r = calcularRetencoesFrete({ competencia, freteDaCarga: o.frete_bruto, outrasCargasNoMes: antes, inssRetido: o.inss_retido, inssBase: o.inss_base, inssAplica: o.retencao_aplica }, regras)
      linhas.push(r.ok
        ? { ...o, sest: r.valores!.sest, senat: r.valores!.senat, irrf: r.valores!.irrf, liquido: r.valores!.liquido, pendencia: null }
        : { ...o, sest: null, senat: null, irrf: null, liquido: null, pendencia: r.faltas[0] ?? 'Sem cálculo.' })
    })
  }
  linhas.sort((a, b) => a.parceiro_nome.localeCompare(b.parceiro_nome) || (a.data ?? '').localeCompare(b.data ?? '') || a.operacao_id.localeCompare(b.operacao_id))
  const totais = new Map<string, TotalCpf>()
  for (const l of linhas) {
    const t = totais.get(l.parceiro_id) ?? { parceiro_id: l.parceiro_id, parceiro_nome: l.parceiro_nome, cpf: l.cpf, frete_bruto: 0, inss_base: 0, inss: 0, sest: 0, senat: 0, irrf: 0, liquido: 0, sem_calculo: 0 }
    t.frete_bruto = r2(t.frete_bruto + l.frete_bruto); t.inss_base = r2(t.inss_base + l.inss_base); t.inss = r2(t.inss + l.inss_retido)
    if (l.sest == null) t.sem_calculo += 1
    else { t.sest = r2(t.sest + l.sest); t.senat = r2(t.senat + l.senat!); t.irrf = r2(t.irrf + l.irrf!); t.liquido = r2(t.liquido + l.liquido!) }
    totais.set(l.parceiro_id, t)
  }
  return { linhas, totais: [...totais.values()] }
}

const num = (n: number | null) => (n == null ? '' : n.toFixed(2).replace('.', ','))
const cel = (s: string | null | undefined) => `"${String(s ?? '').replace(/"/g, '""')}"`
/** CSV com ponto e vírgula e vírgula decimal, que o Excel brasileiro abre direto. Os totais vêm no fim, um por CPF. */
export function relatorioCsv(competencia: string, r: ReturnType<typeof montarRelatorio>): string {
  const cab = ['Competência', 'Motorista', 'CPF', 'Operação', 'CIOT', 'Emissora', 'Data da entrega', 'Frete bruto', 'Base INSS', 'INSS', 'SEST', 'SENAT', 'IRRF', 'Líquido', 'Observação']
  const l = r.linhas.map((x) => [competencia, x.parceiro_nome, x.cpf, x.numero, x.ciot, x.emissora, x.data, num(x.frete_bruto), num(x.inss_base), num(x.inss_retido), num(x.sest), num(x.senat), num(x.irrf), num(x.liquido), x.pendencia].map((v) => cel(v as string)).join(';'))
  const t = r.totais.map((x) => ['TOTAL', x.parceiro_nome, x.cpf, '', '', '', '', num(x.frete_bruto), num(x.inss_base), num(x.inss), num(x.sest), num(x.senat), num(x.irrf), num(x.liquido), x.sem_calculo ? `${x.sem_calculo} carga(s) sem cálculo` : ''].map((v) => cel(v as string)).join(';'))
  return `\ufeff${cab.map(cel).join(';')}\n${[...l, ...t].join('\n')}\n`
}
