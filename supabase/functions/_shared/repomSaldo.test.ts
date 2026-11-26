// node --test supabase/functions/_shared/repomSaldo.test.ts   (sem rede; tudo com mock)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fluxoSaldo, decidirConsulta, decidirSaldoParaEmitir, saldoApi9520, saldoConhecido, manualRecente, interpretarSaldoFrete, CACHE_MS, FORCAR_MIN_MS, type DepsSaldo, type SaldoManual } from './repomSaldo.ts'
import { fluxoVpo, fluxoFrete, hashPrevia, previaDoVale, type DepsFluxo, type EntradaVpo } from './repomFluxos.ts'
import { decidirProducao, limiteEmissaoDia, segundosParaCancelar, mmss, MSG_PRODUCAO_DESLIGADA } from './repomProducao.ts'
import { criarRepomVprClient, type PedidoVale } from './repomVprClient.ts'
import type { RegistroOperacaoRepom, RepositorioOperacaoRepom } from './repomOperacao.ts'
import type { Fetch } from './repomClient.ts'

const AGORA = Date.parse('2026-11-26T15:00:00Z')
const manual = (valor: number, minAtras = 5): SaldoManual => ({ valor, informado_por: 'Pedro Gestor', informado_em: new Date(AGORA - minAtras * 60_000).toISOString() })

function depsSaldo(extra: Partial<DepsSaldo> = {}, chamadas = { api: 0 }): DepsSaldo {
  const man: Record<string, SaldoManual | null> = { '9520': null, '9501': null }
  return {
    ambiente: 'qa', saldoLiberado: true, agora: AGORA,
    ultimaApi: async () => null,
    consultarApi9520: async () => { chamadas.api++; return { estado: 'nao_configurado' } },
    lerManual: async (c) => man[c] ?? null,
    gravarManual: async (c, v) => (man[c] = { valor: v, informado_por: 'Pedro Gestor', informado_em: new Date(AGORA).toISOString() }),
    ...extra,
  }
}

test('trava REPOM_SALDO_LIBERADA ausente: 503 simples e não consulta nada', async () => {
  const c = { api: 0 }
  const s = await fluxoSaldo({ acao: 'consultar' }, depsSaldo({ saldoLiberado: false }, c))
  assert.equal(s.status, 503)
  assert.equal(c.api, 0)
  assert.equal((await fluxoSaldo({ acao: 'registrar_manual', conta: '9501', valor: 10 }, depsSaldo({ saldoLiberado: false }))).status, 503)
})

test('sem saldo na API e sem valor manual: 9520 "ainda não configurado", 9501 "a API não informa"; nunca inventa valor', async () => {
  const s = await fluxoSaldo({ acao: 'consultar' }, depsSaldo())
  const { contas } = s.corpo as { contas: { conta: string; estado: string; saldo: number | null; mensagem: string }[] }
  assert.equal(contas[0].conta, '9520'); assert.equal(contas[0].estado, 'nao_configurado'); assert.equal(contas[0].saldo, null); assert.match(contas[0].mensagem, /ainda não configurado/)
  assert.equal(contas[1].conta, '9501'); assert.equal(contas[1].estado, 'sem_api'); assert.equal(contas[1].saldo, null); assert.match(contas[1].mensagem, /não informa saldo/)
})

test('saldo da API ok (9520) e valor manual (9501), com ambiente e data/hora', async () => {
  const d = depsSaldo({ consultarApi9520: async () => ({ estado: 'ok', saldo: 1234.5, consultado_em: new Date(AGORA).toISOString() }), lerManual: async (c) => (c === '9501' ? manual(800) : null) })
  const s = await fluxoSaldo({ acao: 'consultar' }, d)
  const b = s.corpo as { ambiente: string; emTeste: boolean; cache: boolean; contas: { saldo: number; origem: string; consultado_em: string; moeda: string }[] }
  assert.equal(b.ambiente, 'qa'); assert.equal(b.emTeste, true)
  assert.deepEqual([b.contas[0].saldo, b.contas[0].origem, b.contas[0].moeda], [1234.5, 'api', 'BRL'])
  assert.deepEqual([b.contas[1].saldo, b.contas[1].origem], [800, 'manual'])
  assert.ok(b.contas[0].consultado_em)
})

