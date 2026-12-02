// node --test supabase/functions/link-motorista/regras.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { codigoValido, decodificarFoto, linkEncerrado, localizacaoValida, passoAtual, primeiroNome, validarProblema } from './regras.ts'

test('código: só 12 letras minúsculas/números', () => {
  assert.equal(codigoValido('7f3qk2abcd9z'), true)
  assert.equal(codigoValido('7F3QK2ABCD9Z'), false)
  assert.equal(codigoValido('curto'), false)
  assert.equal(codigoValido("x' or 1=1 --"), false)
  assert.equal(codigoValido(null), false)
})

test('link morre quando a carga acaba', () => {
  const base = { revogado_em: null, status: 'em_transito', deleted_at: null, mdfe_encerrado_em: null }
  assert.equal(linkEncerrado(base), false)
  assert.equal(linkEncerrado({ ...base, status: 'entregue' }), false)
  assert.equal(linkEncerrado({ ...base, status: 'finalizada' }), true)
  assert.equal(linkEncerrado({ ...base, status: 'cancelada' }), true)
  assert.equal(linkEncerrado({ ...base, mdfe_encerrado_em: '2026-12-02T10:00:00Z' }), true)
  assert.equal(linkEncerrado({ ...base, revogado_em: '2026-12-02T10:00:00Z' }), true)
})

test('um botão por vez, na ordem; canhoto fecha', () => {
  assert.equal(passoAtual({ cheguei_em: null, estou_aqui_em: null, canhoto_em: null }), 'cheguei')
  assert.equal(passoAtual({ cheguei_em: 'x', estou_aqui_em: null, canhoto_em: null }), 'estou_aqui')
  assert.equal(passoAtual({ cheguei_em: 'x', estou_aqui_em: 'y', canhoto_em: null }), 'estou_aqui')
  assert.equal(passoAtual({ cheguei_em: null, estou_aqui_em: null, canhoto_em: 'z' }), 'pronto')
})

test('localização: rejeita lixo e 0,0', () => {
  assert.deepEqual(localizacaoValida(-23.18, -46.89, 12.4), { lat: -23.18, lng: -46.89, precisao: 12 })
  assert.equal(localizacaoValida(0, 0, 5), null)
  assert.equal(localizacaoValida(91, 0, 5), null)
  assert.equal(localizacaoValida('abc', 1, 5), null)
  assert.equal(localizacaoValida(undefined, undefined, undefined), null)
})

test('problema: motivo da lista; "outro" pede texto', () => {
  assert.equal(validarProblema('atraso', '').ok, true)
  assert.equal(validarProblema('xyz', '').ok, false)
  assert.equal(validarProblema('outro', '').ok, false)
  assert.equal(validarProblema('outro', 'pneu furou').ok, true)
})

test('foto: aceita JPEG, recusa texto', () => {
  const jpeg = new Uint8Array(200); jpeg[0] = 0xff; jpeg[1] = 0xd8
  const b64 = 'data:image/jpeg;base64,' + Buffer.from(jpeg).toString('base64')
  const r = decodificarFoto(b64)
  assert.equal(r.ok, true)
  const txt = 'data:image/jpeg;base64,' + Buffer.from('a'.repeat(200)).toString('base64')
  assert.equal(decodificarFoto(txt).ok, false)
  assert.equal(decodificarFoto('').ok, false)
})

test('primeiro nome', () => {
  assert.equal(primeiroNome('BRUNO Bardilho Alvares'), 'Bruno')
  assert.equal(primeiroNome(null), '')
})
