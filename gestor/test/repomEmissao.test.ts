// node --test gestor/test/repomEmissao.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { configImpostosDe, RESOLVIDO_VAZIO, interpretarRecusa, lancadoPorFora, montarContrato, montarVale, serieNumeroDaChave, tipoCargaAntt, type ResolvidoRepom } from '../src/lib/repomEmissao.ts'
import type { DetalheOperacao } from '../src/lib/operacaoDetalhe.ts'

const chave = '35261269115969000104570010000012341000012343'
const d = {
  operacao: { id: 'op-1', sequencia: 412, peso_bruto: 24500, valor_declarado_nfe: 90000, ncm: '3923', entrega_prevista: '2026-12-30T12:00:00Z' },
  cotacao: { pedagio: 320.5, tipo_carga: 'Carga geral', ncms_produtos: ['3923'], nf_chave_acesso: chave, rota_descricao: 'SP → RJ', cidade_origem: 'SP', cidade_destino: 'RJ' },
  cliente: { cnpj: '11222333000181', razao_social: 'Cliente Ltda' },
  veiculo: { placa: 'ABC1D23', quantidade_eixos: 3 },
  reboques: [{ placa: 'DEF4G56', quantidade_eixos: 3 }],
  motorista: { nome: 'João da Silva', cpf: '123.456.789-09' },
  titular: { nome: 'João da Silva', cpf: '12345678909', cnpj: null },
  condicao: { valor_total_contrato: 6100, valor_adiantamento: 1830 },
  documentos: [{ tipo: 'cte', chave_acesso: chave, numero_documento: '1234' }],
  empresa: { cnpj: '69.115.969/0001-04' },
} as unknown as DetalheOperacao
const m: ResolvidoRepom = { frete: { roteiro: 148993, percurso: 4, filial: '1' }, vale: { roteiro: 148993, percurso: 4 } }

test('sem a resposta da Repom o contrato não monta e diz de onde puxar', () => {
  const r = montarContrato(d, RESOLVIDO_VAZIO, new Date(), { impostos: REPOM })
  assert.equal(r.pedido, null)
  assert.deepEqual(r.faltas.map((x) => x.id), ['rota'])
  assert.equal(r.faltas[0]!.onde, 'repom')
})

test('filial que falta no Vault aparece com a mensagem exata do servidor', () => {
  const r = montarContrato(d, { frete: { erro: 'Falta o código da filial da RBR na Repom (segredo REPOM_FRETE_FILIAL no Vault).' }, vale: null }, new Date(), { impostos: REPOM })
  assert.match(r.faltas[0]!.texto, /REPOM_FRETE_FILIAL/)
})

test('tipo de carga ANTT e série/número saem da cotação e da chave, sem digitar', () => {
  assert.equal(tipoCargaAntt('Carga Geral'), 5)
  assert.equal(tipoCargaAntt('Carga geral'), 5)
  assert.equal(tipoCargaAntt('xyz'), null)
  assert.deepEqual(serieNumeroDaChave(chave), { serie: '1', numero: '1234' })
})

test('contrato completo: viagem digital, adiantamento limitado ao frete, CT-e e NF-e', () => {
  const r = montarContrato(d, m, new Date('2026-12-21T12:00:00Z'), { impostos: REPOM })
  assert.equal(r.faltas.length, 0)
  const c = r.pedido!.contrato as Record<string, unknown> & { documentos: unknown[]; placas: string[] }
  assert.equal(c.cardNumber, 0)
  assert.equal(c.advanceMoneyValue, 1830)
  assert.equal(c.documentos.length, 2)
  assert.equal(c.anttCodeType, 5)
  assert.equal(c.branchCode, '1')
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
  const r = montarVale({ ...d, cotacao: { ...d.cotacao, pedagio: null } } as DetalheOperacao, RESOLVIDO_VAZIO, 'Pedro')
  assert.deepEqual(r.faltas.map((x) => x.id).sort(), ['rota', 'valor'])
})

test('503 vira aviso de integração desligada; outro erro mantém o texto', () => {
  assert.equal(interpretarRecusa(503, 'Integração Repom desligada').desligada, true)
  assert.equal(interpretarRecusa(422, 'Valor acima do máximo').desligada, false)
})

test('CIOT lançado fora da Repom conta como emitido; cancelado, de outro veículo ou número incompleto não conta', () => {
  const nada = { ciot: null, vpo: null }
  assert.deepEqual(lancadoPorFora({ ciot: '100000000001', ciot_status: 'emitido', vpo_idvpo: '123' }, nada), { ciot: true, vpo: true })
  for (const l of [{ ciot: '100000000001', ciot_status: 'cancelado' }, { ciot: '100000000001', ciot_status: 'refazer_troca_veiculo' }, { ciot: '123' }, null]) assert.deepEqual(lancadoPorFora(l, nada), { ciot: false, vpo: false })
})