test('erro da API: mensagem simples, e o valor manual recente (se houver) assume', async () => {
  const e = await fluxoSaldo({ acao: 'consultar' }, depsSaldo({ consultarApi9520: async () => ({ estado: 'erro', mensagem: 'A Repom recusou o login do saldo.' }) }))
  assert.equal((e.corpo as { contas: { estado: string }[] }).contas[0].estado, 'erro')
  const m = await fluxoSaldo({ acao: 'consultar' }, depsSaldo({ consultarApi9520: async () => ({ estado: 'erro', mensagem: 'x' }), lerManual: async (c) => (c === '9520' ? manual(50) : null) }))
  const c0 = (m.corpo as { contas: { saldo: number; origem: string }[] }).contas[0]
  assert.deepEqual([c0.saldo, c0.origem], [50, 'manual'])
})

test('valor manual: grava com validação; valor velho (mais de 24 h) não vale como conhecido', async () => {
  const d = depsSaldo()
  assert.equal((await fluxoSaldo({ acao: 'registrar_manual', conta: '9501', valor: 1500.456 }, d)).status, 200)
  assert.equal((await d.lerManual('9501'))!.valor, 1500.46)
  assert.equal((await fluxoSaldo({ acao: 'registrar_manual', conta: '1234', valor: 1 }, d)).status, 422)
  assert.equal((await fluxoSaldo({ acao: 'registrar_manual', conta: '9501', valor: -1 }, d)).status, 422)
  assert.equal((await fluxoSaldo({ acao: 'registrar_manual', conta: '9501', valor: 'abc' as never }, d)).status, 422)
  assert.equal(manualRecente(manual(1, 60 * 25), AGORA), false)
  assert.equal(manualRecente(manual(1, 60 * 23), AGORA), true)
})

test('cache de 60 s e "forçar" no máximo 1 vez a cada 15 s', async () => {
  assert.deepEqual(decidirConsulta(null, false, AGORA), { usar: 'consultar' })
  assert.deepEqual(decidirConsulta(AGORA - 30_000, false, AGORA), { usar: 'cache' })
  assert.deepEqual(decidirConsulta(AGORA - CACHE_MS - 1, false, AGORA), { usar: 'consultar' })
  assert.deepEqual(decidirConsulta(AGORA - 5_000, true, AGORA), { usar: 'cache', aguarde: true })
  assert.deepEqual(decidirConsulta(AGORA - FORCAR_MIN_MS, true, AGORA), { usar: 'consultar' })
  const c = { api: 0 }
  const d = depsSaldo({ ultimaApi: async () => ({ em: AGORA - 20_000, saldo: 99 }) }, c)
  const s = await fluxoSaldo({ acao: 'consultar' }, d)
  assert.equal(c.api, 0)
  assert.equal((s.corpo as { cache: boolean }).cache, true)
  const f = await fluxoSaldo({ acao: 'consultar', forcar: true }, depsSaldo({ ultimaApi: async () => ({ em: AGORA - 3_000, saldo: 99 }) }, c))
  assert.equal(c.api, 0)
  assert.match((f.corpo as { aguarde: string }).aguarde, /Aguarde/)
})

test('camada da API 9520: não chama enquanto a trava de formato não estiver confirmada; resposta que não sabe ler vira "não configurado"', async () => {
  let n = 0
  const consultar = async () => { n++; return { ok: true, http: 200, dados: { qualquer: 1 } } }
  assert.deepEqual(await saldoApi9520({ confirmada: false, consultar, agora: AGORA }), { estado: 'nao_configurado' })
  assert.equal(n, 0)
  assert.equal(interpretarSaldoFrete({ Result: { x: 1 } }), null) // nunca adivinha campo
  assert.deepEqual(await saldoApi9520({ confirmada: true, consultar, agora: AGORA }), { estado: 'nao_configurado' })
  const ok = await saldoApi9520({ confirmada: true, consultar, interpretar: () => 10.005, agora: AGORA })
  assert.equal(ok.estado, 'ok')
  const r401 = await saldoApi9520({ confirmada: true, consultar: async () => ({ ok: false, http: 401, erro: 'x' }), agora: AGORA })
  assert.ok(r401.estado === 'erro' && /login financeiro/.test(r401.mensagem))
})

