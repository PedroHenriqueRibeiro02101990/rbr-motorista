// node --test gestor/test/menuPorPapel.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { podeVerNoMenu } from '../src/lib/menuPorPapel.ts'

test('gestor vê tudo', () => {
  for (const r of ['/', '/cotacao', '/financeiro', '/saude-fiscal', '/qualquer']) assert.equal(podeVerNoMenu('gestor_rbr', r), true)
})

test('cada função vê só o seu', () => {
  assert.equal(podeVerNoMenu('comercial', '/cotacao'), true)
  assert.equal(podeVerNoMenu('comercial', '/financeiro'), false)
  assert.equal(podeVerNoMenu('operacao', '/operacoes'), true)
  assert.equal(podeVerNoMenu('operacao', '/fiscal'), false)
  assert.equal(podeVerNoMenu('fiscal', '/fiscal'), true)
  assert.equal(podeVerNoMenu('fiscal', '/cotacao'), false)
  assert.equal(podeVerNoMenu('financeiro', '/financeiro'), true)
  assert.equal(podeVerNoMenu('financeiro', '/mapa'), false)
})

test('todo mundo tem Início, Busca e Avisos; papel desconhecido só isso', () => {
  for (const p of ['comercial', 'operacao', 'fiscal', 'financeiro', 'outro', null, undefined]) {
    for (const r of ['/', '/busca', '/avisos']) assert.equal(podeVerNoMenu(p, r), true)
  }
  assert.equal(podeVerNoMenu('outro', '/operacoes'), false)
})

test('comercial vê o relatório; operação não vê mais Fila do dia nem Alterações no menu', () => {
  assert.equal(podeVerNoMenu('comercial', '/relatorio-comercial'), true)
  assert.equal(podeVerNoMenu('operacao', '/fila-do-dia'), false)
  assert.equal(podeVerNoMenu('operacao', '/alteracoes'), false)
  assert.equal(podeVerNoMenu('comercial', '/pre-cotacao'), false)
})