// ---------- revisão 30/12: faixa, CPF/CNH reais, prévia na tela, avisos de cadastro ----------
import { avisosCadastroRepom, cpfMascarado, dadosDeDetalhe, linhasCiotRepom, linhasValeRepom, previaParaTela } from '../src/lib/repomEmissao.ts'

test('404 "não há contrato/vale" prova a trava liberada; 500, 403, rede e 404 de função ausente não provam', () => {
  assert.equal(interpretarRecusa(404, 'Não há contrato Repom para esta operação.').liberada, true)
  assert.equal(interpretarRecusa(404, 'Não há vale-pedágio Repom para esta operação.').liberada, true)
  for (const [s, e] of [[500, 'Erro interno'], [403, 'Sem permissão'], [null, 'Não consegui falar com o servidor'], [404, 'Requested function was not found'], [503, 'Integração Repom desligada']] as const) assert.equal(interpretarRecusa(s, e).liberada, false)
  assert.equal(interpretarRecusa(503, 'x').desligada, true)
})

test('CPF aparece mascarado; sem CPF ou sem CNH a tabela diz que falta, em vez de "conferido"', () => {
  assert.equal(cpfMascarado('123.456.789-09'), '***.456.789-**')
  assert.equal(cpfMascarado('123'), null)
  const t = dadosDeDetalhe(d)
  assert.match(linhasCiotRepom(t, m).find((l) => l.dado === 'Motorista')!.valor, /CPF \*\*\*\.456\.789-\*\*/)
  assert.match(linhasCiotRepom(t, m).find((l) => l.dado === 'Motorista')!.valor, /sem CNH no cadastro/)
  const semCpf = { ...t, motorista: { nome: 'João', cpf: null, cnh: '123' } }
  assert.match(linhasCiotRepom(semCpf, m).find((l) => l.dado === 'Motorista')!.valor, /sem CPF no cadastro · CNH cadastrada/)
  assert.doesNotMatch(linhasValeRepom(t, m, 10).find((l) => l.dado === 'Motorista')!.valor, /informado|12345678909/)
  assert.doesNotMatch(JSON.stringify(linhasCiotRepom(t, m)), /123\.456\.789-09|12345678909/)
})

test('prévia do CIOT na tela mostra nome, placas e cidades; a do vale fica como veio; o original não muda', () => {
  const t = { ...dadosDeDetalhe(d), rota: { origem: 'São Paulo/SP', destino: 'Rio de Janeiro/RJ', distanciaKm: 430, ibgeOrigem: null, ibgeDestino: null } }
  const servidor = { valor: 6100, motorista: '*******8909', placa: 'ABC1D23+DEF4G56', carreta: null, rota: 'Roteiro 148993 / percurso 4', eixos: 0 }
  const tela = previaParaTela('ciot', servidor, t)
  assert.equal(tela.motorista, 'João da Silva')
  assert.equal(tela.placa, 'ABC1D23 + DEF4G56')
  assert.equal(tela.rota, 'São Paulo/SP → Rio de Janeiro/RJ')
  assert.equal(servidor.motorista, '*******8909')
  assert.deepEqual(previaParaTela('vpo', servidor, t), servidor)
})

test('cadastro que a Repom pede para cadastrar vira aviso (não trava); o que o contrato já cobra não repete', () => {
  const av = avisosCadastroRepom(d)
  assert.ok(av.some((x) => /RG/.test(x)) && av.some((x) => /dependentes/.test(x)) && av.some((x) => /Endereco/i.test(x)))
  assert.ok(!av.some((x) => /CPF do motorista|NCM|Placa do veiculo|Tipo de carga/.test(x)))
  const r = montarContrato(d, m, new Date(), { impostos: REPOM })
  assert.equal(r.faltas.length, 0)
  assert.ok(r.pedido && r.avisos && r.avisos.length > 0)
  assert.equal(montarVale(d, m, 'Pedro').avisos, undefined)
})