test('bloqueio por saldo: menor que o valor bloqueia com "faltam R$"; desconhecido pede confirmação; suficiente libera', () => {
  const b = decidirSaldoParaEmitir('9501', 100, { saldo: 40, origem: 'manual' })
  assert.equal(b.acao, 'bloquear')
  assert.ok(b.acao === 'bloquear' && /Saldo insuficiente na conta 9501: faltam R\$\s60,00\./.test(b.mensagem))
  assert.equal(decidirSaldoParaEmitir('9501', 100, { saldo: 100, origem: 'api' }).acao, 'liberar')
  assert.equal(decidirSaldoParaEmitir('9501', 100, { saldo: null, origem: null }).acao, 'confirmar')
  // saldo conhecido: API recente x manual recente; velho não conta
  assert.deepEqual(saldoConhecido({ api: { em: AGORA - 60_000, saldo: 10 }, manual: null, agora: AGORA }), { saldo: 10, origem: 'api' })
  assert.deepEqual(saldoConhecido({ api: { em: AGORA - 11 * 60_000, saldo: 10 }, manual: null, agora: AGORA }), { saldo: null, origem: null })
  assert.deepEqual(saldoConhecido({ api: { em: AGORA - 600_000, saldo: 10 }, manual: manual(77, 1), agora: AGORA }), { saldo: 77, origem: 'manual' })
})

// ---------- integração com a emissão (mock) ----------
const OP = '11111111-1111-1111-1111-111111111111'
const pedido: Omit<PedidoVale, 'processoCodigoCliente'> = { placa: 'ABC1D23', numeroEixos: 2, carretaPlaca: 'DEF4G56', carretaNumeroEixos: 4, nomeTransportador: 'Transportadora Teste', documentoTransportador: '00000000000100', nomeMotorista: 'Motorista Teste', documentoMotorista: '00000000000', cnpjFilial: '00000000000100', usuarioEmissao: 'Usuario Teste', roteiro: { roteiroCodigo: 140476, percursoCodigo: 334 } }
function repoMem() {
  const linhas: RegistroOperacaoRepom[] = []
  const repo: RepositorioOperacaoRepom = {
    async buscar(o, t, a) { return linhas.find((x) => x.operacao_id === o && x.tipo === t && x.ambiente === a) ?? null },
    async criar(r) { const x = { ...r, id: 'id' + (linhas.length + 1), criado_em: 'x', atualizado_em: 'x' } as RegistroOperacaoRepom; linhas.push(x); return x },
    async atualizar(id, p) { const x = linhas.find((y) => y.id === id)!; Object.assign(x, p); return x },
  }
  return { linhas, repo }
}
const valeOk = { result: { status: true }, statusCarga: 'Carregado', viagemAtiva: true, codigoViagem: 10164586, codigoViagemRepom: 100, idvpoAntt: ['53281139708594652971'], valor: 50.4, tag: '8990', tipoEmissao: 'Pedágio Eletrônico', pracas: [] }
function vprMock(tagApta = true) {
  const urls: string[] = []
  const fetchFn: Fetch = async (url) => {
    urls.push(url)
    const corpo = url.endsWith('/api/Token') ? { authenticated: true, accessToken: 't', expiration: '2030-01-01 00:00:00' } : url.includes('/tags/placa') ? [{ nomeTag: 'Tag Edenred', numeroTag: '1', codigoStatusTag: tagApta ? 1 : 5, statusTag: tagApta ? 'Ativa' : 'Não Localizado', apto: tagApta ? 'Sim' : 'Não' }] : url.includes('connect/token') ? { access_token: 'r', expires_in: 3600 } : valeOk
    return { ok: true, status: 200, json: async () => corpo }
  }
  const vpr = criarRepomVprClient({ ambiente: 'qa', roteirizacaoLogin: 'a', roteirizacaoSenha: 'b', valePedagioLogin: 'c', valePedagioSenha: 'd' }, fetchFn)
  return { vpr, urls }
}
async function emitir(valor: number, extra: Record<string, unknown> = {}): Promise<EntradaVpo> {
  const previa = previaDoVale({ ...pedido, processoCodigoCliente: 'PREVIA' }, valor, 'SP-RJ')
  return { acao: 'emitir', operacao_id: OP, pedido, valor, rota_descricao: 'SP-RJ', confirmacao: { nome: 'Pedro Gestor', em: new Date(AGORA - 60_000).toISOString(), previa_hash: await hashPrevia(previa), ...extra } }
}
const dFluxo = (repo: RepositorioOperacaoRepom, extra: Partial<DepsFluxo> = {}): DepsFluxo => ({ repo, ambiente: 'qa', apiLiberada: true, valorMaximo: 3000, antesDeChamar: async () => null, agora: AGORA, ...extra })

