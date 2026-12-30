import { test } from 'node:test'
import assert from 'node:assert/strict'
import { calcularRetencoesFrete, irrfDaTabela, vigenciaDe, type RegrasRetencao } from '../src/lib/retencoesFrete.ts'

// Números de teste: tabela mensal 2026 (Lei 15.191/2025) e redução da Lei 15.270/2025, como estão na migration de exemplo.
const FAIXAS = [{ ate: 2428.8, aliquota: 0, deduzir: 0 }, { ate: 2826.65, aliquota: 0.075, deduzir: 182.16 }, { ate: 3751.05, aliquota: 0.15, deduzir: 394.16 }, { ate: 4664.68, aliquota: 0.225, deduzir: 675.49 }, { ate: null, aliquota: 0.275, deduzir: 908.73 }]
const regras = (o: { conf?: string | null; ds?: boolean | null; red?: boolean | null; teto?: number | null; dedInss?: boolean | null; trans?: string | null } = {}): RegrasRetencao => ({ vigencias: [{
  inicio: '2026-01-01', ate: '2026-12-31', transicao_ate: o.trans ?? null, transicao_margem_teto: o.trans ? 0.5 : null, transicao_margem_irrf: o.trans ? 0.8 : null, fonte: 'teste',
  inss: { aliquota: 0.11, base_frete: 0.2, teto_mensal: o.teto === undefined ? 8475.55 : o.teto, fonte_teto: 'Portaria MPS/MF 13/2026' }, confirmado_em: o.conf === undefined ? '2026-12-30' : o.conf,
  sest_senat: { sest: 0.015, senat: 0.01, base_frete: 0.2 },
  irrf: { base_frete: 0.1, deduz_inss: o.dedInss === undefined ? false : o.dedInss, faixas: FAIXAS, desconto_simplificado: { aplica: o.ds === undefined ? false : o.ds, valor: 607.2 }, reducao_lei_15270: { aplica: o.red === undefined ? false : o.red, ate_rendimento: 5000, reducao_maxima: 312.89, faixa_ate: 7350, a: 978.62, b: 0.133145 } },
} ] })
// outras: cargas já pagas no mês ao mesmo motorista; o INSS delas já respeita o teto (como a retenção do TMS faz)
const ent = (frete: number, outras: number[] = [], teto = 8475.55) => {
  let usado = 0
  const o = outras.map((f) => { const b = Math.min(f * 0.2, Math.max(teto - usado, 0)); usado += b; return { frete: f, inssBase: Math.round(b * 100) / 100, inssRetido: Math.round(b * 0.11 * 100) / 100 } })
  const base = Math.min(frete * 0.2, Math.max(teto - usado, 0))
  return { competencia: '2026-12', freteDaCarga: frete, outrasCargasNoMes: o, inssRetido: Math.round(base * 0.11 * 100) / 100, inssBase: base, inssAplica: true }
}

test('exemplo 1: carga de R$ 1.800 no mês: SEST e SENAT sobre 20%, IRRF zero (abaixo da faixa)', () => {
  const r = calcularRetencoesFrete(ent(1800), regras())
  assert.equal(r.ok, true)
  assert.deepEqual(r.valores, { inss: 39.6, sest: 5.4, senat: 3.6, irrf: 0, liquido: 1751.4 })
  assert.equal(r.conta.length, 5)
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
  assert.match(f(calcularRetencoesFrete({ ...ent(1800), inssRetido: null }, regras())), /INSS da carga/)
  assert.match(f(calcularRetencoesFrete({ ...ent(1800), competencia: '2025-12' }, regras())), /Não há regra/)
  assert.match(f(calcularRetencoesFrete(ent(1800), null)), /Não há regra/)
  assert.equal(vigenciaDe(regras(), '2026-06')!.inicio, '2026-01-01')
  assert.equal(vigenciaDe(regras(), '2027-01'), null)
})

test('INSS respeita o teto do mês: carga de R$ 20.000 depois de R$ 30.000 só entra no que falta até o teto', () => {
  const r = calcularRetencoesFrete(ent(20000, [30000]), regras())
  // 30.000 × 20% = 6.000 já usados; teto 8.475,55 → sobram 2.475,55 × 11% = 272,31
  assert.equal(r.valores!.inss, 272.31)
  assert.match(r.conta[0].formula, /limitado pelo teto/)
})

