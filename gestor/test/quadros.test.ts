// node --test gestor/test/quadros.test.ts   (dados de exemplo; nada vem de produção)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { colunaComercial, podeMoverComercial, posicaoOperacao, problemaAberto, type OpQuadro } from '../src/lib/quadros.ts'

const AGORA = new Date('2026-12-02T20:00:00Z')
const horasAtras = (h: number) => new Date(AGORA.getTime() - h * 3_600_000).toISOString()

test('comercial: rascunho, com ou sem preço, é "Criar cotação" (sem a coluna Cotando)', () => {
  assert.equal(colunaComercial({ status: 'rascunho', valor_total: null, updated_at: horasAtras(1) }, AGORA), 'novo')
  assert.equal(colunaComercial({ status: 'rascunho', valor_total: 4200, updated_at: horasAtras(1) }, AGORA), 'novo')
})
test('comercial: enviada vira "esperando cliente" depois de 48 h', () => {
  assert.equal(colunaComercial({ status: 'enviada', valor_total: 1, updated_at: horasAtras(47) }, AGORA), 'enviada')
  assert.equal(colunaComercial({ status: 'enviada', valor_total: 1, updated_at: horasAtras(49) }, AGORA), 'esperando')
})
test('comercial: ganha e perdida somem do quadro depois de 30 dias; cancelada nunca aparece', () => {
  assert.equal(colunaComercial({ status: 'convertida', valor_total: 1, updated_at: horasAtras(24) }, AGORA), 'ganha')
  assert.equal(colunaComercial({ status: 'convertida', valor_total: 1, updated_at: horasAtras(24 * 31) }, AGORA), null)
  assert.equal(colunaComercial({ status: 'perdida', valor_total: 1, updated_at: horasAtras(1), perdida_em: horasAtras(24 * 40) }, AGORA), null)
  assert.equal(colunaComercial({ status: 'rascunho', valor_total: 1, updated_at: horasAtras(1), cancelada_em: horasAtras(1) }, AGORA), null)
})
test('comercial: só ganha e perdida são movidas por pessoa', () => {
  assert.equal(podeMoverComercial('novo', 'perdida'), true)
  assert.equal(podeMoverComercial('enviada', 'ganha'), true)
  assert.equal(podeMoverComercial('novo', 'enviada'), false)
  assert.equal(podeMoverComercial('ganha', 'perdida'), false)
})

const ciotVpoOk = { ciot: '520048038432', ciot_verificador: '1483', ciot_ambiente: 'producao', vpo_idvpo: '96670000000000000001', vpo_valor: 630.96 }
const emitidos = [
  { tipo: 'cte', status: 'emitido', numero_documento: '18' },
  { tipo: 'mdfe', status: 'emitido', numero_documento: '11' },
]
const op = (s: Partial<OpQuadro>): OpQuadro => ({ status: 'alocando_motorista', pessoa_alocada_id: 'p1', updated_at: horasAtras(1), docs: [], ciotVpo: null, ...s })

