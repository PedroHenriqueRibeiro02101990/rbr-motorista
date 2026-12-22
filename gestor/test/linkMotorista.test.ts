// node --test gestor/test/linkMotorista.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { linkWhatsApp, montarMensagemLink } from '../src/lib/linkMotorista.ts'

const base = {
  nome: 'BRUNO Bardilho Alvares',
  carga: 'Carga Geral',
  pesoKg: 16000,
  coletaCidade: 'Itupeva',
  coletaUf: 'SP',
  coletaPrevista: '2026-12-03T11:00:00Z',
  entregaCidade: 'Alto Horizonte',
  entregaUf: 'GO',
  placa: 'CQH6F20',
  link: 'https://gestor.rbrcargo.com.br/v/7f3qk2abcd9z',
}

test('mensagem linha por linha, com os passos na ordem da viagem', () => {
  const m = montarMensagemLink(base).split('\n')
  assert.equal(m[0], 'Fala, Bruno! 👋 Aqui é o Eduardo, da *RBR Cargo* 🚛')
  assert.equal(m[1], 'Sua carga está confirmada ✅')
  assert.equal(m[2], '📦 *Carga:* Carga Geral · 16.000 kg')
  assert.equal(m[3], '📍 *Coleta:* Itupeva/SP · 03/12 às 08:00')
  assert.equal(m[4], '🏁 *Entrega:* Alto Horizonte/GO')
  assert.equal(m[5], '🚚 *Placa:* CQH6F20')
  assert.equal(m[7], '🔗 https://gestor.rbrcargo.com.br/v/7f3qk2abcd9z')
  assert.match(m[8], /Cheguei para carregar.*Foto carregado.*Cheguei no cliente.*Foto vazio.*Foto do canhoto/)
  assert.match(m[9], /Só saia com a carga quando os \*documentos\* aparecerem/)
  assert.match(m[11], /Sem senha, sem app/)
})

test('dado faltando some da mensagem em vez de sair em branco', () => {
  const m = montarMensagemLink({ ...base, pesoKg: null, coletaPrevista: null, placa: null, nome: null })
  assert.match(m, /^Fala! 👋/)
  assert.match(m, /📦 \*Carga:\* Carga Geral\n/)
  assert.match(m, /📍 \*Coleta:\* Itupeva\/SP\n/)
  assert.doesNotMatch(m, /Placa/)
  assert.doesNotMatch(m, /undefined|null/)
})

test('wa.me com DDI 55; sem celular abre a escolha de contato', () => {
  assert.match(linkWhatsApp('(11) 98765-4321', 'oi'), /^https:\/\/wa\.me\/5511987654321\?text=oi$/)
  assert.match(linkWhatsApp('5511987654321', 'oi'), /^https:\/\/wa\.me\/5511987654321\?/)
  assert.match(linkWhatsApp(null, 'oi'), /^https:\/\/wa\.me\/\?text=oi$/)
})
