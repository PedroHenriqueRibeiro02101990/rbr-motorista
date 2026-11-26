// Esteira completa de UMA operação com a Repom, toda com mock (sem rede): VPO emitir/consultar/cancelar; contrato com CIOT e adiantamento zero
// (assíncrono) consultar/cancelar; CIOT para a operação só em produção; MDF-e bloqueado sem IDVPO/CIOT; troca de fornecedor bloqueada depois de emitido.
// A esteira REAL no QA depende de sessão de gestor (as funções exigem login); este teste prova o código do sistema ponta a ponta com a Repom simulada.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type { Fetch } from './repomClient.ts'
import { efeitoCiotRepom, efeitoEmOperacaoCiotVpo, fluxoFrete, fluxoVpo, hashPrevia, previaDoVale, type DepsFluxo } from './repomFluxos.ts'
import { criarRepomVprClient, type PedidoVale } from './repomVprClient.ts'
import { criarRepomFreteClient } from './repomFreteClient.ts'
import { identificadorContratoDe, type RegistroOperacaoRepom, type RepositorioOperacaoRepom } from './repomOperacao.ts'
import { habilitarMdfe, montarContrato, montarPedidoVale, podeTrocarFornecedor, type DadosContratoOperacao } from './fornecedorFiscal.ts'

const OP = '22222222-2222-2222-2222-222222222222'
const AGORA = Date.parse('2026-11-27T12:00:00Z')
const conf = (extra: Record<string, unknown> = {}) => ({ nome: 'Pedro Gestor', em: new Date(AGORA - 60_000).toISOString(), ...extra })

function repoMem() {
  const linhas: RegistroOperacaoRepom[] = []
  const repo: RepositorioOperacaoRepom = {
    async buscar(o, t, a) { return linhas.find((x) => x.operacao_id === o && x.tipo === t && x.ambiente === a) ?? null },
    async criar(r) { const x = { ...r, id: 'id' + (linhas.length + 1), criado_em: 'x', atualizado_em: 'x' } as RegistroOperacaoRepom; linhas.push(x); return x },
    async atualizar(id, p) { const x = linhas.find((y) => y.id === id)!; Object.assign(x, p); return x },
  }
  return { linhas, repo }
}
const deps = (repo: RepositorioOperacaoRepom, extra: Partial<DepsFluxo> = {}): DepsFluxo => ({ repo, ambiente: 'prd', apiLiberada: true, valorMaximo: 5000, antesDeChamar: async () => null, agora: AGORA, saldoParaEmitir: async () => ({ saldo: 100000, origem: 'manual' }), producao: { liberada: true, limite: 1, emitidasHoje: async () => 0, emAndamento: async () => false }, ...extra })

type Chamada = { url: string; init: { method?: string; body?: string } }
function mock(resp: (c: Chamada) => { status: number; corpo: unknown }) {
  const chamadas: Chamada[] = []
  const fetchFn: Fetch = async (url, init) => { const c = { url, init: init ?? {} }; chamadas.push(c); const x = resp(c); return { ok: x.status < 300, status: x.status, json: async () => x.corpo } }
  return { chamadas, fetchFn }
}

const dv = { placa: 'ABC1D23', eixosTracao: 3, carretaPlaca: 'DEF4G56', carretaEixos: 4, transportadorNome: 'Transp Teste', transportadorDoc: '00000000000100', motoristaNome: 'Motorista Teste', motoristaCpf: '00000000000', cnpjFilial: '00000000000100', usuario: 'RBR', roteiro: { roteiroCodigo: 140476, percursoCodigo: 334 } }
const valeJson = { result: { status: true }, statusCarga: 'Carregado', viagemAtiva: true, codigoViagem: 10164586, codigoViagemRepom: 100, idvpoAntt: ['53281139708594652971'], valor: 50.4, tag: '8990', tipoEmissao: 'Pedágio Eletrônico', pracas: [] }