test('NCM só na NF-e (OP-0360): o contrato usa o NCM já resolvido pelo Fiscal em vez de acusar falta', () => {
  const semNcm = { ...d, operacao: { ...d.operacao, ncm: null }, cotacao: { ...d.cotacao, ncms_produtos: [] } } as unknown as DetalheOperacao
  assert.ok(montarContrato(semNcm, m, new Date(), { impostos: REPOM }).faltas.some((x) => x.id === 'ncm'))
  const r = montarContrato(semNcm, m, new Date(), { ncm: '94069090', impostos: REPOM })
  assert.equal(r.faltas.length, 0)
  assert.equal((r.pedido!.contrato as { ncm: string }).ncm, '94069090')
  assert.equal(dadosDeDetalhe(semNcm, '94069090').carga.ncm, '94069090')
})

test('contrato leva IBGE de origem e destino e a distância da cotação (a Repom recusou sem IBGE no QA, erro 725)', () => {
  const com = { ...d, cotacao: { ...d.cotacao, ibge_origem: '3550308', ibge_destino: '3304557', distancia_km: 430 } } as unknown as DetalheOperacao
  const c = montarContrato(com, m, new Date(), { impostos: REPOM }).pedido!.contrato as Record<string, unknown>
  assert.equal(c.ibgeOrigem, '3550308'); assert.equal(c.ibgeDestino, '3304557'); assert.equal(c.distanciaKm, 430)
  assert.equal('ibgeOrigem' in (montarContrato(d, m, new Date(), { impostos: REPOM }).pedido!.contrato as object), false)
})

const REPOM = { modo: 'repom' as const }
const RBR = { modo: 'rbr' as const, irrf: 0, sest: 0, senat: 0 }
test('impostos do CIOT: sem configuração trava; repom não manda nada; rbr manda os quatro com o INSS da retenção', () => {
  const pf = { ...d, condicao: { ...d.condicao, retencao_calculada_em: '2026-12-20T10:00:00Z', retencao_aplica: true, inss_retido: 321.5 } } as unknown as DetalheOperacao
  const sem = montarContrato(pf, m)
  assert.ok(sem.faltas.some((x) => x.id === 'impostos') && !sem.pedido)
  const rep = montarContrato(pf, m, new Date(), { impostos: REPOM })
  assert.equal(rep.faltas.length, 0)
  assert.equal((rep.pedido!.contrato as Record<string, unknown>).impostos, undefined)
  const rbr = montarContrato(pf, m, new Date(), { impostos: RBR })
  assert.equal(rbr.faltas.length, 0)
  const imp = (rbr.pedido!.contrato as { impostos: { tipo: string; valor: number }[] }).impostos
  assert.deepEqual(imp.map((x) => x.tipo), ['IRRF', 'SEST', 'SENAT', 'INSS'])
  assert.equal(imp[3].valor, 321.5)
  const nao = montarContrato({ ...pf, condicao: { ...pf.condicao, retencao_calculada_em: null } } as unknown as DetalheOperacao, m, new Date(), { impostos: RBR })
  assert.ok(nao.faltas.some((x) => x.id === 'inss'))
})

test('prazo para cancelar: CIOT 24 h, vale 72 h, vence depois e some sem data', async () => {
  const { prazoCancelamento } = await import('../src/lib/repomEmissao.ts')
  const desde = '2026-12-20T10:00:00Z'
  assert.equal(prazoCancelamento('ciot', desde, new Date('2026-12-21T09:00:00Z'))!.vencido, false)
  assert.equal(prazoCancelamento('ciot', desde, new Date('2026-12-21T11:00:00Z'))!.vencido, true)
  assert.equal(prazoCancelamento('vpo', desde, new Date('2026-12-22T11:00:00Z'))!.vencido, false)
  assert.equal(prazoCancelamento('vpo', desde)!.horas, 72)
  assert.equal(prazoCancelamento('ciot', null), null)
})

test('modo rbr: IRRF, SEST ou SENAT sem valor informado travam e dizem qual falta; zero só quando informado', () => {
  const pf = { ...d, condicao: { ...d.condicao, retencao_calculada_em: '2026-12-20T10:00:00Z', retencao_aplica: true, inss_retido: 100 } } as unknown as DetalheOperacao
  const r = montarContrato(pf, m, new Date(), { impostos: { modo: 'rbr', irrf: 0 } })
  assert.ok(!r.pedido)
  assert.deepEqual(r.faltas.map((x) => x.id).sort(), ['imposto_senat', 'imposto_sest'])
  assert.deepEqual(configImpostosDe({ modo: 'rbr', irrf: '', sest: null, senat: -1 }), { modo: 'rbr', irrf: undefined, sest: undefined, senat: undefined })
  assert.equal(montarContrato(pf, m, new Date(), { impostos: { modo: 'rbr', irrf: 0, sest: 5, senat: 2 } }).faltas.length, 0)
})
