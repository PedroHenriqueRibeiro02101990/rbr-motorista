// node --test gestor/test/erroFiscal.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { explicarErroFiscal } from '../src/lib/erroFiscal.ts'

const id = (m: string) => explicarErroFiscal(m, { operacaoId: 'op-1' })?.id

test('sem mensagem não há explicação', () => {
  assert.equal(explicarErroFiscal(null), null)
  assert.equal(explicarErroFiscal('   '), null)
})
test('erros reais do cofre viram a explicação certa', () => {
  assert.equal(id('Focus NFe recusou: Rejeição 531: Valor a receber deve ser menor ou igual Valor da Prestação (código 531)'), 'cte-valor-vtotdfe')
  assert.equal(id('Rejeição 661: NF-e inexistente na base da SEFAZ'), 'nfe-inexistente-cancelada')
  assert.equal(id('Rejeição 611: já existe MDF-e não encerrado para a mesma placa'), 'mdfe-aberto')
  assert.equal(id('Rejeição 731: categoria de combinação veicular deve ser preenchida'), 'vale-pedagio')
  assert.equal(id('Rejeição 684: CIOT exigido no MDF-e'), 'ciot-obrigatorio')
  assert.equal(id('Rejeição 738: valor do contrato diferente'), 'valor-contrato')
  assert.equal(id('Rejeição 230: IE do emitente não cadastrada'), 'ie-nao-cadastrada')
  assert.equal(id('gTribSN obrigatório para optante sem regime regular'), 'cte-ibs-cbs')
  assert.equal(id('Focus NFe respondeu 503.'), 'sem-conexao')
})
test('mensagem desconhecida cai no guia genérico, que manda para o Pedro', () => {
  const e = explicarErroFiscal('Algo nunca visto', { operacaoId: 'op-1' })!
  assert.equal(e.id, 'desconhecido')
  assert.equal(e.quem, 'pedro')
})
test('emitir é só no Fiscal: nenhum passo manda emitir pela operação', () => {
  for (const m of ['Rejeição 684', 'Rejeição 731', 'Rejeição 611']) assert.match(explicarErroFiscal(m, { operacaoId: 'x' })!.destino!.para, /^\/fiscal/)
})
test('botão leva ao lugar certo e some sem operação', () => {
  assert.equal(explicarErroFiscal('Rejeição 611', { operacaoId: 'abc' })?.destino?.para, '/fiscal?op=abc')
  assert.equal(explicarErroFiscal('Rejeição 611')?.destino, undefined)
  assert.equal(explicarErroFiscal('Rejeição 738', { operacaoId: 'abc' })?.destino?.para, '/operacoes?op=abc&aba=financeiro')
})
test('toda regra tem passos para resolver', () => {
  for (const m of ['Rejeição 661', 'Rejeição 611', 'Rejeição 531', 'Rejeição 684', 'Rejeição 699', 'tara inválida']) {
    assert.ok((explicarErroFiscal(m)?.resolver.length ?? 0) > 0, m)
  }
})
