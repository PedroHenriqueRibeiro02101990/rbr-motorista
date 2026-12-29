import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nomeDoArquivo } from '../src/lib/nomeDoArquivo.ts'
import { nomeProvedor } from '../src/lib/nomeProvedor.ts'

const chave = (modelo: string) => `3526121234567800019${'5'}${modelo}001000001234100000012${'3'}`
test('chave de 44 números vira o nome do documento', () => {
  assert.equal(chave('55').length, 44)
  assert.equal(nomeDoArquivo({ arquivo_nome: `${chave('55')}.xml` }), 'NF-e nº 1234')
  assert.equal(nomeDoArquivo({ arquivo_nome: `CTe${chave('57')}.pdf` }), 'CT-e nº 1234')
})
test('nome comum fica como está; descrição vale mais que o arquivo; sem nome não fica vazio', () => {
  assert.equal(nomeDoArquivo({ arquivo_nome: 'boleto janeiro.pdf' }), 'boleto janeiro.pdf')
  assert.equal(nomeDoArquivo({ descricao: 'Boleto do posto', arquivo_nome: 'x.pdf' }), 'Boleto do posto')
  assert.equal(nomeDoArquivo({}), 'Documento sem nome')
})
test('provedor aparece com o nome conhecido', () => {
  assert.equal(nomeProvedor('focusnfe'), 'Focus NFe'); assert.equal(nomeProvedor('outro'), 'outro'); assert.equal(nomeProvedor(null), 'não informado')
})
