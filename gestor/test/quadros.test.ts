// node --test gestor/test/quadros.test.ts   (dados de exemplo; nada vem de produção)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { colunaComercial, aoSoltarComercial, faltaParaFiscal, filaDoFiscal, passoDaEsteira, posicaoOperacao, problemaAberto, type OpQuadro } from '../src/lib/quadros.ts'

const AGORA = new Date('2026-12-02T20:00:00Z')
const horasAtras = (h: number) => new Date(AGORA.getTime() - h * 3_600_000).toISOString()

test('comercial: cotação começada, ainda não enviada, fica em "Em conversa"', () => {
  assert.equal(colunaComercial({ status: 'rascunho', valor_total: null, updated_at: horasAtras(1) }, AGORA), 'conversa')
  assert.equal(colunaComercial({ status: 'rascunho', valor_total: 4200, updated_at: horasAtras(1) }, AGORA), 'conversa')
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
test('comercial: arrastado para Negociação fica lá antes das 48 h', () => {
  assert.equal(colunaComercial({ status: 'enviada', valor_total: 1, updated_at: horasAtras(1), em_negociacao_em: horasAtras(1) }, AGORA), 'esperando')
})
test('comercial: o que acontece ao soltar o cartão em cada coluna', () => {
  assert.equal(aoSoltarComercial('prospeccao', 'conversa'), 'conversou')
  assert.equal(aoSoltarComercial('conversa', 'enviada'), 'cotar')
  assert.equal(aoSoltarComercial('conversa', 'enviada', true), 'enviada')
  assert.equal(aoSoltarComercial('enviada', 'esperando'), 'negociacao')
  assert.equal(aoSoltarComercial('enviada', 'ganha'), 'ganha')
  assert.equal(aoSoltarComercial('conversa', 'perdida', true), 'perdida')
  // não anda, mas sempre diz por quê
  for (const [de, para] of [['prospeccao', 'ganha'], ['conversa', 'prospeccao'], ['conversa', 'ganha'], ['esperando', 'enviada'], ['ganha', 'perdida'], ['perdida', 'enviada']] as const) {
    const r = aoSoltarComercial(de, para)
    assert.ok(typeof r === 'object' && r.nao.length > 10, `${de} para ${para}`)
  }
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
test('operação: chegou do Comercial e ninguém assumiu fica na primeira coluna; assumida segue para "Sem motorista"', () => {
  assert.equal(posicaoOperacao(op({ pessoa_alocada_id: null }), AGORA)!.coluna, 'para_assumir')
  assert.equal(posicaoOperacao(op({ pessoa_alocada_id: null, assumida_por: 'p9' }), AGORA)!.coluna, 'sem_motorista')
  assert.equal(posicaoOperacao(op({ pessoa_alocada_id: 'p1' }), AGORA)!.coluna, 'alocado', 'antiga, já com motorista, não volta para a fila')
})
test('operação: sem motorista, alocado e trava fiscal de saída com o que falta', () => {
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

test('passagem: a Operação entrega ao fiscal só com motorista, carreta e nota', () => {
  const b = { pessoa_alocada_id: 'p', veiculo_id: 'v', tipoVeiculo: 'CAVALO', carretas: 1, notas: 1 }
  assert.deepEqual(faltaParaFiscal(b), [])
  assert.deepEqual(faltaParaFiscal({ ...b, carretas: 0, notas: 0 }), ['Carreta', 'Nota do cliente'])
  assert.deepEqual(faltaParaFiscal({ ...b, pessoa_alocada_id: null }), ['Motorista e veículo'])
  assert.deepEqual(faltaParaFiscal({ ...b, notas: 0, soNfse: true }), [])
})
test('passagem: ida e volta entre Operação e Fiscal, com Quadro e Fiscal de acordo', () => {
  const st = 'aguardando_liberacao_fiscal'
  const v = (x: Partial<OpQuadro>) => { const p = posicaoOperacao(op({ status: st, ...x }), AGORA)!; return [p.coluna, filaDoFiscal(x.status ?? st, p), passoDaEsteira(p)] }
  assert.deepEqual(v({ faltaPreparo: ['Nota do cliente'] }), ['alocado', 'operacao', 1])
  assert.deepEqual(v({ faltaPreparo: [] }), ['trava_saida', 'prontas', 2])
  assert.deepEqual(v({ faltaPreparo: [], docs: [emitidos[0]] }), ['trava_saida', 'emissao', 2])
  assert.deepEqual(v({ faltaPreparo: [], docs: emitidos, ciotVpo: ciotVpoOk }), ['liberado', 'concluidas', 3])
  assert.deepEqual(v({ status: 'liberada_coleta', docs: emitidos, ciotVpo: ciotVpoOk }), ['liberado', 'concluidas', 4])
  assert.deepEqual(v({ entregue_em: horasAtras(1), comprovante_entrega_path: 'x', docs: emitidos, ciotVpo: ciotVpoOk }), ['trava_baixa', 'baixa', 4])
  assert.deepEqual(v({ status: 'devolvida_pelo_fiscal' })[1], 'devolvidas')
})
test('passagem: motorista foi carregar antes da nota; o fiscal recebe quando ela chega', () => {
  const link = { cheguei_em: horasAtras(1) }, st = 'aguardando_liberacao_fiscal'
  const sem = posicaoOperacao(op({ status: st, link, faltaPreparo: ['Nota do cliente'] }), AGORA)!
  assert.equal(sem.coluna, 'carregando'); assert.deepEqual(sem.faltam, ['Nota do cliente']); assert.equal(filaDoFiscal(st, sem), 'operacao')
  const com = posicaoOperacao(op({ status: st, link, faltaPreparo: [] }), AGORA)!
  assert.equal(filaDoFiscal(st, com), 'prontas'); assert.equal(passoDaEsteira(com), 2)
})
test('operação: documento que a carga dispensa não prende o cartão', () => {
  const docs = [...emitidos, { tipo: 'vpo', status: 'pendente', exigido: false }]
  assert.equal(posicaoOperacao(op({ status: 'aguardando_liberacao_fiscal', docs, ciotVpo: { ...ciotVpoOk, vpo_idvpo: null, vpo_valor: null } }), AGORA)!.coluna, 'liberado')
})

test('fiscal: toda operação cai em uma fila, então a soma das filas é igual a "Todas"', () => {
  assert.equal(filaDoFiscal('cancelada', null), 'canceladas')
  assert.equal(filaDoFiscal('fechada', null), 'concluidas')
})
