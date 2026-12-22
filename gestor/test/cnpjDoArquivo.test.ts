import assert from 'node:assert/strict'
import { test } from 'node:test'
import { empresasDoTexto } from '../src/lib/cnpjDoArquivo.ts'

test('cartão CNPJ: vale só a empresa do cartão', () => {
  const t = 'REPÚBLICA FEDERATIVA DO BRASIL COMPROVANTE DE INSCRIÇÃO E DE SITUAÇÃO CADASTRAL 11.222.333/0001-81 MATRIZ sócia 11.444.777/0001-61'
  assert.deepEqual(empresasDoTexto(t), [{ cnpj: '11222333000181', nome: null }])
})
test('contrato social: devolve todas, sem repetir, sem número inválido e sem a RBR', () => {
  const t = 'CNPJ 11.222.333/0001-81 e 11.444.777/0001-61; de novo 11222333000181; errado 11.222.333/0001-82; fone 11987654321'
  assert.deepEqual(empresasDoTexto(t).map((e) => e.cnpj), ['11222333000181', '11444777000161'])
  assert.deepEqual(empresasDoTexto(t, ['11.444.777/0001-61']).map((e) => e.cnpj), ['11222333000181'])
})
test('XML da nota: pega emitente e destinatário com o nome, e não confunde a chave de acesso', () => {
  const x = '<?xml version="1.0"?><nfeProc><infNFe Id="NFe35261211222333000181550010000000011000000001"><emit><CNPJ>11222333000181</CNPJ><xNome>Ind &amp; Com Ltda</xNome></emit><dest><CNPJ>11444777000161</CNPJ><xNome>Loja SA</xNome></dest></infNFe></nfeProc>'
  assert.deepEqual(empresasDoTexto(x), [{ cnpj: '11222333000181', nome: 'Ind & Com Ltda' }, { cnpj: '11444777000161', nome: 'Loja SA' }])
})
