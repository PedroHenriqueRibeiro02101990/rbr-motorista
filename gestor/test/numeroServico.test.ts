// node --test --experimental-strip-types gestor/test/numeroServico.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { numeroNaTela, numeroServico, numeroOperacao, posicoesDoLote, numeroDoTermo } from '../src/lib/numeroServico.ts'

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

test('busca por número: S-0412, s0412, 0412, 412 e lote S-0412-2; texto comum não vira número', () => {
  for (const t of ['S-0412', 's0412', '0412', '412', ' S-0412 ', 'S-0412-2']) assert.equal(numeroDoTermo(t), 412, t)
  for (const t of ['São Paulo', 'S-', '0', 'abc12', '12 34']) assert.equal(numeroDoTermo(t), null, t)
})

test('na tela: três pontos enquanto lê, número quando chega, código curto só no fim sem cotação', () => {
  const g = new Map([['a', 'S-0412']])
  assert.equal(numeroNaTela('a', g, false), 'S-0412')
  assert.equal(numeroNaTela('0ca2ffff-1', g, false), '…')
  assert.equal(numeroNaTela('0ca2ffff-1', g, true), 'OP-0ca2')
})
