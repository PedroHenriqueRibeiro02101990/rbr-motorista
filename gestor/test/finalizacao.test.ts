// node --test gestor/test/finalizacao.test.ts   (sem rede, sem segredos)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { contasDaViagem, passosPendentes, resumoFinalizacao } from '../src/lib/finalizacao.ts'

test('B11: passos pendentes mostram só o que falta', () => {
  assert.deepEqual(passosPendentes({ mdfeAutorizado: true, mdfeEncerrado: false, ciotStatus: 'emitido' }).map((p) => p.id), ['mdfe', 'ciot'])
  assert.deepEqual(passosPendentes({ mdfeAutorizado: true, mdfeEncerrado: true, ciotStatus: 'emitido' }).map((p) => p.id), ['ciot'])
  assert.deepEqual(passosPendentes({ mdfeAutorizado: true, mdfeEncerrado: false, ciotStatus: null }).map((p) => p.id), ['mdfe'])
  assert.deepEqual(passosPendentes({ mdfeAutorizado: true, mdfeEncerrado: true, ciotStatus: 'encerrado' }), [])
  assert.deepEqual(passosPendentes({ mdfeAutorizado: false, mdfeEncerrado: false, ciotStatus: 'cancelado' }), [])
})
test('B11: resumo diz qual falhou e o que já foi encerrado', () => {
  assert.equal(resumoFinalizacao([]).tudoCerto, true)
  assert.match(resumoFinalizacao([{ id: 'mdfe', ok: true }, { id: 'ciot', ok: true }]).mensagem, /MDF-e e CIOT/)
  const r = resumoFinalizacao([{ id: 'mdfe', ok: true }, { id: 'ciot', ok: false, erro: 'efrete fora do ar' }])
  assert.equal(r.tudoCerto, false)
  assert.match(r.mensagem, /CIOT \(efrete fora do ar\)/)
  assert.match(r.mensagem, /Já encerrado: MDF-e/)
})

test('contas da viagem: adiantamento e pedágio baixam sozinhos, o saldo é perguntado', () => {
  const c = (fim: string, valor: number, valor_pago = 0) => ({ id: fim, origem_chave: `op:x:${fim}`, valor, valor_pago, desconto: 0 })
  assert.deepEqual(contasDaViagem([c('motorista:adiantamento', 800, 300), c('pedagio', 90), c('motorista:saldo', 200), c('seguro', 50)]), { sozinhas: 590, saldo: { id: 'motorista:saldo', valor: 200 } })
  assert.deepEqual(contasDaViagem([c('motorista:avista', 1000)]), { sozinhas: 1000, saldo: null })
  assert.deepEqual(contasDaViagem([]), { sozinhas: 0, saldo: null })
})
