import test from 'node:test'
import assert from 'node:assert/strict'
import { avisoSaldo, mesmoNumero, situacaoDocumento, temNumero } from '../src/lib/repomManualApi.ts'

const reg = (o: object) => ({ estado: 'pendente', ...o }) as never
test('sem nada: API liberada, manual sem aviso', () => {
  const s = situacaoDocumento('ciot', null, null)
  assert.equal(s.apiLiberada, true); assert.equal(s.manual, false); assert.equal(s.aviso, null); assert.equal(s.divergente, null)
})
test('manual lançado: API bloqueada com motivo', () => {
  const s = situacaoDocumento('ciot', { ciot: '123456789012', ciot_status: 'emitido' }, null)
  assert.equal(s.manual, true); assert.equal(s.apiLiberada, false); assert.match(s.motivoApi ?? '', /lançado à mão/)
})
test('CIOT cancelado não conta como lançado', () => {
  assert.equal(temNumero('ciot', { ciot: '123456789012', ciot_status: 'cancelado' }), false)
  assert.equal(situacaoDocumento('ciot', { ciot: '123456789012', ciot_status: 'cancelado' }, null).apiLiberada, true)
})
test('envio à API sem resposta: manual continua possível, mas exige conferir no portal', () => {
  const s = situacaoDocumento('ciot', null, reg({ estado: 'enviado' }))
  assert.equal(s.aviso?.exigeConfirmar, true); assert.match(s.aviso?.texto ?? '', /portal da Repom/)
  assert.equal(situacaoDocumento('vpo', null, reg({ estado: 'enviado' })).aviso?.exigeConfirmar, true)
})
test('API com erro: pede conferência; API emitida: avisa duplicidade', () => {
  assert.equal(situacaoDocumento('ciot', null, reg({ estado: 'erro' })).aviso?.exigeConfirmar, true)
  const e = situacaoDocumento('vpo', null, reg({ estado: 'emitido', idvpo: '1' }))
  assert.match(e.aviso?.texto ?? '', /em dobro/)
})
test('mesmo número na mão e na API: não é divergência e a API fica como emitida', () => {
  const esteira = { ciot: '123456789012', ciot_verificador: '9999', ciot_status: 'emitido' }
  const r = reg({ estado: 'emitido', ciot: '123456789012/9999' })
  assert.equal(mesmoNumero('ciot', esteira, r), true)
  const s = situacaoDocumento('ciot', esteira, r)
  assert.equal(s.manual, false); assert.equal(s.divergente, null); assert.equal(s.apiLiberada, true)
})
test('número diferente na mão e na API: alerta de divergência', () => {
  const s = situacaoDocumento('ciot', { ciot: '111111111111', ciot_status: 'emitido' }, reg({ estado: 'emitido', ciot: '999999999999' }))
  assert.match(s.divergente ?? '', /dois CIOT/)
  const v = situacaoDocumento('vpo', { vpo_idvpo: 'A' }, reg({ estado: 'emitido', idvpo: 'B' }))
  assert.match(v.divergente ?? '', /dois vales/)
})
test('aviso de saldo: só com valor positivo; mostra a conta certa', () => {
  assert.equal(avisoSaldo('9520', 0), null); assert.equal(avisoSaldo('9520', null), null)
  const a = avisoSaldo('9501', 250)
  assert.match(a?.titulo ?? '', /R\$\s?250,00/); assert.match(a?.titulo ?? '', /9501/)
  assert.match(avisoSaldo('9520', 1000.5)?.titulo ?? '', /9520/)
})
