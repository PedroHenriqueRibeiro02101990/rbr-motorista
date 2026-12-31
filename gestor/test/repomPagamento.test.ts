// node --test gestor/test/repomPagamento.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dataMinimaPagamento, dataPagamentoValida, etapasPagamento, pedidoAutorizacao, pedidoQuitacao, saldoDoFrete, type EntradaPagamento } from '../src/lib/repomPagamento.ts'
import type { RegistroRepom } from '../src/lib/repomEmissao.ts'

const ok = (x: Partial<RegistroRepom> = {}): RegistroRepom => ({ estado: 'emitido', ...x })
const base: EntradaPagamento = { contrato: null, adiantamento: null, quitacao: null, saldoPago: null, frete: 2800, valorAdiantamento: 1000, entregue: false }
const ids = (e: EntradaPagamento) => etapasPagamento(e).map((x) => `${x.id}:${x.estado}:${x.acoes.map((a) => a.id).join('+')}`)

test('saldo = frete menos adiantamento, nunca negativo', () => {
  assert.equal(saldoDoFrete(2800, 1000), 1800); assert.equal(saldoDoFrete(500, 900), 0); assert.equal(saldoDoFrete(null, 1), null); assert.equal(saldoDoFrete(100.1, 0.05), 100.05)
})
test('sem CIOT emitido nenhuma ação de dinheiro aparece', () => {
  assert.deepEqual(ids(base), ['contrato:espera:', 'adiantamento:espera:', 'quitacao:espera:', 'saldo:espera:'])
})
test('com CIOT: só o adiantamento pode ser autorizado; quitar espera a entrega', () => {
  assert.deepEqual(ids({ ...base, contrato: ok({ ciot: '123456789012' }) }), ['contrato:feito:', 'adiantamento:espera:autorizar_adiantamento', 'quitacao:espera:', 'saldo:espera:'])
})
test('adiantamento autorizado vira consultar/desfazer; entregue libera quitar', () => {
  const e = { ...base, contrato: ok(), adiantamento: ok(), entregue: true }
  assert.deepEqual(ids(e), ['contrato:feito:', 'adiantamento:feito:consultar+desfazer_autorizacao', 'quitacao:espera:quitar', 'saldo:espera:'])
})
test('quitada libera o saldo; saldo autorizado só consulta ou desfaz', () => {
  const e = { ...base, contrato: ok(), adiantamento: ok(), quitacao: ok(), entregue: true }
  assert.equal(etapasPagamento(e)[3]!.acoes[0]!.id, 'autorizar_saldo')
  assert.equal(etapasPagamento(e)[3]!.valor, 1800)
  assert.deepEqual(etapasPagamento({ ...e, saldoPago: ok() })[3]!.acoes.map((a) => a.id), ['consultar', 'desfazer_autorizacao'])
})
test('erro ou desfeito oferece "de novo"; enviado sem resposta só consulta (nunca reenvia)', () => {
  const e = { ...base, contrato: ok() }
  assert.equal(etapasPagamento({ ...e, adiantamento: { estado: 'erro', erro: 'x' } })[1]!.acoes[0]!.rotulo, 'Autorizar de novo')
  assert.equal(etapasPagamento({ ...e, adiantamento: { estado: 'cancelado' } })[1]!.acoes[0]!.rotulo, 'Autorizar de novo')
  assert.deepEqual(etapasPagamento({ ...e, adiantamento: { estado: 'enviado' } })[1]!.acoes.map((a) => a.id), ['consultar', 'desfazer_autorizacao'])
})
test('carga sem adiantamento pula a etapa', () => {
  const et = etapasPagamento({ ...base, valorAdiantamento: 0, contrato: ok() })[1]!
  assert.equal(et.estado, 'sem'); assert.equal(et.acoes.length, 0)
})
test('data do pagamento: hoje é recusado, amanhã vale', () => {
  const agora = new Date('2026-12-30T15:00:00Z')
  assert.equal(dataMinimaPagamento(agora), '2026-12-31')
  assert.equal(dataPagamentoValida('2026-12-30', agora), false); assert.equal(dataPagamentoValida('2026-12-31', agora), true); assert.equal(dataPagamentoValida('31/12/2026', agora), false)
  assert.match(pedidoAutorizacao('1', '2026-12-30', agora).erro ?? '', /amanhã/)
  assert.equal(pedidoAutorizacao('1', '2027-01-04', agora).dados!.branch, 1)
  assert.match(pedidoAutorizacao('', '2027-01-04', agora).erro ?? '', /filial/)
})
test('quitação pede documento e peso válido', () => {
  assert.match(pedidoQuitacao('1', 1000, []).erro ?? '', /documento/)
  assert.match(pedidoQuitacao('1', 0, [{ numero: '1', serie: '1', tipo: 'CTE', status: 'Delivered' }]).erro ?? '', /peso/)
  const q = pedidoQuitacao('1', 24000, [{ numero: '1234', serie: '1', tipo: 'CTE', status: 'Delivered' }]).dados!
  assert.equal(q.branchCode, '1'); assert.equal((q.documentos as unknown[]).length, 1)
})

test('CIOT lançado à mão: etapa 1 feita, pagamentos pelo portal, sem botão da API', async () => {
  const { etapasPagamento } = await import('../src/lib/repomPagamento.ts')
  const et = etapasPagamento({ contrato: null, adiantamento: null, quitacao: null, saldoPago: null, frete: 3000, valorAdiantamento: 1000, entregue: true, contratoManual: { ciot: '123456789012' } })
  assert.equal(et[0]!.estado, 'feito'); assert.equal(et[0]!.selo, 'Lançado à mão'); assert.match(et[0]!.texto, /portal da Repom/)
  assert.equal(et[1]!.selo, 'Pelo portal da Repom'); assert.equal(et[1]!.acoes.length, 0)
  assert.equal(et[2]!.acoes.length, 0); assert.equal(et[3]!.acoes.length, 0)
})
