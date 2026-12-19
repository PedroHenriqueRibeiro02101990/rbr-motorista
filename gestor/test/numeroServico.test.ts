// node --test --experimental-strip-types gestor/test/numeroServico.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { numeroServico, numeroOperacao, posicoesDoLote } from '../src/lib/numeroServico.ts'

test('formata com quatro dígitos e cresce depois de 9999', () => {
  assert.equal(numeroServico(412), 'S-0412')
  assert.equal(numeroServico(1), 'S-0001')
  assert.equal(numeroServico(12345), 'S-12345')
})

test('sem número válido mostra traço', () => {
  for (const v of [null, undefined, 0, -3, 1.5]) assert.equal(numeroServico(v as number), '—')
})

test('viagem única fica sem sufixo; lote ganha -1, -2', () => {
  assert.equal(numeroOperacao(412, 1, 1), 'S-0412')
  assert.equal(numeroOperacao(412, 2, 3), 'S-0412-2')
  assert.equal(numeroOperacao(null, 2, 3), '—')
})

test('posição do lote: sequencia primeiro, depois ordem de criação', () => {
  const m = posicoesDoLote([
    { id: 'c', sequencia: null, created_at: '2026-12-01T10:00:00Z' },
    { id: 'b', sequencia: 2, created_at: '2026-12-01T09:00:00Z' },
    { id: 'a', sequencia: 1, created_at: '2026-12-01T11:00:00Z' },
  ])
  assert.deepEqual([m.get('a'), m.get('b'), m.get('c')], [1, 2, 3])
})
