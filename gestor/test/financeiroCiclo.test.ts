import { test } from 'node:test'
import assert from 'node:assert/strict'
import { avisoDesconto, diaUtilAnterior, mesesInss, type LinhaInss } from '../src/lib/inss.ts'
import { sinaisResultado } from '../src/lib/indicadores.ts'

const linha = (competencia: string, vencimento: string, inss_retido: number): LinhaInss => ({ competencia, vencimento, parceiro_id: 'p', parceiro_nome: 'Ana Teste', parceiro_cpf: null, operacoes: 1, frete_bruto: inss_retido / 0.022, base: inss_retido / 0.11, inss_retido })

test('INSS: dia 20 no domingo antecipa para a sexta, e feriado também antecipa', () => {
  assert.equal(diaUtilAnterior('2026-12-20', new Set()), '2026-12-18')
  assert.equal(diaUtilAnterior('2027-01-20', new Set(['2027-01-20'])), '2027-01-19')
  assert.equal(diaUtilAnterior('2027-01-20', new Set()), '2027-01-20')
})

test('INSS: situação do mês vem das contas; mês sem conta não é dado como pago nem vencido', () => {
  const ls = [linha('2026-10-01', '2026-11-20', 55), linha('2026-11-01', '2026-12-20', 100), linha('2026-11-01', '2026-12-20', 50), linha('2026-12-01', '2027-01-20', 20)]
  const contas = [{ id: 'a', competencia: '2026-11-01', saldo_aberto: 100 }, { id: 'b', competencia: '2026-11-01', saldo_aberto: 0 }, { id: 'c', competencia: '2026-12-01', saldo_aberto: 20 }]
  const m = mesesInss(ls, contas, new Set(), '2026-12-22')
  assert.deepEqual(m.map((x) => [x.competencia, x.situacao, x.total]), [['2026-12-01', 'a_pagar', 20], ['2026-11-01', 'vencido', 150], ['2026-10-01', 'sem_conta', 55]])
  assert.equal(mesesInss(ls, contas.map((c) => ({ ...c, saldo_aberto: 0 })), new Set(), '2026-12-22')[0].situacao, 'pago')
})

test('INSS: aviso ao motorista mostra combinado, desconto e líquido', () => {
  const t = avisoDesconto('Ana Teste', { frete_bruto: 5000, inss_retido: 110, valor_liquido: 4890 }).replace(/\u00a0/g, ' ')
  for (const v of ['Olá, Ana.', 'R$ 5.000,00', 'R$ 110,00', 'R$ 4.890,00']) assert.ok(t.includes(v), v)
})

const mes = (m: string, receita: number, variaveis: number, fixos: number) => ({ mes: `2026-${m}-01`, receita, variaveis, fixos })
test('Resultado: diz quanto falta vender e em quantas cargas', () => {
  const s = sinaisResultado([mes('11', 40000, 28000, 9000), mes('12', 20000, 14000, 9000)], [], [{ cliente: 'A', receita: 5000, margem: 0.3 }], '2026-12-01', 0.26)
  const v = s.find((x) => x.id === 'vendas')!
  assert.equal(v.tom, 'ruim') // empata com 9000 / 0,30 = 30.000
  assert.match(v.titulo.replace(/\u00a0/g, ' '), /R\$ 10\.000,00/)
  assert.match(v.detalhe, /2 cargas/)
  assert.equal(s.find((x) => x.id === 'margem')!.tom, 'bom')
})

test('Resultado: vendeu o bastante mas está no prejuízo não vira "já se pagou"', () => {
  const [v] = sinaisResultado([mes('11', 40000, 28000, 9000), mes('12', 50000, 45000, 9000)], [], [], '2026-12-01', null)
  assert.equal(v.tom, 'ruim')
  assert.match(v.titulo.replace(/\u00a0/g, ' '), /R\$ 4\.000,00 no prejuízo/)
})

test('Resultado: aponta custo que subiu, margem baixa e dependência de cliente', () => {
  const meses = [mes('09', 40000, 20000, 1000), mes('10', 40000, 20000, 1000), mes('11', 40000, 24000, 1500), mes('12', 90000, 45000, 1000)]
  const d = (m: string, categoria: string, natureza: string, valor: number) => ({ mes: `2026-${m}-01`, categoria, natureza, valor })
  const desp = [d('09', 'Frete', 'variavel', 20000), d('10', 'Frete', 'variavel', 20000), d('11', 'Frete', 'variavel', 24000), d('09', 'Aluguel', 'fixa', 1000), d('10', 'Aluguel', 'fixa', 1000), d('11', 'Aluguel', 'fixa', 1050)]
  const v = (cliente: string, receita: number, margem: number) => ({ cliente, receita, margem })
  const s = sinaisResultado(meses, desp, [v('A', 10000, 0.1), v('A', 10000, 0.3), v('B', 5000, 0.3)], '2026-12-01', 0.26)
  assert.deepEqual(s.map((x) => x.id), ['custo:Frete', 'margem', 'cliente', 'vendas']) // aluguel subiu só 5%: fica de fora
  assert.match(s[1].detalhe.replace(/\u00a0/g, ' '), /R\$ 1\.600,00/)
})

test('Resultado: sem movimento não inventa aviso; frete no prejuízo manda rever preço, não vender mais', () => {
  assert.deepEqual(sinaisResultado([], [], [], '2026-12-01', 0.26), [])
  assert.deepEqual(sinaisResultado([mes('11', 1000, 1200, 300), mes('12', 0, 0, 300)], [], [], '2026-12-01', 0.26).map((x) => [x.id, x.acao?.para]), [['sobra', 'operacoes']])
})
