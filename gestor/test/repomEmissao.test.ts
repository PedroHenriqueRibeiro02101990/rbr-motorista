// node --test gestor/test/repomEmissao.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ENTRADAS_VAZIAS, interpretarRecusa, montarContrato, montarVale } from '../src/lib/repomEmissao.ts'
import type { DetalheOperacao } from '../src/lib/operacaoDetalhe.ts'

const chave = '35261269115969000104570010000012341000012343'
const d = {
  operacao: { id: 'op-1', sequencia: 412, peso_bruto: 24500, valor_declarado_nfe: 90000, ncm: '3923', entrega_prevista: '2026-12-30T12:00:00Z' },
  cotacao: { pedagio: 320.5, ncms_produtos: ['3923'], nf_chave_acesso: chave, rota_descricao: 'SP → RJ', cidade_origem: 'SP', cidade_destino: 'RJ' },
  cliente: { cnpj: '11222333000181', razao_social: 'Cliente Ltda' },
  veiculo: { placa: 'ABC1D23', quantidade_eixos: 3 },
  reboques: [{ placa: 'DEF4G56', quantidade_eixos: 3 }],
  motorista: { nome: 'João da Silva', cpf: '123.456.789-09' },
  titular: { nome: 'João da Silva', cpf: '12345678909', cnpj: null },
  condicao: { valor_total_contrato: 6100, valor_adiantamento: 1830 },
  documentos: [{ tipo: 'cte', chave_acesso: chave, numero_documento: '1234' }],
  empresa: { cnpj: '69.115.969/0001-04' },
} as unknown as DetalheOperacao
const m = { ...ENTRADAS_VAZIAS, roteiro: '148993', percurso: '4', filial: '1', tipoCargaAntt: '5', valeRoteiro: '148993', valePercurso: '4' }

test('sem roteiro, filial e tipo de carga o CIOT não monta e diz o que falta', () => {
  const r = montarContrato(d, ENTRADAS_VAZIAS)
  assert.equal(r.pedido, null)
  assert.deepEqual(r.faltas.map((x) => x.id).sort(), ['filial', 'rota', 'tipo'])
})

test('contrato completo: viagem digital, adiantamento limitado ao frete, CT-e e NF-e', () => {
  const r = montarContrato(d, m, new Date('2026-12-21T12:00:00Z'))
  assert.equal(r.faltas.length, 0)
  const c = r.pedido!.contrato as Record<string, unknown> & { documentos: unknown[]; placas: string[] }
  assert.equal(c.cardNumber, 0)
  assert.equal(c.advanceMoneyValue, 1830)
  assert.equal(c.documentos.length, 2)
  assert.deepEqual(c.placas, ['ABC1D23', 'DEF4G56'])
  assert.equal(r.pedido!.valor, 6100)
})

test('vale: soma de eixos só da carreta, valor do pedágio da cotação e roteiro da conta 9501', () => {
  const r = montarVale(d, m, 'Pedro')
  assert.equal(r.faltas.length, 0)
  const p = r.pedido!.pedido as Record<string, unknown>
  assert.equal(p.cnpjFilial, '69115969000104')
  assert.equal(p.carretaNumeroEixos, 3)
  assert.equal(r.pedido!.valor, 320.5)
  assert.deepEqual(p.roteiro, { roteiroCodigo: 148993, percursoCodigo: 4 })
})

test('vale sem roteiro e sem pedágio falta os dois', () => {
  const r = montarVale({ ...d, cotacao: { ...d.cotacao, pedagio: null } } as DetalheOperacao, ENTRADAS_VAZIAS, 'Pedro')
  assert.deepEqual(r.faltas.map((x) => x.id).sort(), ['rota', 'valor'])
})

test('503 vira aviso de integração desligada; outro erro mantém o texto', () => {
  assert.equal(interpretarRecusa(503, 'Integração Repom desligada').desligada, true)
  assert.equal(interpretarRecusa(422, 'Valor acima do máximo').desligada, false)
})
