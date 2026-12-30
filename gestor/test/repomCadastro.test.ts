// node --test gestor/test/repomCadastro.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { montarContratadoRepom, montarMotoristaRepom, montarVeiculoRepom, situacaoDaConsulta } from '../src/lib/repomCadastro.ts'

const pf = { nome: 'João da Silva', cpf: '123.456.789-09', cnh_numero_registro: '01234567890', data_nascimento: '1980-05-17', genero: 'M', rg_numero: '1234567', rg_orgao_emissor: 'SSP', rg_uf: 'SP', numero_dependentes: 2, celular: '(11) 95397-7966', cep: '01001-000', logradouro: 'Praça da Sé', numero_endereco: '10', rntrc_numero: '56802388' }

test('contratado PF: pede NIT e RG; completo monta o corpo do guia', () => {
  assert.ok(montarContratadoRepom(pf).faltas.some((f) => /NIT/.test(f)))
  const m = montarContratadoRepom(pf, { nit: '123.45678.90-1', bairro: 'Sé' })
  assert.deepEqual(m.faltas, [])
  const c = m.corpo as Record<string, any>
  assert.equal(c.HiredType, 'Person'); assert.equal(c.BrazilianSettings.HiredPessoaFisica.INSS, 12345678901); assert.equal(c.HiredPersonalInformation.LegalDependents, 2)
  assert.deepEqual(c.Phones, [{ AreaCode: 11, Number: 953977966, Preferential: true, TypeId: 'Cell' }]); assert.equal(c.Address.ZipCode, 1001000)
})
test('contratado PJ: precisa do Simples e não pede nascimento nem NIT', () => {
  const pj = { nome: 'Transportes Ltda', cnpj: '11.222.333/0001-81', rntrc_numero: '12345678', celular: '1133334444' }
  assert.deepEqual(montarContratadoRepom(pj).faltas, ['Se é optante pelo Simples Nacional.'])
  const c = montarContratadoRepom({ ...pj, optante_simples_nacional: true }).corpo as Record<string, any>
  assert.equal(c.HiredType, 'Company'); assert.equal(c.BrazilianSettings.HiredPessoaJuridica.OptanteSimplesNacional, true)
})
test('motorista: CNH, nascimento, gênero e telefone obrigatórios', () => {
  assert.equal(montarMotoristaRepom(pf).faltas.length, 0)
  assert.deepEqual(montarMotoristaRepom({ nome: 'A', cpf: '12345678909' }).faltas.length, 4)
  assert.equal((montarMotoristaRepom({ ...pf, genero: 'F' }).corpo as any).DriverPersonalInformation.Gender, 'Female')
})
test('veículo: eixos viram AxleNN e o dono vai junto; implemento ≠ tração', () => {
  const dono = { nome: 'João da Silva', cpf: '12345678909', rntrc_numero: '56802388' }
  const m = montarVeiculoRepom({ placa: 'abc-1d23', quantidade_eixos: 3 }, dono, false)
  assert.deepEqual(m.faltas, []); assert.equal((m.corpo as any).VehicleAxles, 'Axle03'); assert.equal((m.corpo as any).VehicleClassification, 'Traction')
  assert.equal((montarVeiculoRepom({ placa: 'DEF4G56', quantidade_eixos: 3 }, dono, true).corpo as any).VehicleClassification, 'Implement')
  assert.equal(montarVeiculoRepom({ placa: 'ABC1D23', quantidade_eixos: null }, dono, false).faltas.length, 1)
})
test('consulta: 404 = não cadastrado; Locked = bloqueado; falha de rede não vira "não cadastrado"', () => {
  assert.equal(situacaoDaConsulta({ ok: false, status: 404 }).situacao, 'nao_cadastrado')
  assert.deepEqual(situacaoDaConsulta({ ok: true, dados: { Result: { Locked: true, LockedReason: 'ANTT' } } }), { situacao: 'bloqueado', motivo: 'ANTT' })
  assert.equal(situacaoDaConsulta({ ok: true, dados: { Result: { Locked: false, NationalId: 1 } } }).situacao, 'cadastrado')
  assert.equal(situacaoDaConsulta({ ok: false, status: 500, erro: 'x' }).situacao, 'erro')
  assert.equal(situacaoDaConsulta({ ok: true, dados: {} }).situacao, 'nao_cadastrado')
})
