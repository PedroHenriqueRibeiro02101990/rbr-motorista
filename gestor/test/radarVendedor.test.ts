import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chaveCidade, escalaKm, etapaDe, legivel, motivos, nomeEmpresa, posicaoCidade, proximoPasso, textoPegou, ultimoContato, type EmpresaRadar } from '../src/lib/radarVendedor.ts'

test('cidade: a pessoa digita com acento e o banco recebe como a Receita escreve; cidade pela metade não filtra', () => {
  assert.equal(chaveCidade(' Santo André '), 'SANTO ANDRE')
  assert.equal(chaveCidade("santa bárbara d'oeste"), "SANTA BARBARA D'OESTE")
  assert.equal(chaveCidade('Embu-Guaçu'), 'EMBU-GUACU')
  assert.equal(chaveCidade('Santo'), '')
})
test('nome, cidade e segmento legíveis, sem mexer em quem já está certo', () => {
  assert.equal(nomeEmpresa('INDUSTRIA E COMERCIO DE PLASTICOS JR LTDA'), 'Industria e Comercio de Plasticos JR Ltda')
  assert.equal(nomeEmpresa('ACO-FORTE S/A'), 'Aco-Forte S/A')
  assert.equal(nomeEmpresa('Agro Sul'), 'Agro Sul')
  assert.deepEqual(legivel({ empresa: 'X1', municipio: 'JUNDIAI', segmento: 'papel_embalagens' }), { empresa: 'X1', municipio: 'Jundiaí', segmento: 'Papel e embalagens' })
  assert.deepEqual(legivel({ empresa: 'Zeta', municipio: null }), { empresa: 'Zeta', municipio: null })
})
test('radar: a cidade cai na direção real e na distância do banco', () => {
  assert.deepEqual(posicaoCidade('SAO PAULO', 0), { x: 0, y: 0 })
  const camp = posicaoCidade('CAMPINAS', 82)!, santos = posicaoCidade('SANTOS', 55)!
  assert.ok(camp.x < 0 && camp.y < 0, 'Campinas fica a noroeste'); assert.ok(santos.x > 0 && santos.y > 0, 'Santos fica a sudeste')
  assert.ok(Math.abs(Math.hypot(camp.x, camp.y) - escalaKm(82)) < 1e-9)
  assert.equal(escalaKm(400), 1); assert.equal(posicaoCidade('LONDRINA', 500), null)
})
const base: EmpresaRadar = { cnpj: '1', empresa: 'A', municipio: null, uf: null, km: null, segmento: null, atividade: null, porte: null, gigante: true, nota: 80, veiculo: null, tem_email: true, tem_whatsapp: false, site: true, fora_sp: true, exporta: true, frota_propria: false, vaga_logistica: false, unidades: 3 }
test('motivos: no máximo três, o mais forte primeiro', () => {
  assert.deepEqual(motivos(base), ['Vende para outros estados', 'Exporta', '3 unidades em SP'])
  assert.deepEqual(motivos({ ...base, gigante: false, site: false, fora_sp: false, exporta: false, unidades: 1 }), [])
})
test('etapa e próximo passo de cada situação', () => {
  const agora = new Date(2026, 11, 22, 10)
  assert.equal(etapaDe({ status: 'reservada', tentativas: 0 }), 'comecar'); assert.equal(etapaDe({ status: 'reservada', tentativas: 1 }), 'esperando')
  assert.equal(etapaDe({ status: 'telefone_errado', tentativas: 1 }), 'encerrada'); assert.equal(etapaDe({ status: 'virou_lead', tentativas: 1 }), 'lead')
  assert.equal(proximoPasso({ status: 'ligar_depois', tentativas: 1, retornar_em: new Date(2026, 11, 22, 14, 30).toISOString() }, agora), 'Ligar hoje às 14:30')
  assert.equal(ultimoContato({ ultimo_canal: 'whatsapp', ultimo_em: new Date(2026, 11, 21, 23).toISOString() }, agora), 'WhatsApp ontem')
  assert.equal(ultimoContato({ ultimo_canal: null, ultimo_em: null }, agora), 'Nenhum contato ainda')
})
test('aviso depois de pegar diz tudo o que aconteceu', () => {
  assert.equal(textoPegou({ pegas: 1, ocupadas: 0, limite: false, ia: 0 }), '1 empresa agora é sua.')
  assert.equal(textoPegou({ pegas: 8, ocupadas: 2, limite: true, ia: 5 }), '8 empresas agora são suas. A IA está escrevendo 5 e-mails. 2 já estavam com outra pessoa. Você chegou ao máximo de empresas abertas.')
})
