// node --test --experimental-strip-types gestor/test/menuGrupos.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { montarMenu, itemAtivo, itemAtivoDoGrupo } from '../src/lib/menuGrupos.ts'

const rotulos = (papel: string | null) => montarMenu(papel).map((g) => g.label)
const rotas = (papel: string) => montarMenu(papel).flatMap((g) => g.itens.map((i) => i.to))

test('gestor vê os seis grupos na ordem combinada', () => {
  assert.deepEqual(rotulos('gestor_rbr'), ['Início', 'Comercial', 'Operações', 'Fiscal', 'Financeiro', 'Cadastros'])
})

test('saem do menu: Serviços solto, Mais, Pré-cotação, Fila do dia, Jornada, Alterações, Busca, Avisos e Metas', () => {
  const r = rotas('gestor_rbr')
  for (const fora of ['/pre-cotacao', '/fila-do-dia', '/jornada', '/alteracoes', '/busca', '/avisos', '/metas']) assert.ok(!r.includes(fora), fora)
  assert.ok(montarMenu('gestor_rbr').every((g) => g.label !== 'Serviços' && g.label !== 'Mais'))
})

test('Funil e margem (antigo Serviços) saiu do menu de todos', () => {
  assert.ok(!rotas('gestor_rbr').includes('/servicos'))
  assert.ok(!rotas('comercial').includes('/servicos'))
})

test('cada função vê só os grupos dela', () => {
  assert.deepEqual(rotulos('comercial'), ['Início', 'Comercial', 'Cadastros'])
  assert.deepEqual(rotulos('operacao'), ['Início', 'Operações', 'Cadastros'])
  assert.deepEqual(rotulos('fiscal'), ['Início', 'Operações', 'Fiscal'])
  assert.deepEqual(rotulos('financeiro'), ['Início', 'Operações', 'Financeiro'])
  assert.deepEqual(rotulos(null), ['Início'])
})

test('Prospecção, Robôs e Para ligar só aparecem quando o banco libera', () => {
  assert.ok(!rotas('gestor_rbr').includes('/radar'))
  const m = montarMenu('gestor_rbr', { radar: { visivel: true, emTeste: true }, central: { visivel: true, emTeste: false, fila: true } })
  const com = m.find((g) => g.id === 'comercial')!.itens
  assert.ok(com.some((i) => i.to === '/radar' && i.label === 'Prospecção (em teste)'))
  assert.ok(com.some((i) => i.to === '/central' && i.label === 'Robôs'))
  assert.ok(com.some((i) => i.to === '/fila-sdr' && i.label === 'Para ligar'))
})

test('os dois Quadros não acendem juntos', () => {
  assert.equal(itemAtivo('/quadros?q=comercial', '/quadros', '?q=comercial'), true)
  assert.equal(itemAtivo('/quadros?q=operacao', '/quadros', '?q=comercial'), false)
  assert.equal(itemAtivo('/', '/operacoes', ''), false)
  assert.equal(itemAtivo('/operacoes', '/operacoes/lote/x', ''), true)
})

test('no Fiscal, Parâmetros ganha de Emitir quando o filtro está na barra', () => {
  const fiscal = montarMenu('gestor_rbr').find((g) => g.id === 'fiscal')!
  assert.equal(itemAtivoDoGrupo(fiscal, '/fiscal', '?parametros=1')?.label, 'Parâmetros')
  assert.equal(itemAtivoDoGrupo(fiscal, '/fiscal', '')?.label, 'Emitir')
})