test('emitir vale com saldo menor: bloqueia (422), não chama a Repom e audita', async () => {
  const { repo, linhas } = repoMem(); const m = vprMock(); const aud: string[] = []
  const s = await fluxoVpo(await emitir(50.4), m.vpr, dFluxo(repo, { saldoParaEmitir: async () => ({ saldo: 10, origem: 'manual' }), auditar: async (e) => { aud.push(e) } }))
  assert.equal(s.status, 422)
  assert.match(String(s.corpo.erro), /Saldo insuficiente na conta 9501: faltam R\$\s40,40/)
  assert.equal(m.urls.length, 0); assert.equal(linhas.length, 0); assert.deepEqual(aud, ['repom_emissao_bloqueada_saldo'])
})

test('saldo desconhecido: 409 pedindo confirmação; com confirmação explícita emite e registra em auditoria', async () => {
  const { repo } = repoMem(); const aud: string[] = []
  const d = dFluxo(repo, { saldoParaEmitir: async () => ({ saldo: null, origem: null }), auditar: async (e) => { aud.push(e) } })
  const m1 = vprMock()
  const s1 = await fluxoVpo(await emitir(50.4), m1.vpr, d)
  assert.equal(s1.status, 409); assert.equal(s1.corpo.precisaConfirmarSaldo, true); assert.equal(m1.urls.length, 0)
  const m2 = vprMock()
  const s2 = await fluxoVpo(await emitir(50.4, { saldo_desconhecido_ok: true }), m2.vpr, d)
  assert.equal(s2.status, 200)
  assert.deepEqual(aud, ['repom_emissao_saldo_desconhecido_confirmada'])
})

test('saldo suficiente emite; sem a dep de saldo (testes antigos) não muda nada', async () => {
  const { repo } = repoMem()
  assert.equal((await fluxoVpo(await emitir(50.4), vprMock().vpr, dFluxo(repo, { saldoParaEmitir: async () => ({ saldo: 500, origem: 'api' }) }))).status, 200)
  const r2 = repoMem()
  assert.equal((await fluxoVpo(await emitir(50.4), vprMock().vpr, dFluxo(r2.repo))).status, 200)
})

// ---------- produção ----------
const prod = (extra: Partial<NonNullable<DepsFluxo['producao']>> = {}) => ({ liberada: true, limite: 1, emitidasHoje: async () => 0, emAndamento: async () => false, ...extra })

test('produção: interruptor desligado bloqueia e não chama a Repom; em QA nada disso pesa', async () => {
  const { repo } = repoMem(); const m = vprMock()
  const s = await fluxoVpo(await emitir(50.4), m.vpr, dFluxo(repo, { ambiente: 'prd', producao: prod({ liberada: false }) }))
  assert.equal(s.status, 503); assert.equal(s.corpo.erro, MSG_PRODUCAO_DESLIGADA)
  assert.ok(!m.urls.some((u) => u.includes('RepomViagem/ValePedagio')))
  assert.equal((await fluxoVpo(await emitir(50.4), vprMock().vpr, dFluxo(repoMem().repo, { producao: prod({ liberada: false }) }))).status, 200) // qa
})

test('produção: limite diário, uma por vez e TAG apta', async () => {
  const mk = (ex: Parameters<typeof prod>[0], tag = true) => fluxoVpo(emitir(50.4) as never, vprMock(tag).vpr, dFluxo(repoMem().repo, { ambiente: 'prd', producao: prod(ex) }))
  const run = async (ex: Parameters<typeof prod>[0], tag = true) => { const e = await emitir(50.4); return fluxoVpo(e, vprMock(tag).vpr, dFluxo(repoMem().repo, { ambiente: 'prd', producao: prod(ex) })) }
  void mk
  assert.equal((await run({ emitidasHoje: async () => 1 })).status, 429)
  assert.equal((await run({ emAndamento: async () => true })).status, 409)
  const tag = await run({}, false)
  assert.equal(tag.status, 422); assert.match(String(tag.corpo.erro), /TAG/)
  assert.equal((await run({})).status, 200) // tudo certo em prd
  assert.equal(limiteEmissaoDia(undefined), 1); assert.equal(limiteEmissaoDia('3'), 3); assert.equal(limiteEmissaoDia('0'), 1)
  assert.equal(decidirProducao({ ambiente: 'prd', liberada: true, tipo: 'frete', emitidasHoje: 1, limite: 1, emAndamento: false }).permitido, false)
})

