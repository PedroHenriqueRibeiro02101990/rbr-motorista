import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mesAnterior, mesDaChave, mesDevendo, primeiroDiaUtil } from '../src/lib/xmlContador.ts'

const feriados = new Set(['2027-01-01'])
test('primeiro dia útil pula feriado e fim de semana', () => {
  assert.equal(primeiroDiaUtil('2027-01', feriados), '2027-01-04')
  assert.equal(primeiroDiaUtil('2026-12', feriados), '2026-12-01')
})
test('avisa do primeiro dia útil até marcar como enviado', () => {
  assert.equal(mesAnterior('2027-01-04'), '2026-12')
  assert.equal(mesDevendo('2027-01-03', feriados, '2026-11'), null)
  assert.equal(mesDevendo('2027-01-04', feriados, '2026-11'), '2026-12')
  assert.equal(mesDevendo('2027-01-20', feriados, null), '2026-12')
  assert.equal(mesDevendo('2027-01-20', feriados, '2026-12'), null)
})
test('mês sai da chave de acesso', () => {
  assert.equal(mesDaChave('3526121111111100010157001000000031' + '1000000000'), '2026-12')
  assert.equal(mesDaChave(null), null)
})
