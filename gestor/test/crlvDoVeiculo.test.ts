import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizarExtracao } from '../../supabase/functions/_shared/extracao-documentos.ts'
import { avisoDeDono, veiculoDoCrlvLido } from '../src/lib/crlvDoVeiculo.ts'

const c = (valor: unknown) => ({ valor, confianca: 'alta', trecho: 'x' })
const carreta = normalizarExtracao('crlv', { placa: c('MLN9A91'), renavam: c('00000000002'), especie_tipo: c('SEMIRREBOQUE'), quantidade_eixos: c(3), pbt: c(25.5), capacidade_carga: c(16.33), nome_proprietario: c('Joao Teste'), cpf_cnpj_proprietario: c('52998224725') }, '2026-12-22')

test('CRLV da carreta preenche o formulário, marca reboque e não inventa a tara', () => {
  const v = veiculoDoCrlvLido('lote-1/carreta.pdf', carreta)!
  assert.equal(v.eReboque, true); assert.equal(v.campos.placa, 'MLN9A91'); assert.equal(v.campos.capacidade_carga, '16330'); assert.equal(v.campos.quantidade_eixos, '3')
  assert.equal('tara_kg' in v.campos, false); assert.equal(v.arquivo, 'cadastro-documentos/lote-1/carreta.pdf')
})
test('avisa quando o dono do CRLV não é o motorista', () => {
  const v = veiculoDoCrlvLido('a/b.pdf', carreta)!
  assert.equal(avisoDeDono(v, '529.982.247-25'), null); assert.match(avisoDeDono(v, '11144477735') ?? '', /dono é Joao Teste/); assert.equal(avisoDeDono(v, null), null)
})