test('produção: erro da Repom (ex.: 316) não gera nova tentativa sozinha: 1 chamada de emissão por pedido', async () => {
  const { repo } = repoMem(); let emissoes = 0
  const fetchFn: Fetch = async (url) => {
    const corpo = url.endsWith('/api/Token') ? { authenticated: true, accessToken: 't', expiration: '2030-01-01 00:00:00' } : url.includes('/tags/placa') ? [{ nomeTag: 'T', codigoStatusTag: 1, statusTag: 'Ativa', apto: 'Sim' }] : (emissoes++, { result: { status: false, descricao: 'erro', numeroErro: '316' } })
    return { ok: true, status: 200, json: async () => corpo }
  }
  const vpr = criarRepomVprClient({ ambiente: 'qa', roteirizacaoLogin: 'a', roteirizacaoSenha: 'b', valePedagioLogin: 'c', valePedagioSenha: 'd' }, fetchFn)
  const s = await fluxoVpo(await emitir(50.4), vpr, dFluxo(repo, { ambiente: 'prd', producao: prod() }))
  assert.notEqual(s.status, 200)
  assert.equal(emissoes, 1)
})

test('contagem regressiva do cancelamento (15 min)', () => {
  const em = new Date(AGORA).toISOString()
  assert.equal(segundosParaCancelar(em, AGORA), 900)
  assert.equal(mmss(segundosParaCancelar(em, AGORA + 61_000)), '13:59')
  assert.equal(segundosParaCancelar(em, AGORA + 16 * 60_000), 0)
  assert.equal(segundosParaCancelar('lixo', AGORA), 0)
})

test('nenhum segredo vai para o front: a tela de saldo só chama a função e nada de REPOM_ ou senha no código do front', () => {
  const ler = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')
  for (const f of ['../../../gestor/src/components/financeiro/SaldoRepom.tsx', '../../../gestor/src/lib/repomSaldo.ts']) {
    const t = ler(f)
    assert.doesNotMatch(t, /REPOM_[A-Z_]+|password|senha_|Bearer|access_token/i, f)
    if (f.endsWith('repomSaldo.ts')) assert.match(t, /functions\.invoke\('repom-saldo'/)
  }
  const fn = ler('../repom-saldo/index.ts')
  assert.doesNotMatch(fn, /console\.(log|error)\([^)]*(senha|password|token)/i)
})

test('login financeiro separado: só o Relatório (saldo) usa; o resto do Frete continua com o login normal; QA nunca lê REPOM_FRETE_FIN_*', async () => {
  const { criarRepomFreteClient } = await import('./repomFreteClient.ts')
  const { configFreteDoAmbiente } = await import('./repomFreteConfig.ts')
  const auth: string[] = []
  const fetchFn: Fetch = async (url, init) => {
    const h = (init?.headers ?? {}) as Record<string, string>
    if (url.includes('/token') || url.includes('/Token')) return { ok: true, status: 200, json: async () => ({ access_token: 'T_NORMAL', expires_in: 3600 }) }
    auth.push(`${url.includes('Relatorio') ? 'relatorio' : 'frete'}:${h.authorization}`)
    return { ok: true, status: 200, json: async () => ({ Result: {} }) }
  }
  const cfg = { ambiente: 'qa' as const, credenciais: { user: 'u', password: 'p', partner: '00000000000100' }, urlToken: 'https://qa.repom.com.br/Repom.IdentityServer/connect/token', financeiro: { user: 'f', password: 'x', token: 'T_FIN' } }
  const c = criarRepomFreteClient(cfg, fetchFn)
  await c.consultarSaldoCliente('2026-11-26', '2026-11-26')
  await c.tiposDeCarga()
  assert.deepEqual(auth, ['relatorio:Bearer T_FIN', 'frete:Bearer T_NORMAL'])
  const lidos: string[] = []
  await configFreteDoAmbiente('qa', async (n) => (lidos.push(n), null))
  assert.ok(lidos.includes('REPOM_QA_FRETE_FIN_USUARIO') && !lidos.some((n) => n.startsWith('REPOM_FRETE_')))
  const prd: string[] = []
  await configFreteDoAmbiente('prd', async (n) => (prd.push(n), null))
  assert.ok(['REPOM_FRETE_FIN_USUARIO', 'REPOM_FRETE_FIN_SENHA', 'REPOM_FRETE_FIN_TOKEN'].every((n) => prd.includes(n)))
})
