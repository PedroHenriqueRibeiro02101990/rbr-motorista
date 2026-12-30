import { test } from 'node:test'
import assert from 'node:assert/strict'
import { comLimite, executarAcaoPagamento, pedidoParaFuncao, type Chamar } from '../src/lib/repomAcoes.ts'

const agora = new Date('2026-12-30T15:00:00Z')
const ctx = { operacaoId: 'op1', filial: '1', valorAdiantamento: 1000, valorSaldo: 1800, nome: 'Pedro Henrique', agora }
const adi = { etapa: 'adiantamento', acao: 'autorizar_adiantamento', data: '2026-12-31' } as const

test('autorizar manda finalidade, valor, confirmação com nome e data de amanhã; data de hoje nem sai do navegador', () => {
  const c = pedidoParaFuncao(adi, ctx).corpo as Record<string, any>
  assert.equal(c.acao, 'autorizar_pagamento'); assert.equal(c.valor, 1000); assert.equal(c.dados.finalidade, 'adiantamento'); assert.equal(c.confirmacao.nome, 'Pedro Henrique')
  assert.equal((pedidoParaFuncao({ ...adi, acao: 'autorizar_saldo' }, ctx).corpo as any).dados.finalidade, 'saldo')
  assert.match(pedidoParaFuncao({ ...adi, data: '2026-12-30' }, ctx).erro!, /amanhã/)
  assert.match(pedidoParaFuncao({ ...adi, acao: 'quitar' }, ctx).erro!, /documento/i)
})

test('sucesso, recusa e trava ligada', async () => {
  const ok: Chamar = async () => ({ status: 200, corpo: { ok: true, registro: { estado: 'emitido' } } })
  assert.deepEqual(await executarAcaoPagamento(ok, adi, ctx), { ok: true, liberada: true, texto: 'Adiantamento autorizado na Repom.' })
  const recusa: Chamar = async () => ({ status: 400, corpo: { ok: false, erro: 'Filial Inválida para o Identificador (760).' } })
  const r = await executarAcaoPagamento(recusa, adi, ctx)
  assert.equal(r.ok, false); assert.match(r.texto, /760/)
  const desl: Chamar = async () => ({ status: 503, corpo: { ok: false, erro: 'integração desligada' } })
  const d = await executarAcaoPagamento(desl, adi, ctx)
  assert.equal(d.desligada, true); assert.equal(d.ok, false)
})

test('resposta incerta (202 ou "enviado") não vira sucesso nem reenvia', async () => {
  const inc: Chamar = async () => ({ status: 202, corpo: { ok: true, registro: { estado: 'enviado' } } })
  const r = await executarAcaoPagamento(inc, adi, ctx)
  assert.equal(r.ok, true); assert.equal(r.incerta, true); assert.match(r.texto, /Consultar/)
})

test('demora passa do limite e rede caída: avisa para consultar antes de tentar de novo', async () => {
  const lenta: Chamar = () => new Promise(() => undefined)
  const r = await executarAcaoPagamento(lenta, adi, ctx, 20)
  assert.equal(r.ok, false); assert.equal(r.incerta, true); assert.match(r.texto, /demorando/)
  const cai: Chamar = async () => { throw new Error('rede') }
  const q = await executarAcaoPagamento(cai, adi, ctx)
  assert.equal(q.incerta, true)
  assert.equal(await comLimite(Promise.resolve(5), 50), 5)
})
