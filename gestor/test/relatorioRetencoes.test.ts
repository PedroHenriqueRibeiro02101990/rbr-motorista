import { test } from 'node:test'
import assert from 'node:assert/strict'
import { montarRelatorio, relatorioCsv, type OperacaoRetencao } from '../src/lib/relatorioRetencoes.ts'
import type { RegrasRetencao } from '../src/lib/retencoesFrete.ts'

const FX = [{ ate: 2428.8, aliquota: 0, deduzir: 0 }, { ate: 2826.65, aliquota: 0.075, deduzir: 182.16 }, { ate: null, aliquota: 0.15, deduzir: 394.16 }]
const regras: RegrasRetencao = { vigencias: [{ inicio: '2026-01-01', ate: '2026-12-31', fonte: 't', confirmado_em: '2026-11-19', inss: { aliquota: 0.11, base_frete: 0.2, teto_mensal: 8475.55, fonte_teto: 't' }, sest_senat: { sest: 0.015, senat: 0.01, base_frete: 0.2 }, irrf: { base_frete: 0.1, deduz_inss: true, faixas: FX, desconto_simplificado: { aplica: null, valor: 607.2 }, reducao_lei_15270: { aplica: null, ate_rendimento: 5000, reducao_maxima: 312.89, faixa_ate: 7350, a: 978.62, b: 0.133145 } } }] }
const op = (id: string, frete: number, data: string, extra: Partial<OperacaoRetencao> = {}): OperacaoRetencao => ({ operacao_id: id, numero: `S-${id}`, parceiro_id: 'p1', parceiro_nome: 'João da Silva', cpf: '12345678909', ciot: `CIOT${id}`, emissora: 'repom', data, frete_bruto: frete, inss_base: frete * 0.2, inss_retido: Math.round(frete * 0.2 * 0.11 * 100) / 100, retencao_aplica: true, ...extra })

test('relatório por CPF: caso do contador e totais', () => {
  const r = montarRelatorio('2026-12', [op('1', 5000, '2026-12-03'), op('2', 1800, '2026-12-10')], regras)
  assert.equal(r.linhas.length, 2)
  assert.deepEqual([r.linhas[0].inss_retido, r.linhas[0].sest, r.linhas[0].senat, r.linhas[0].irrf, r.linhas[0].liquido], [110, 15, 10, 0, 4865])
  assert.deepEqual([r.totais[0].frete_bruto, r.totais[0].inss, r.totais[0].sest, r.totais[0].senat, r.totais[0].liquido], [6800, 149.6, 20.4, 13.6, 6616.4])
})

test('carga que o TMS não consegue calcular aparece com a observação e entra na contagem do total', () => {
  const r = montarRelatorio('2026-12', [op('1', 5000, '2026-12-03')], { vigencias: [] })
  assert.equal(r.linhas[0].sest, null)
  assert.match(r.linhas[0].pendencia!, /Não há regra/)
  assert.equal(r.totais[0].sem_calculo, 1)
})

test('CSV: ponto e vírgula, vírgula decimal, uma linha por carga e uma de total por CPF, aspas protegidas', () => {
  const csv = relatorioCsv('2026-12', montarRelatorio('2026-12', [op('1', 5000, '2026-12-03', { parceiro_nome: 'José "Zé" Souza' })], regras))
  const linhas = csv.split('\n').filter(Boolean)
  assert.equal(linhas.length, 3)
  assert.match(linhas[0], /^\ufeff"Competência";"Motorista"/)
  assert.match(linhas[1], /"José ""Zé"" Souza"/)
  assert.match(linhas[1], /"5000,00";"1000,00";"110,00";"15,00";"10,00";"0,00";"4865,00"/)
  assert.match(linhas[2], /^"TOTAL"/)
})

test('imposto do mês do pagamento: adiantamento em dezembro e saldo em janeiro dividem o frete; só entrega gera aviso', () => {
  const o = op('1', 5000, '2026-12-28', { pagamentos: [{ data: '2026-12-29', valor: 2000 }, { data: '2027-01-04', valor: 3000 }] })
  const dez = montarRelatorio('2026-12', [o], regras)
  assert.equal(dez.linhas.length, 1)
  assert.equal(dez.linhas[0].frete_bruto, 2000); assert.equal(dez.linhas[0].origem_data, 'pagamento'); assert.equal(dez.linhas[0].inss_retido, 44)
  const jan = montarRelatorio('2027-01', [o], regras)
  assert.equal(jan.linhas[0].frete_bruto, 3000)
  const soEntrega = montarRelatorio('2026-12', [op('2', 1800, '2026-12-10')], regras)
  assert.match(soEntrega.linhas[0].pendencia!, /Só há a data da entrega/)
})

test('janeiro de 2027 na janela de transição vai marcado como valores de 2026 na planilha', () => {
  const r2027: RegrasRetencao = { vigencias: [{ ...regras.vigencias[0], transicao_ate: '2027-01-31', transicao_margem_teto: 0.5, transicao_margem_irrf: 0.8 }] }
  const rel = montarRelatorio('2027-01', [op('1', 2000, '2027-01-04')], r2027)
  assert.equal(rel.linhas[0].valores_de_outro_ano, true)
  assert.match(relatorioCsv('2027-01', rel), /CALCULADO COM VALORES DE 2026/)
})
