import { formatMoney as brl } from '../../../shared/format.ts'

// "Onde melhorar" do Resultado: transforma o DRE e as viagens em avisos com o tamanho do problema em reais.

export type Destino = 'prospeccao' | 'operacoes' | 'clientes' | 'pagar'
export interface Sinal {
  id: string
  area: 'Vendas' | 'Custos' | 'Preço' | 'Clientes'
  tom: 'ruim' | 'atencao' | 'bom'
  titulo: string
  detalhe: string
  acao?: { rotulo: string; para: Destino }
}
export interface MesResultado { mes: string; receita: number; variaveis: number; fixos: number }
export interface DespesaMes { mes: string; categoria: string; natureza: string; valor: number }
export interface Viagem { cliente: string; receita: number; margem: number | null }

const pct = (v: number) => `${(v * 100).toFixed(1).replace('.', ',')}%`
const cargas = (n: number) => `${n} ${n === 1 ? 'carga' : 'cargas'}`
const media = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)

/** mesAtual e margemMin vêm de fora; margemMin é a margem mínima da cotação (0.26 = 26%). */
export function sinaisResultado(meses: MesResultado[], despesas: DespesaMes[], viagens: Viagem[], mesAtual: string, margemMin: number | null): Sinal[] {
  const s: Sinal[] = []
  const comMovimento = meses.filter((m) => m.receita || m.variaveis || m.fixos)
  const fechados = comMovimento.filter((m) => m.mes < mesAtual)
  const base = fechados.length ? fechados : comMovimento
  const receita = base.reduce((a, m) => a + m.receita, 0)
  const sobra = receita > 0 ? (receita - base.reduce((a, m) => a + m.variaveis, 0)) / receita : null
  const fixo = media(base.map((m) => m.fixos))
  const atual = meses.find((m) => m.mes === mesAtual)
  const comReceita = viagens.filter((v) => v.receita > 0)
  const ticket = media(comReceita.map((v) => v.receita))

  // Vendas: quanto falta faturar no mês para pagar o custo fixo
  if (sobra != null && sobra <= 0) {
    s.push({ id: 'sobra', area: 'Preço', tom: 'ruim', titulo: 'O frete não está pagando os próprios custos', detalhe: 'Motorista, pedágio, seguro e imposto somam mais que o faturado. Vender mais assim aumenta o prejuízo: o preço vem primeiro.', acao: { rotulo: 'Ver as viagens', para: 'operacoes' } })
  } else if (sobra != null && fixo > 0 && atual) {
    const meta = fixo / sobra
    const falta = meta - atual.receita
    const resultado = atual.receita - atual.variaveis - atual.fixos
    s.push(
      falta <= 0 && resultado < 0
        ? { id: 'vendas', area: 'Custos', tom: 'ruim', titulo: `O mês vendeu bem, mas está ${brl(-resultado)} no prejuízo`, detalhe: `Motorista, pedágio, seguro e imposto levaram ${pct(atual.variaveis / atual.receita)} do frete. O normal é ${pct(1 - sobra)}.`, acao: { rotulo: 'Ver as viagens', para: 'operacoes' } }
        : falta > 0
        ? { id: 'vendas', area: 'Vendas', tom: 'ruim', titulo: `Faltam ${brl(falta)} de frete para o mês se pagar`, detalhe: `O mês empata com ${brl(meta)} e tem ${brl(atual.receita)}.${ticket > 0 ? ` São cerca de ${cargas(Math.ceil(falta / ticket))} no valor médio de ${brl(ticket)}.` : ''}`, acao: { rotulo: 'Buscar clientes', para: 'prospeccao' } }
        : { id: 'vendas', area: 'Vendas', tom: 'bom', titulo: 'O mês já se pagou', detalhe: `Empatava com ${brl(meta)} de frete e já tem ${brl(atual.receita)}. Daqui para a frente, sobra ${pct(sobra)} de cada frete.` },
    )
  }

  // Vendas: tendência do último mês fechado
  const ultimo = fechados.at(-1)
  const antes = fechados.slice(-4, -1)
  if (ultimo && antes.length) {
    const m = media(antes.map((x) => x.receita))
    const v = m > 0 ? ultimo.receita / m - 1 : 0
    if (v <= -0.1) s.push({ id: 'queda', area: 'Vendas', tom: 'atencao', titulo: `O faturamento caiu ${pct(-v)} no último mês fechado`, detalhe: `Foi de ${brl(ultimo.receita)}, contra a média de ${brl(m)} dos meses anteriores.`, acao: { rotulo: 'Buscar clientes', para: 'prospeccao' } })

    // Custos: o que subiu. Variável compara pelo peso no faturamento; fixo, pelo valor.
    const subiu = [...new Set(despesas.map((d) => d.categoria))].flatMap((c) => {
      const no = (mes: string) => despesas.filter((d) => d.categoria === c && d.mes === mes).reduce((a, d) => a + d.valor, 0)
      const agora = no(ultimo.mes)
      const variavel = despesas.find((d) => d.categoria === c)?.natureza === 'variavel'
      const receitaAntes = antes.reduce((a, x) => a + x.receita, 0)
      const esperado = variavel ? (receitaAntes > 0 ? (antes.reduce((a, x) => a + no(x.mes), 0) / receitaAntes) * ultimo.receita : 0) : media(antes.map((x) => no(x.mes)))
      const a_mais = agora - esperado
      return esperado > 0 && a_mais > 200 && agora / esperado > 1.1 ? [{ c, agora, esperado, a_mais, variavel }] : []
    }).sort((a, b) => b.a_mais - a.a_mais).slice(0, 2)
    for (const x of subiu) s.push({ id: `custo:${x.c}`, area: 'Custos', tom: 'atencao', titulo: `${x.c}: ${brl(x.a_mais)} acima do normal`, detalhe: `No último mês fechado foram ${brl(x.agora)}. ${x.variavel ? 'Pelo faturamento do mês' : 'Pela média dos meses anteriores'}, o normal seria ${brl(x.esperado)}.`, acao: { rotulo: 'Ver as contas', para: 'pagar' } })
  }

  // Preço: viagens abaixo da margem mínima
  if (margemMin != null) {
    const baixas = comReceita.filter((v) => v.margem != null && v.margem < margemMin)
    if (baixas.length) {
      const perdeu = baixas.reduce((a, v) => a + v.receita * (margemMin - v.margem!), 0)
      s.push({ id: 'margem', area: 'Preço', tom: baixas.length * 2 >= comReceita.length ? 'ruim' : 'atencao', titulo: `${cargas(baixas.length)} de ${comReceita.length} abaixo da margem mínima de ${pct(margemMin)}`, detalhe: `Com a margem mínima, teriam sobrado mais ${brl(perdeu)} no período. Reveja o preço ou o frete combinado com o motorista.`, acao: { rotulo: 'Ver as viagens', para: 'operacoes' } })
    } else if (comReceita.length) s.push({ id: 'margem', area: 'Preço', tom: 'bom', titulo: 'Todas as viagens na margem', detalhe: `Nenhuma ficou abaixo da mínima de ${pct(margemMin)}.` })
  }

  // Clientes: dependência de um só
  const total = comReceita.reduce((a, v) => a + v.receita, 0)
  if (comReceita.length >= 3 && total > 0) {
    const porCliente = new Map<string, number>()
    for (const v of comReceita) porCliente.set(v.cliente, (porCliente.get(v.cliente) ?? 0) + v.receita)
    const [nome, valor] = [...porCliente].sort((a, b) => b[1] - a[1])[0]
    if (valor / total > 0.4) s.push({ id: 'cliente', area: 'Clientes', tom: 'atencao', titulo: `${nome} é ${pct(valor / total)} do faturamento`, detalhe: 'Se esse cliente parar, o mês não se paga. Vale abrir clientes novos.', acao: { rotulo: 'Ver por cliente', para: 'clientes' } })
  }

  const ordem = { ruim: 0, atencao: 1, bom: 2 }
  return s.sort((a, b) => ordem[a.tom] - ordem[b.tom])
}
