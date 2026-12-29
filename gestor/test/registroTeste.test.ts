import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ehRegistroTeste, escondeTeste } from '../src/lib/registroTeste.ts'

test('teste é o marcado no banco ou o nome que começa com TESTE', () => {
  assert.ok(ehRegistroTeste({ eh_teste: true, nome: 'Carga' })); assert.ok(ehRegistroTeste({ razao_social: 'TESTE MUSE LTDA' })); assert.ok(ehRegistroTeste({ nome: '[TESTE] Ivan' }))
  assert.ok(!ehRegistroTeste({ nome: 'Testemunha Transportes' })); assert.ok(!ehRegistroTeste({ nome: 'Laboratório de Teste Sul' })); assert.ok(!ehRegistroTeste({}))
})
test('some da lista, volta com o botão ligado ou quando a pessoa digita teste', () => {
  const t = { nome: 'TESTE Muse' }
  assert.equal(escondeTeste(t, false), true); assert.equal(escondeTeste(t, true), false); assert.equal(escondeTeste(t, false, 'Teste mu'), false); assert.equal(escondeTeste({ nome: 'Agro' }, false), false)
})
