import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mascararLinhas, ativarMascaraTeste, fetchComMascara } from '../../shared/mascaraTeste.ts'

test('mascara CPF, telefone e chave de NF-e, e deixa o resto', () => {
  const r = mascararLinhas([{ nome: 'Ana', cpf: '529.982.247-25', celular: '(11) 95397-7966', nf_chave_acesso: '35' + '1'.repeat(38) + '9999', cnpj: '12345678000195', valor: 10 }])
  assert.equal(r[0].cpf, '529.•••.•••-25')
  assert.equal(r[0].celular, '(11) •••••-7966')
  assert.match(r[0].nf_chave_acesso, /^3511••+9999$/)
  assert.equal(r[0].cnpj, '12345678000195')
  assert.equal(r[0].nome, 'Ana')
  assert.equal(mascararLinhas({ email_contato: 'maria.silva@cliente.com.br' }).email_contato, 'ma•••@cliente.com.br')
  assert.equal(mascararLinhas({ observacao: 'x@y.com' }).observacao, 'x@y.com')
})

test('com a máscara desligada a resposta passa igual; ligada, só mexe em /rest/v1/', async () => {
  const base = (async () => new Response(JSON.stringify([{ cpf: '52998224725' }]), { headers: { 'content-type': 'application/json' } })) as typeof fetch
  const f = fetchComMascara(base)
  ativarMascaraTeste(false)
  assert.equal((await (await f('https://x/rest/v1/pessoas')).json())[0].cpf, '52998224725')
  ativarMascaraTeste(true)
  assert.equal((await (await f('https://x/rest/v1/pessoas')).json())[0].cpf, '529.•••.•••-25')
  assert.equal((await (await f('https://x/functions/v1/algo')).json())[0].cpf, '52998224725')
  ativarMascaraTeste(false)
})
