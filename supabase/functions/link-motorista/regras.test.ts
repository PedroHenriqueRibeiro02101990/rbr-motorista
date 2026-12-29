// node --test supabase/functions/link-motorista/regras.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { codigoValido, decodificarFoto, linkEncerrado, localizacaoValida, passoAtual, primeiroNome, statusPelosToques, validarProblema } from './regras.ts'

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

const NADA = { cheguei_em: null, carregado_em: null, estou_aqui_em: null, chegou_cliente_em: null, descarregado_em: null, canhoto_em: null }
test('um botão por vez, na ordem da viagem', () => {
  assert.equal(passoAtual(NADA), 'cheguei')
  assert.equal(passoAtual({ ...NADA, cheguei_em: 'x' }), 'carregado')
  assert.equal(passoAtual({ ...NADA, cheguei_em: 'x', carregado_em: 'x' }, false), 'esperar')
  assert.equal(passoAtual({ ...NADA, cheguei_em: 'x', carregado_em: 'x' }, true), 'estrada')
  assert.equal(passoAtual({ ...NADA, cheguei_em: 'x', carregado_em: 'x', chegou_cliente_em: 'x' }), 'vazio')
  assert.equal(passoAtual({ ...NADA, descarregado_em: 'x' }), 'canhoto')
  assert.equal(passoAtual({ ...NADA, canhoto_em: 'x' }), 'pronto')
})

test('link antigo, sem a foto de carregado, continua na estrada', () => {
  assert.equal(passoAtual({ cheguei_em: 'x', estou_aqui_em: 'y', canhoto_em: null }), 'estrada')
})

test('cada toque leva o status junto, sem voltar e sem pular a liberação', () => {
  const cheguei = { ...NADA, cheguei_em: 'x' }, carregou = { ...cheguei, carregado_em: 'x' }
  assert.equal(statusPelosToques(NADA, 'liberada_coleta', true), null)
  assert.equal(statusPelosToques(cheguei, 'liberada_coleta', true), 'carregando')
  assert.equal(statusPelosToques(carregou, 'carregando', true), 'em_transito')
  assert.equal(statusPelosToques({ ...carregou, descarregado_em: 'x' }, 'em_transito', true), 'entregue')
  assert.equal(statusPelosToques(cheguei, 'em_transito', true), null)
  assert.equal(statusPelosToques(carregou, 'aguardando_liberacao_fiscal', false), null)
  assert.equal(statusPelosToques(carregou, 'finalizando', true), null)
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
