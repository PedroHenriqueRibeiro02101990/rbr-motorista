import { test } from 'node:test'
import assert from 'node:assert/strict'
import { calcularRetencoesFrete, irrfDaTabela, vigenciaDe, type RegrasRetencao } from '../src/lib/retencoesFrete.ts'

// Números de teste: tabela mensal 2026 (Lei 15.191/2025) e redução da Lei 15.270/2025, como estão na migration de exemplo.
const FAIXAS = [{ ate: 2428.8, aliquota: 0, deduzir: 0 }, { ate: 2826.65, aliquota: 0.075, deduzir: 182.16 }, { ate: 3751.05, aliquota: 0.15, deduzir: 394.16 }, { ate: 4664.68, aliquota: 0.225, deduzir: 675.49 }, { ate: null, aliquota: 0.275, deduzir: 908.73 }]
const regras = (o: { conf?: string | null; ds?: boolean | null; red?: boolean | null } = {}): RegrasRetencao => ({ vigencias: [{
  inicio: '2026-01-01', fonte: 'teste', confirmado_em: o.conf === undefined ? '2026-12-30' : o.conf,
  sest_senat: { sest: 0.015, senat: 0.01, base_frete: 0.2 },
  irrf: { base_frete: 0.1, faixas: FAIXAS, desconto_simplificado: { aplica: o.ds === undefined ? false : o.ds, valor: 607.2 }, reducao_lei_15270: { aplica: o.red === undefined ? false : o.red, ate_rendimento: 5000, reducao_maxima: 312.89, faixa_ate: 7350, a: 978.62, b: 0.133145 } },
} ] })
const ent = (frete: number, outras: number[] = []) => ({ competencia: '2026-12', freteDaCarga: frete, fretesOutrasCargasNoMes: outras, inssRetido: Math.round(frete * 0.2 * 0.11 * 100) / 100, inssBase: frete * 0.2 })

test('exemplo 1: carga de R$ 1.800 no mês: SEST e SENAT sobre 20%, IRRF zero (abaixo da faixa)', () => {
  const r = calcularRetencoesFrete(ent(1800), regras())
  assert.equal(r.ok, true)
  assert.deepEqual(r.valores, { inss: 39.6, sest: 5.4, senat: 3.6, irrf: 0 })
  assert.equal(r.conta.length, 4)
})

test('exemplo 2: carga de R$ 28.000 sozinha: IRRF pela tabela sobre 10% do frete', () => {
  const r = calcularRetencoesFrete(ent(28000), regras())
  assert.equal(irrfDaTabela(2800, FAIXAS), 27.84)
  assert.equal(r.valores!.irrf, 27.84)
  assert.equal(r.valores!.sest, 84)
})

test('exemplo 3: acumulado do mês — a 2ª carga paga só a diferença do IRRF', () => {
  const primeira = calcularRetencoesFrete(ent(30000), regras()).valores!.irrf
  const segunda = calcularRetencoesFrete(ent(20000, [30000]), regras()).valores!.irrf
  const junto = calcularRetencoesFrete(ent(50000), regras()).valores!.irrf
  assert.ok(primeira > 0 && segunda > 0)
  assert.equal(Math.round((primeira + segunda) * 100), Math.round(junto * 100))
})

test('redução da Lei 15.270 e desconto simplificado só entram se alguém decidiu', () => {
  const sem = calcularRetencoesFrete(ent(28000), regras({ red: true })).valores!.irrf
  assert.ok(sem < 27.84 && sem >= 0)
  assert.equal(calcularRetencoesFrete(ent(28000), regras({ red: true, ds: true })).ok, true)
})

test('trava: sem confirmação do contador, sem decisão, sem INSS, sem regra da época — nunca zero presumido', () => {
  const f = (r: ReturnType<typeof calcularRetencoesFrete>) => { assert.equal(r.ok, false); assert.equal(r.valores, undefined); return r.faltas.join(' | ') }
  assert.match(f(calcularRetencoesFrete(ent(1800), regras({ conf: null }))), /confirmadas pelo contador/)
  assert.match(f(calcularRetencoesFrete(ent(1800), regras({ ds: null }))), /desconto simplificado/)
  assert.match(f(calcularRetencoesFrete(ent(1800), regras({ red: null }))), /Lei 15.270/)
  assert.match(f(calcularRetencoesFrete({ ...ent(1800), inssRetido: null }, regras())), /INSS da carga/)
  assert.match(f(calcularRetencoesFrete({ ...ent(1800), competencia: '2025-12' }, regras())), /Não há regra/)
  assert.match(f(calcularRetencoesFrete(ent(1800), null)), /Não há regra/)
  assert.equal(vigenciaDe(regras(), '2027-01')!.inicio, '2026-01-01')
})