test('trava: teto vazio, vigência de outro ano, INSS da carga gravado sem teto, decisão sobre INSS no IRRF', () => {
  const f = (r: ReturnType<typeof calcularRetencoesFrete>) => { assert.equal(r.ok, false); return r.faltas.join(' | ') }
  assert.match(f(calcularRetencoesFrete(ent(1800), regras({ teto: null }))), /teto/)
  assert.match(f(calcularRetencoesFrete({ ...ent(1800), competencia: '2027-01' }, regras())), /Não há regra .* 2027-01/)
  assert.match(f(calcularRetencoesFrete(ent(1800), regras({ dedInss: null }))), /INSS retido reduz a base do IRRF/)
  // carga gravada pelo cálculo antigo, sem teto (INSS cheio de 10.000 × 11% = 1.100), com 30.000 pagos antes
  const antigo = { ...ent(20000, [30000]), inssBase: 4000, inssRetido: 440 }
  assert.match(f(calcularRetencoesFrete(antigo, regras())), /não bate/)
  // dispensado de INSS: zero vale
  assert.equal(calcularRetencoesFrete({ ...ent(1800), inssAplica: false, inssRetido: 0, inssBase: 0 }, regras()).valores!.inss, 0)
})

test('INSS retido reduz a base do IRRF só se decidido', () => {
  const sem = calcularRetencoesFrete(ent(30000), regras({ dedInss: false })).valores!.irrf
  const com = calcularRetencoesFrete(ent(30000), regras({ dedInss: true })).valores!.irrf
  assert.ok(com < sem)
})

test('caso do contador (19/11): frete R$ 5.000 com vale de R$ 400 fora da base → INSS 110, SEST 15, SENAT 10, IRRF 0, líquido 4.865', () => {
  // o vale-pedágio não entra: a entrada só recebe o frete bruto
  const r = calcularRetencoesFrete(ent(5000), regras({ dedInss: true, ds: null, red: null }))
  assert.equal(r.ok, true)
  assert.deepEqual(r.valores, { inss: 110, sest: 15, senat: 10, irrf: 0, liquido: 4865 })
})

test('decisões em aberto: emite quando todas as leituras dão o mesmo IRRF; trava quando mudam o resultado', () => {
  const em_aberto = regras({ dedInss: true, ds: null, red: null })
  assert.equal(calcularRetencoesFrete(ent(5000), em_aberto).ok, true)
  const r = calcularRetencoesFrete(ent(50000), em_aberto)
  assert.equal(r.ok, false); assert.match(r.faltas[0], /depende de decisões ainda em aberto/)
})

test('janela de transição de janeiro: só com IRRF zero e mês longe do teto; sem janela cadastrada trava', () => {
  const jan = { ...ent(5000), competencia: '2027-01' }
  assert.equal(calcularRetencoesFrete(jan, regras({ dedInss: true })).ok, false)
  const ok = calcularRetencoesFrete(jan, regras({ dedInss: true, trans: '2027-01-31' }))
  assert.equal(ok.ok, true); assert.match(ok.avisos.join(' '), /janela de transição/)
  const perto = calcularRetencoesFrete({ ...ent(15000, [20000]), competencia: '2027-01' }, regras({ dedInss: true, trans: '2027-01-31' }))
  assert.equal(perto.ok, false); assert.match(perto.faltas[0], /janela/)
  assert.equal(calcularRetencoesFrete({ ...ent(5000), competencia: '2027-02' }, regras({ dedInss: true, trans: '2027-01-31' })).ok, false)
  assert.match(calcularRetencoesFrete(ent(5000), regras({ dedInss: true })).avisos.join(' '), /fora dele/)
})

test('janeiro de 2027 (04/01), carga por carga: R$ 2.000 sem outras cargas emite marcada como valores de 2026; passou da margem trava', () => {
  const R = regras({ dedInss: true, trans: '2027-01-31' })
  const jan = (f: number, outras: number[] = []) => ({ ...ent(f, outras), competencia: '2027-01' })
  const ok = calcularRetencoesFrete(jan(2000), R)
  assert.equal(ok.ok, true); assert.equal(ok.valoresDeOutroAno, true)
  assert.deepEqual(ok.valores, { inss: 44, sest: 6, senat: 4, irrf: 0, liquido: 1946 })
  assert.match(ok.avisos.join(' '), /CALCULADO COM VALORES DE 2026/)
  assert.equal(calcularRetencoesFrete(jan(19000), R).ok, true)
  const trava = calcularRetencoesFrete(jan(20000), R)
  assert.equal(trava.ok, false); assert.match(trava.faltas[0], /margem de 80% da faixa isenta/)
  // acumulado do mês também conta
  assert.equal(calcularRetencoesFrete(jan(2000, [18000]), R).ok, false)
  // sem as margens escritas, a janela não vale
  const semMargem = regras({ dedInss: true, trans: '2027-01-31' }); semMargem.vigencias[0].transicao_margem_teto = null
  assert.match(calcularRetencoesFrete(jan(2000), semMargem).faltas.join(' '), /margens de segurança/)
  // em dezembro de 2026 a marca não aparece
  assert.equal(calcularRetencoesFrete(ent(2000), R).valoresDeOutroAno, false)
})
