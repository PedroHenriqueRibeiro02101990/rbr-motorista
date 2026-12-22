import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buscarCandidatos, montarCandidatos, type PessoaAloc, type VeiculoAloc } from '../src/lib/alocacao.ts'

const hoje = '2026-12-22'
const ok = { aprovacao_status: 'aprovado', rntrc_status: 'ativo' }
const v = (id: string, titular_id: string, x: Partial<VeiculoAloc> = {}): VeiculoAloc => ({ id, placa: `PLA${id}`, titular_id, tipo_veiculo: 'Truck', e_reboque: false, ...ok, tara_kg: 8000, capacidade_carga: 14000, crlv_exercicio: 2026, ...x })
const p = (id: string, x: Partial<PessoaAloc> = {}): PessoaAloc => ({ id, nome: `Nome ${id}`, papel: 'titular_motorista', ...ok, cnh_validade: '2029-01-01', cpf: '1', data_nascimento: '1980-01-01', pix: 'x', ...x })
const base = { ocupados: new Set<string>(), viagens: [], carga: { cidadeOrigem: 'Itu', ufOrigem: 'SP', cidadeDestino: 'Betim' }, hoje }

test('sem pendência primeiro; quem já fez a rota passa na frente', () => {
  const r = montarCandidatos({ ...base, veiculos: [v('1', 'a'), v('2', 'b'), v('3', 'c')], pessoas: [p('a', { pix: null }), p('b'), p('c')], viagens: [{ veiculo_id: '3', pessoa_alocada_id: 'c', created_at: '2026-11-01', carretas: [], cidade_origem: 'ITU', cidade_destino: 'Betim' }] })
  assert.deepEqual(r.map((x) => x.pessoa.id), ['c', 'b', 'a'])
  assert.equal(r[0].mesmaRota, true)
  assert.deepEqual(r[2].faltas, ['PIX do motorista'])
})
test('cavalo já vem com a última carreta usada; sem histórico, com a única do dono; ocupada não é sugerida', () => {
  const veiculos = [v('1', 'a', { tipo_veiculo: 'CAVALO' }), v('r1', 'a', { e_reboque: true }), v('r2', 'z', { e_reboque: true })]
  const viagens = [{ veiculo_id: '1', pessoa_alocada_id: 'a', created_at: '2026-11-01', carretas: ['r2'] }]
  assert.equal(montarCandidatos({ ...base, veiculos, pessoas: [p('a')], viagens })[0].carretaSugerida, 'r2')
  assert.equal(montarCandidatos({ ...base, veiculos, pessoas: [p('a')] })[0].carretaSugerida, 'r1')
  assert.equal(montarCandidatos({ ...base, veiculos, pessoas: [p('a')], ocupados: new Set(['r1']) })[0].carretaSugerida, null)
})
test('condutor aparece com o veículo do dono; em outra carga e peso acima da capacidade viram pendência', () => {
  const r = montarCandidatos({ ...base, carga: { peso: 20000 }, veiculos: [v('1', 'a')], pessoas: [p('a'), p('k', { papel: 'condutor', titular_id: 'a' })], ocupados: new Set(['k']) })
  assert.equal(r.length, 2)
  assert.deepEqual(r.find((x) => x.pessoa.id === 'k')!.faltas, ['em outra carga', 'carga acima da capacidade'])
})
test('busca por nome sem acento, placa e cidade', () => {
  const l = montarCandidatos({ ...base, veiculos: [v('1', 'a', { placa: 'ABC-1D23' }), v('2', 'b')], pessoas: [p('a', { nome: 'João' }), p('b', { cidade: 'Jundiaí' })] })
  assert.equal(buscarCandidatos(l, 'joao').length, 1)
  assert.equal(buscarCandidatos(l, 'abc1d')[0].pessoa.id, 'a')
  assert.equal(buscarCandidatos(l, 'jundiai')[0].pessoa.id, 'b')
})