test('VPO: tag apta, prévia, emitir (IDVPO de 20 dígitos grava na operação só em produção), consultar e cancelar', async () => {
  const { repo, linhas } = repoMem()
  const m = mock((c) => {
    if (c.url.endsWith('/api/Token')) return { status: 200, corpo: { authenticated: true, accessToken: 't', expiration: '2030-01-01 00:00:00' } }
    if (c.url.includes('/tags/placa')) return { status: 200, corpo: [{ nomeTag: 'Tag Edenred', numeroTag: '1', codigoStatusTag: 1, statusTag: 'Ativa', apto: 'Sim' }] }
    if (c.url.endsWith('/CancelaViagem')) return { status: 200, corpo: { result: { status: true } } }
    return { status: 200, corpo: valeJson }
  })
  const vpr = criarRepomVprClient({ ambiente: 'prd', roteirizacaoLogin: 'a', roteirizacaoSenha: 'b', valePedagioLogin: 'c', valePedagioSenha: 'd' }, m.fetchFn)
  const pedido = montarPedidoVale(dv).pedido!
  const previa = previaDoVale({ ...pedido, processoCodigoCliente: 'PREVIA' } as PedidoVale, 50.4, 'Roteiro 140476 / percurso 334')
  const e = { acao: 'emitir' as const, operacao_id: OP, pedido, valor: 50.4, rota_descricao: 'Roteiro 140476 / percurso 334', confirmacao: conf({ previa_hash: await hashPrevia(previa) }) }
  const s = await fluxoVpo(e, vpr, deps(repo))
  assert.equal(s.status, 200)
  assert.equal(linhas[0]!.estado, 'emitido')
  assert.equal(linhas[0]!.idvpo, '53281139708594652971')
  assert.equal(linhas[0]!.idvpo!.length, 20)
  assert.deepEqual(efeitoEmOperacaoCiotVpo('emitir', s), { gravar: { vpo_idvpo: '53281139708594652971', vpo_valor: 50.4 } })
  assert.equal((await fluxoVpo({ acao: 'consultar', operacao_id: OP }, vpr, deps(repo))).status, 200)
  const c = await fluxoVpo({ acao: 'cancelar', operacao_id: OP, usuario: 'Pedro Gestor' }, vpr, deps(repo))
  assert.equal(c.status, 200)
  assert.equal(linhas[0]!.estado, 'cancelado')
  assert.deepEqual(efeitoEmOperacaoCiotVpo('cancelar', c), { limpar: true })
})

const DC: DadosContratoOperacao = { operacaoId: OP, prestadorDoc: '16545346091', prestadorPJ: true, routeRouteCode: 123997, routeTraceCode: 4, ncm: '1005', anttCodeType: 5, frete: 3500, pesoKg: 20000, valorCarga: 40000, adiantamento: 0, branchCode: '1',
  cte: { serie: '1', numero: '660', chave: '51220706315338003134550010000660901237179782' }, placas: ['LXL6808'], motoristaCpf: '16545346091', destinatario: { documento: '06315338003134', nome: 'Dest', tipo: 'Company' }, entregaPrevista: '2026-11-30T12:00:00Z' }

