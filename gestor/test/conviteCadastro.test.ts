import assert from 'node:assert/strict'
import { test } from 'node:test'
import { conviteFechado, decodificarArquivo, faltamObrigatorios, validarAceite } from '../../supabase/functions/convite-cadastro/regras.ts'

const aberto = { revogado_em: null, concluido_em: null, expira_em: '2026-12-30T00:00:00Z' }
const agora = Date.parse('2026-12-22T12:00:00Z')

test('o link fecha ao concluir, cancelar ou vencer', () => {
  assert.equal(conviteFechado(aberto, agora), null)
  assert.equal(conviteFechado({ ...aberto, concluido_em: 'x', revogado_em: 'x' }, agora), 'concluido')
  assert.equal(conviteFechado({ ...aberto, revogado_em: 'x' }, agora), 'cancelado')
  assert.equal(conviteFechado({ ...aberto, expira_em: '2026-12-21T00:00:00Z' }, agora), 'vencido')
})
test('só CNH e documento do caminhão são obrigatórios', () => {
  assert.deepEqual(faltamObrigatorios(['cnh']), ['Documento do caminhão'])
  assert.deepEqual(faltamObrigatorios(['cnh', 'crlv_cavalo']), [])
})
test('aceite pede nome completo, CPF certo e a marcação', () => {
  const b = { nome: ' Ivan  Exemplo ', cpf: '529.982.247-25', aceito: true }
  assert.deepEqual(validarAceite(b), { ok: true, nome: 'Ivan Exemplo', cpf: '52998224725', pix: null })
  for (const erro of [{ nome: 'Ivan' }, { cpf: '529.982.247-24' }, { aceito: 'true' }]) assert.equal(validarAceite({ ...b, ...erro }).ok, false)
})
test('arquivo é conferido pelos bytes, não pela extensão', () => {
  const url = (cab: string, tipo: string) => `data:${tipo};base64,${Buffer.concat([Buffer.from(cab, 'latin1'), Buffer.alloc(200)]).toString('base64')}`
  const r = decodificarArquivo(url('%PDF-1.7', 'image/png'))
  assert.equal(r.ok && r.ext, 'pdf')
  assert.equal(decodificarArquivo(url('<html>', 'image/png')).ok, false)
  assert.equal(decodificarArquivo('').ok, false)
})
