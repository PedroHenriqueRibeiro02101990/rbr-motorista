import { test } from 'node:test'
import assert from 'node:assert/strict'
import { continuarCarga, marcarPorEle, situacaoLink } from '../src/lib/continuarCarga.ts'
import { pendenciaDaCarga } from '../src/lib/situacaoCarga.ts'
import { posicaoOperacao, type DocOp, type OpQuadro } from '../src/lib/quadros.ts'

const agora = new Date('2026-12-22T12:00:00Z')
const doc = (tipo: string): DocOp => ({ tipo, status: 'emitido', numero_documento: '1' })
const TODOS = [doc('cte'), doc('atm'), doc('mdfe'), doc('vpo'), doc('ciot')]
const CV = { ciot: '520048038432', ciot_verificador: '1483', ciot_status: 'emitido', ciot_ambiente: 'producao', vpo_idvpo: '96670000000000000001', vpo_valor: 630.96 } as unknown as OpQuadro['ciotVpo']
const op = (x: Partial<OpQuadro> = {}): OpQuadro => ({ status: 'aguardando_liberacao_fiscal', pessoa_alocada_id: 'm', updated_at: '2026-12-22T10:00:00Z', docs: [], ciotVpo: null, faltaPreparo: [], ...x })
const acao = (o: OpQuadro) => continuarCarga(posicaoOperacao(o, agora), o.link ?? null)?.acao ?? null

test('o link vai logo na alocação, antes dos documentos e de carregar', () => {
  assert.equal(acao(op({ pessoa_alocada_id: null, status: 'alocando_motorista', assumida_por: 'x' })), null)
  assert.equal(acao(op({ faltaPreparo: ['Nota do cliente'] })), 'link')
  assert.equal(acao(op()), 'link')
})

test('sem coleta e entrega, as datas vêm antes do link e da liberação', () => {
  const sem = { coleta_prevista: null, entrega_prevista: null }
  assert.equal(acao(op(sem)), 'datas')
  assert.equal(acao(op({ ...sem, coleta_prevista: '2026-12-23T08:00:00Z' })), 'datas')
  assert.equal(acao(op({ ...sem, docs: TODOS, ciotVpo: CV, link: {} })), 'datas')
  assert.equal(acao(op({ coleta_prevista: 'x', entrega_prevista: 'y' })), 'link')
  assert.equal(acao(op({ ...sem, status: 'em_transito', docs: TODOS, ciotVpo: CV, link: {} })), 'esperar')
})

test('depois do último documento sempre sobra uma ação até a baixa', () => {
  const pronto = { docs: TODOS, ciotVpo: CV }
  assert.equal(acao(op(pronto)), 'liberar_e_link')
  assert.equal(acao(op({ ...pronto, link: {} })), 'liberar')
  assert.equal(acao(op({ ...pronto, status: 'liberada_coleta' })), 'link')
  assert.equal(acao(op({ ...pronto, status: 'liberada_coleta', link: {} })), 'esperar')
  assert.equal(acao(op({ ...pronto, status: 'em_transito', link: { cheguei_em: 'x', carregado_em: 'x', descarregado_em: 'x' } })), 'canhoto')
  assert.equal(acao(op({ ...pronto, status: 'entregue', link: { canhoto_em: 'x' } })), 'baixa')
})

test('carregou e ninguém liberou: continua cobrando a liberação', () => {
  assert.equal(acao(op({ docs: TODOS, ciotVpo: CV, link: { cheguei_em: 'x', carregado_em: 'x' } })), 'liberar')
})

test('os toques do motorista movem o cartão', () => {
  const col = (o: OpQuadro) => { const p = posicaoOperacao(o, agora)!; return [p.coluna, p.toque] }
  const pronto = { docs: TODOS, ciotVpo: CV, status: 'liberada_coleta' }
  assert.deepEqual(col(op({ ...pronto, link: { cheguei_em: 'x' } })), ['carregando', 'Chegou para carregar'])
  assert.deepEqual(col(op({ ...pronto, link: { cheguei_em: 'x', carregado_em: 'x' } })), ['transito', 'Saiu carregado'])
  assert.deepEqual(col(op({ ...pronto, link: { carregado_em: 'x', chegou_cliente_em: 'x' } })), ['transito', 'Chegou no cliente'])
  assert.deepEqual(col(op({ ...pronto, link: { descarregado_em: 'x' } })), ['aguardando_canhoto', 'Descarregou'])
  assert.deepEqual(col(op({ link: { cheguei_em: 'x', carregado_em: 'x' } })), ['carregando', 'Já carregou: esperando os documentos'])
})

test('marcar por ele segue a ordem', () => {
  assert.equal(marcarPorEle('liberada_coleta')?.status, 'carregando')
  assert.equal(marcarPorEle('carregando')?.status, 'em_transito')
  assert.equal(marcarPorEle('em_transito')?.status, 'entregue')
  assert.equal(marcarPorEle('entregue'), null)
})

test('com a viagem andando ou o link dispensado, ninguém mais é cobrado', () => {
  const pronto = { docs: TODOS, ciotVpo: CV }
  assert.equal(acao(op({ ...pronto, status: 'carregando' })), 'sem_link')
  assert.equal(acao(op({ ...pronto, status: 'em_transito' })), 'sem_link')
  assert.equal(acao(op({ link: { dispensado_em: 'x' } })), 'sem_link')
  assert.equal(acao(op({ ...pronto, status: 'liberada_coleta', link: { dispensado_em: 'x' } })), 'sem_link')
  assert.equal(acao(op({ ...pronto, link: { dispensado_em: 'x' } })), 'liberar')
  for (const status of ['carregando', 'em_transito']) assert.equal(pendenciaDaCarga(posicaoOperacao(op({ ...pronto, status }), agora), null), null)
})

test('link enviado diz se o motorista abriu', () => {
  assert.equal(situacaoLink(null), null)
  assert.equal(situacaoLink({ enviado_em: 'x' }), 'nao_abriu')
  assert.equal(situacaoLink({ enviado_em: 'x', ultima_abertura_em: 'y' }), 'aberto')
  assert.equal(situacaoLink({ dispensado_em: 'x' }), 'dispensado')
})