test('contrato com CIOT, conta digital e adiantamento zero: assíncrono (OperationKey), um POST só, consulta confirma CIOT 12+4, cancela', async () => {
  const { repo, linhas } = repoMem()
  const m = mock((c) => {
    if (c.url === 'https://exemplo.invalid/token') return { status: 200, corpo: { access_token: 't' } }
    if (c.init.method === 'POST' && /\/Shipping\?x-api-version/.test(c.url)) return { status: 201, corpo: { StatusCode: 201, Message: 'OperationKey: 1c3e55cd-7436-44cc-8222-8e5bb887dd54' } }
    if (c.url.includes('ByOperationKey')) return { status: 200, corpo: { Result: { OperationKey: 'k', Results: [{ ShippingId: 1719781, Identifier: 'X', Status: 'Finished', Errors: [] }] } } }
    if (c.init.method === 'PATCH') return { status: 200, corpo: { StatusCode: 200, Message: 'canceled successfully' } }
    return { status: 200, corpo: { Result: { ShippingId: 1719781, CIOT: '0180003614179105', Status: 'InTransit' } } }
  })
  const frete = criarRepomFreteClient({ ambiente: 'prd', credenciais: { user: 'u', password: 'p', partner: '00000000000100' }, urlToken: 'https://exemplo.invalid/token', urlBase: 'https://exemplo.invalid/Repom.Frete.WebAPI' }, m.fetchFn)
  const contrato = montarContrato(DC).contrato!
  assert.equal(contrato.cardNumber, 0); assert.equal(contrato.advanceMoneyValue, 0)
  const previa = await fluxoFrete({ acao: 'previa_contrato', operacao_id: OP, contrato }, frete, deps(repo))
  const e = { acao: 'emitir_contrato' as const, operacao_id: OP, contrato, valor: 3500, confirmacao: conf({ previa_hash: previa.corpo.previa_hash as string }) }
  assert.equal((await fluxoFrete(e, frete, deps(repo))).status, 200)
  assert.equal(linhas[0]!.estado, 'enviado')
  assert.equal(linhas[0]!.chave_externa, await identificadorContratoDe(OP, 0))
  // repetir o pedido (duplo clique, Identifier repetido) NÃO cria outro contrato
  const posts = () => m.chamadas.filter((c) => c.init.method === 'POST' && /\/Shipping\?x-api-version/.test(c.url)).length
  await fluxoFrete(e, frete, deps(repo, { producao: { liberada: true, limite: 5, emitidasHoje: async () => 0, emAndamento: async () => false } }))
  assert.equal(posts(), 1)
  const c = await fluxoFrete({ acao: 'consultar_contrato', operacao_id: OP }, frete, deps(repo))
  assert.deepEqual(efeitoCiotRepom('consultar_contrato', c), { gravar: { ciot: '018000361417', ciot_verificador: '9105' } })
  const x = await fluxoFrete({ acao: 'cancelar_contrato', operacao_id: OP }, frete, deps(repo))
  assert.equal(x.status, 200)
  assert.deepEqual(efeitoCiotRepom('cancelar_contrato', x), { cancelar: true })
})

test('MDF-e bloqueado sem IDVPO/CIOT e troca de fornecedor bloqueada depois de emitido', () => {
  const base = { cteOk: true, vpoAplicavel: true, vpoOk: false, ciotAplicavel: true, ciotOk: false }
  assert.equal(habilitarMdfe(base, {}).habilitado, false)
  assert.equal(habilitarMdfe(base, { idvpo: '53281139708594652971', ciot: '018000361417' }).habilitado, true)
  assert.equal(podeTrocarFornecedor({ emitido: true, atualId: 'repom_9501', novoId: 'nspedagio' }).pode, false)
})

test('nenhum segredo no front: telas, lib e modal novos não citam segredo, senha, token nem credencial', () => {
  const ler = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')
  for (const f of ['../../../gestor/src/components/operacao/FornecedoresFiscais.tsx', '../../../gestor/src/components/operacao/ConfirmarEmissaoRepom.tsx', '../../../gestor/src/lib/fornecedoresFiscais.ts']) {
    const t = ler(f)
    assert.doesNotMatch(t, /REPOM_[A-Z_]+/, f)
    assert.doesNotMatch(t, /password|senha_|Bearer |access_token|service_role|SERVICE_ROLE/i, f)
  }
  // o ERP só fala com as funções; nunca com a Repom direto
  assert.doesNotMatch(ler('../../../gestor/src/lib/fornecedoresFiscais.ts'), /repom\.com\.br|fetch\(/)
})
