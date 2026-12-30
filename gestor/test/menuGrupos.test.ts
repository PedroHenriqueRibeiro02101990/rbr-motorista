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

test('Prospecção só aparece quando o banco libera, vem depois do Quadro e Radar/Robôs/Para ligar saíram do menu', () => {
  assert.ok(!rotas('gestor_rbr').includes('/prospeccao'))
  const m = montarMenu('gestor_rbr', { trabalho: { visivel: true, emTeste: true } })
  const com = m.find((g) => g.id === 'comercial')!.itens
  assert.deepEqual(com.map((i) => i.label), ['Quadro', 'Prospecção', 'Conversas', 'Cotações', 'Relatório'])
  assert.equal(com[1].to, '/prospeccao')
  const c = montarMenu('comercial', { trabalho: { visivel: true, emTeste: false } }).find((g) => g.id === 'comercial')!.itens
  assert.equal(c[1].label, 'Prospecção')
  for (const fora of ['/radar', '/central', '/fila-sdr']) assert.ok(!com.some((i) => i.to === fora), fora)
})

test('Operações é uma tela só: sem "Quadro" separado e sem "Risco" no menu', () => {
  for (const papel of ['gestor_rbr', 'operacao']) assert.deepEqual(montarMenu(papel).find((g) => g.id === 'operacoes')!.itens.map((i) => i.label), ['Operações', 'Mapa'])
})

test('item com filtro só acende quando o filtro bate', () => {
  assert.equal(itemAtivo('/quadros?q=comercial', '/quadros', '?q=comercial'), true)
  assert.equal(itemAtivo('/quadros?q=operacao', '/quadros', '?q=comercial'), false)
  assert.equal(itemAtivo('/', '/operacoes', ''), false)
  assert.equal(itemAtivo('/operacoes', '/operacoes/lote/x', ''), true)
})

test('Fiscal e Financeiro têm uma tela só: Saúde fiscal e parâmetros em Configurações, notas dos parceiros numa aba', () => {
  const itens = (id: string) => montarMenu('gestor_rbr').find((g) => g.id === id)!.itens.map((i) => i.to)
  assert.deepEqual(itens('fiscal'), ['/fiscal'])
  assert.deepEqual(itens('financeiro'), ['/financeiro'])
})

test('Cotações ganha de Quadro quando o filtro de lista está na barra', () => {
  const comercial = montarMenu('gestor_rbr').find((g) => g.id === 'comercial')!
  assert.equal(itemAtivoDoGrupo(comercial, '/quadros', '?q=comercial&vista=lista')?.label, 'Cotações')
  assert.equal(itemAtivoDoGrupo(comercial, '/quadros', '?q=comercial')?.label, 'Quadro')
})

test('Comercial = Quadro, Cotações, Relatório (Clientes saiu do menu); só quem usa cotação o vê', () => {
  const com = montarMenu('gestor_rbr').find((g) => g.id === 'comercial')!.itens
  assert.deepEqual(com.map((i) => i.label), ['Quadro', 'Cotações', 'Relatório'])
  assert.equal(com[0].to, '/quadros?q=comercial')
  assert.ok(!com.some((i) => i.to === '/meus-clientes'))
  assert.ok(montarMenu('comercial').find((g) => g.id === 'comercial')!.itens.some((i) => i.label === 'Quadro'))
  assert.ok(!montarMenu('operacao').some((g) => g.id === 'comercial'))
  assert.ok(!montarMenu('fiscal').some((g) => g.id === 'comercial'))
})

test('Quadro e Cotações acendem separados; /cotacao acende Cotações', () => {
  const com = montarMenu('gestor_rbr').find((g) => g.id === 'comercial')!
  assert.equal(itemAtivoDoGrupo(com, '/cotacao', '?id=1')?.label, 'Cotações')
  assert.equal(itemAtivoDoGrupo(com, '/quadros', '?q=comercial&vista=lista')?.label, 'Cotações')
  assert.equal(itemAtivoDoGrupo(com, '/relatorio-comercial', '')?.label, 'Relatório')
  assert.equal(itemAtivoDoGrupo(com, '/quadros', '?q=comercial')?.label, 'Quadro')
})

test('quem não trabalha a Prospecção fica só com Conversas no Comercial', () => {
  const c = montarMenu('gestor_rbr', { trabalho: { visivel: true, emTeste: true, prospeccao: false } }).find((g) => g.id === 'comercial')!.itens
  assert.deepEqual(c.map((i) => i.label), ['Quadro', 'Conversas', 'Cotações', 'Relatório'])
})