test('operação: caso da OP-beee — 4 de 4 emitidos com status parado em aguardando_liberacao_fiscal vai para Liberado', () => {
  const p = posicaoOperacao(op({ status: 'aguardando_liberacao_fiscal', docs: emitidos, ciotVpo: ciotVpoOk }), AGORA)!
  assert.equal(p.coluna, 'liberado')
  assert.equal(p.fiscalConcluidas, 4)
})
test('operação: sem motorista, alocado e trava fiscal de saída com o que falta', () => {
  assert.equal(posicaoOperacao(op({ pessoa_alocada_id: null }), AGORA)!.coluna, 'sem_motorista')
  assert.equal(posicaoOperacao(op({}), AGORA)!.coluna, 'alocado')
  const t = posicaoOperacao(op({ status: 'aguardando_liberacao_fiscal', docs: [emitidos[0]] }), AGORA)!
  assert.equal(t.coluna, 'trava_saida')
  assert.deepEqual(t.faltam, ['Vale-pedágio', 'CIOT', 'MDF-e'])
})
test('operação: toques do link movem o cartão (cheguei → carregando, estou aqui → trânsito)', () => {
  assert.equal(posicaoOperacao(op({ docs: emitidos, ciotVpo: ciotVpoOk, link: { cheguei_em: horasAtras(1) } }), AGORA)!.coluna, 'carregando')
  assert.equal(posicaoOperacao(op({ docs: emitidos, ciotVpo: ciotVpoOk, link: { cheguei_em: horasAtras(3), estou_aqui_em: horasAtras(1) } }), AGORA)!.coluna, 'transito')
})
test('operação: entregue sem canhoto, canhoto com MDF-e aberto (trava de baixa) e finalizada', () => {
  assert.equal(posicaoOperacao(op({ status: 'entregue', docs: emitidos, ciotVpo: ciotVpoOk }), AGORA)!.coluna, 'aguardando_canhoto')
  const b = posicaoOperacao(op({ status: 'liberada_coleta', entregue_em: horasAtras(1), comprovante_entrega_path: 'x.jpg', docs: emitidos, ciotVpo: ciotVpoOk }), AGORA)!
  assert.equal(b.coluna, 'trava_baixa')
  assert.deepEqual(b.faltam, ['Encerrar o MDF-e'])
  const enc = [emitidos[0], { ...emitidos[1], encerrado_em: horasAtras(1) }]
  assert.equal(posicaoOperacao(op({ entregue_em: horasAtras(2), comprovante_entrega_path: 'x.jpg', docs: enc, ciotVpo: ciotVpoOk }), AGORA)!.coluna, 'finalizada')
})
test('operação: finalizada há mais de 15 dias e cancelada saem do quadro', () => {
  assert.equal(posicaoOperacao(op({ status: 'finalizada', finalizada_em: horasAtras(24 * 16) }), AGORA), null)
  assert.equal(posicaoOperacao(op({ status: 'cancelada' }), AGORA), null)
})
test('operação: travado com dono — erro da Repom pelo código, aviso do motorista, devolvida', () => {
  const r = posicaoOperacao(op({ docs: [{ tipo: 'ciot', status: 'erro', mensagem_erro: 'Erro 2768 saldo' }] }), AGORA)!
  assert.equal(r.coluna, 'travado'); assert.equal(r.travado!.dono, 'Karen')
  const m = posicaoOperacao(op({ docs: emitidos, ciotVpo: ciotVpoOk, problema: { detalhe: 'A carga não foi liberada: portaria fechada', criado_em: horasAtras(1) } }), AGORA)!
  assert.equal(m.coluna, 'travado'); assert.equal(m.travado!.dono, 'Cliente')
  assert.equal(posicaoOperacao(op({ status: 'devolvida_pelo_fiscal' }), AGORA)!.travado!.dono, 'Eduardo')
})
test('operação: documento cancelado não conta; vale o vigente', () => {
  const docs = [{ tipo: 'cte', status: 'cancelado', atualizado_em: horasAtras(5) }, { tipo: 'cte', status: 'emitido', atualizado_em: horasAtras(1) }, emitidos[1]]
  assert.equal(posicaoOperacao(op({ docs, ciotVpo: ciotVpoOk }), AGORA)!.coluna, 'liberado')
})
test('problema aberto só se for o último toque', () => {
  assert.equal(problemaAberto([{ tipo: 'problema', detalhe: 'Vou atrasar', criado_em: horasAtras(2) }, { tipo: 'estou_aqui', detalhe: null, criado_em: horasAtras(1) }]), null)
  assert.equal(problemaAberto([{ tipo: 'cheguei', detalhe: null, criado_em: horasAtras(2) }, { tipo: 'problema', detalhe: 'Vou atrasar', criado_em: horasAtras(1) }])?.detalhe, 'Vou atrasar')
})
