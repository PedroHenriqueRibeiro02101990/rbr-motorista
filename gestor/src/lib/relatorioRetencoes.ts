// Relatório mensal de retenções do frete por CPF, para a contabilidade (que faz o recolhimento e as declarações; o TMS não paga nem recolhe imposto).
// Pura e sem rede: node --test gestor/test/relatorioRetencoes.test.ts. Recalcula SEST, SENAT e IRRF com a MESMA regra da emissão (retencoesFrete.ts),
// em ordem de data, somando o mês de cada CPF. INSS vem do que o TMS gravou em cada carga.
import { calcularRetencoesFrete, type RegrasRetencao } from './retencoesFrete.ts'

export type PagamentoRetencao = { data: string; valor: number }
export type OperacaoRetencao = {
  operacao_id: string
  numero: string
  parceiro_id: string
  parceiro_nome: string
  cpf: string | null
  ciot: string | null
  /** quem emitiu o CIOT: 'repom', 'manual'... */
  emissora: string | null
  /** data da entrega: só serve quando não há pagamento autorizado no TMS (o aviso sai na planilha) */
  data: string | null
  /** adiantamento e saldo autorizados no TMS, com a data de pagamento. O imposto é do mês do pagamento, então o frete é dividido por mês. */
  pagamentos?: PagamentoRetencao[]
  frete_bruto: number
  inss_base: number
  inss_retido: number
  retencao_aplica: boolean
}
export type LinhaRelatorio = Omit<OperacaoRetencao, 'pagamentos' | 'data'> & { data: string | null; origem_data: 'pagamento' | 'entrega'; sest: number | null; senat: number | null; irrf: number | null; liquido: number | null; valores_de_outro_ano: boolean; pendencia: string | null }
export type TotalCpf = { parceiro_id: string; parceiro_nome: string; cpf: string | null; frete_bruto: number; inss_base: number; inss: number; sest: number; senat: number; irrf: number; liquido: number; sem_calculo: number }

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

type Parte = { op: OperacaoRetencao; frete: number; inssBase: number; inssRetido: number; data: string | null; origem: 'pagamento' | 'entrega' }
/** Cada pagamento autorizado vira uma parte da carga, na data em que foi pago; sem pagamento no TMS, a carga inteira fica na data da entrega. */
function partesDe(o: OperacaoRetencao): Parte[] {
  const pags = (o.pagamentos ?? []).filter((x) => x.data && x.valor > 0)
  if (!pags.length || !(o.frete_bruto > 0)) return [{ op: o, frete: o.frete_bruto, inssBase: o.inss_base, inssRetido: o.inss_retido, data: o.data, origem: 'entrega' }]
  return pags.map((x) => { const f = Math.min(x.valor / o.frete_bruto, 1); return { op: o, frete: r2(o.frete_bruto * f), inssBase: r2(o.inss_base * f), inssRetido: r2(o.inss_retido * f), data: x.data.slice(0, 10), origem: 'pagamento' as const } })
}

/** `competencia` AAAA-MM: só entram as partes pagas nesse mês (ou entregues nele, quando não há pagamento). Passe as cargas do mês anterior e do seguinte também. */
export function montarRelatorio(competencia: string, ops: OperacaoRetencao[], regras: RegrasRetencao | null | undefined): { linhas: LinhaRelatorio[]; totais: TotalCpf[] } {
  const linhas: LinhaRelatorio[] = []
  const porCpf = new Map<string, Parte[]>()
  for (const o of ops) for (const p of partesDe(o)) if ((p.data ?? '').slice(0, 7) === competencia) porCpf.set(o.parceiro_id, [...(porCpf.get(o.parceiro_id) ?? []), p])
  for (const lista of porCpf.values()) {
    const ordem = [...lista].sort((a, b) => (a.data ?? '').localeCompare(b.data ?? '') || a.op.operacao_id.localeCompare(b.op.operacao_id))
    ordem.forEach((p, i) => {
      const antes = ordem.slice(0, i).map((x) => ({ frete: x.frete, inssBase: x.inssBase, inssRetido: x.inssRetido }))
      const r = calcularRetencoesFrete({ competencia, freteDaCarga: p.frete, outrasCargasNoMes: antes, inssRetido: p.inssRetido, inssBase: p.inssBase, inssAplica: p.op.retencao_aplica, naoConferirInssGravado: true }, regras)
      const { pagamentos: _x, ...resto } = p.op
      void _x
      const base = { ...resto, frete_bruto: p.frete, inss_base: p.inssBase, inss_retido: p.inssRetido, data: p.data, origem_data: p.origem }
      linhas.push(r.ok
        ? { ...base, inss_retido: r.valores!.inss, sest: r.valores!.sest, senat: r.valores!.senat, irrf: r.valores!.irrf, liquido: r.valores!.liquido, valores_de_outro_ano: !!r.valoresDeOutroAno, pendencia: p.origem === 'entrega' ? 'Só há a data da entrega: sem pagamento autorizado no TMS.' : null }
        : { ...base, sest: null, senat: null, irrf: null, liquido: null, valores_de_outro_ano: false, pendencia: r.faltas[0] ?? 'Sem cálculo.' })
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
  const cab = ['Competência', 'Motorista', 'CPF', 'Operação', 'CIOT', 'Emissora', 'Data', 'Origem da data', 'Valores usados', 'Frete bruto', 'Base INSS', 'INSS', 'SEST', 'SENAT', 'IRRF', 'Líquido', 'Observação']
  const l = r.linhas.map((x) => [competencia, x.parceiro_nome, x.cpf, x.numero, x.ciot, x.emissora, x.data, x.origem_data === 'pagamento' ? 'pagamento autorizado no TMS' : 'só a entrega', x.valores_de_outro_ano ? 'CALCULADO COM VALORES DE 2026: conferir quando a tabela nova sair' : 'regra do ano', num(x.frete_bruto), num(x.inss_base), num(x.inss_retido), num(x.sest), num(x.senat), num(x.irrf), num(x.liquido), x.pendencia].map((v) => cel(v as string)).join(';'))
  const t = r.totais.map((x) => ['TOTAL', x.parceiro_nome, x.cpf, '', '', '', '', '', '', '', num(x.frete_bruto), num(x.inss_base), num(x.inss), num(x.sest), num(x.senat), num(x.irrf), num(x.liquido), x.sem_calculo ? `${x.sem_calculo} carga(s) sem cálculo` : ''].map((v) => cel(v as string)).join(';'))
  return `\ufeff${cab.map(cel).join(';')}\n${[...l, ...t].join('\n')}\n`
}
