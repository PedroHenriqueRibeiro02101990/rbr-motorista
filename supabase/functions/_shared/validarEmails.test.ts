// node --test supabase/functions/_shared/validarEmails.test.ts   (sem rede; fornecedores falsos; nao gasta cota real do QEV nem da Verifalia)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  diaBrasil, eTimeout, erroSeguro, executarRodada, lerQev, lerVerifalia, MAX_FALHAS, MAX_POR_RODADA, normalizarEmail, resumoDaRodada, urlQev,
  type Dependencias, type Fornecedor, type Resultado,
} from './validarEmails.ts'

/** Fornecedores falsos com cota por dia e respostas roteirizadas; conta cada "chamada" para provar que nada real foi usado. */
function falsos(o: { cota?: Partial<Record<Fornecedor, number>>; disponiveis?: Fornecedor[]; resposta?: (f: Fornecedor, email: string) => Resultado | Error } = {}) {
  const cota: Record<Fornecedor, number> = { qev: o.cota?.qev ?? 95, verifalia: o.cota?.verifalia ?? 24 }
  const chamadas: { f: Fornecedor; email: string }[] = []
  const gravados: { email: string; r: Resultado; f: Fornecedor }[] = []
  let t = 0
  const deps: Dependencias = {
    disponiveis: o.disponiveis ?? ['qev', 'verifalia'],
    reservarCota: async (f) => { if (cota[f] <= 0) return false; cota[f]--; return true },
    devolverCota: async (f) => { cota[f]++ },
    consultar: async (f, email) => {
      chamadas.push({ f, email })
      const r = o.resposta ? o.resposta(f, email) : 'valido'
      if (r instanceof Error) throw r
      return r
    },
    gravar: async (email, r, f) => { gravados.push({ email, r, f }) },
    agora: () => (t += 10),
  }
  return { deps, cota, chamadas, gravados }
}
const lista = (n: number) => Array.from({ length: n }, (_, i) => ({ email: `contato${i}@empresa${i}.com.br` }))

test('normalizarEmail: minuscula, sem espaco; lixo vira null e nao gasta cota', () => {
  assert.equal(normalizarEmail('  Contato@Empresa.COM.br '), 'contato@empresa.com.br')
  assert.equal(normalizarEmail('sem-arroba'), null)
  assert.equal(normalizarEmail('a@b'), null)
  assert.equal(normalizarEmail(''), null)
  assert.equal(normalizarEmail(null), null)
  assert.equal(normalizarEmail('a b@c.com'), null)
})

test('diaBrasil: 23h de Sao Paulo ainda e o mesmo dia; 03h UTC do dia seguinte tambem', () => {
  assert.equal(diaBrasil(new Date('2026-12-23T02:00:00Z')), '2026-12-22')   // 23h em SP
  assert.equal(diaBrasil(new Date('2026-12-23T15:00:00Z')), '2026-12-23')
})

test('lerQev: valid, catch-all, invalid, unknown e recusa', () => {
  assert.equal(lerQev({ success: 'true', result: 'valid', accept_all: 'false' }), 'valido')
  assert.equal(lerQev({ success: 'true', result: 'valid', accept_all: 'true' }), 'catch_all')
  assert.equal(lerQev({ success: 'true', result: 'invalid' }), 'invalido')
  assert.equal(lerQev({ success: 'true', result: 'unknown' }), 'desconhecido')
  assert.throws(() => lerQev({ success: 'false', message: 'Daily limit reached' }), /QEV recusou: Daily limit/)
})

test('lerVerifalia: deliverable, catch-all, risky, undeliverable, sem classificacao; aceita entries em lista ou em {data}', () => {
  assert.equal(lerVerifalia({ entries: [{ classification: 'Deliverable', status: 'Success' }] }), 'valido')
  assert.equal(lerVerifalia({ entries: { data: [{ classification: 'Deliverable', status: 'CatchAll' }] } }), 'catch_all')
  assert.equal(lerVerifalia({ entries: [{ classification: 'Deliverable', status: 'Catch-All' }] }), 'catch_all')
  assert.equal(lerVerifalia({ entries: [{ classification: 'Risky' }] }), 'catch_all')
  assert.equal(lerVerifalia({ entries: [{ classification: 'Undeliverable' }] }), 'invalido')
  assert.equal(lerVerifalia({ entries: [{ classification: 'Unknown' }] }), 'desconhecido')
  assert.throws(() => lerVerifalia({ entries: [] }), /sem classificacao/)
})

test('urlQev codifica o e-mail e leva a chave so na URL da chamada', () => {
  const u = urlQev('a+b@x.com', 'CHAVE123')
  assert.match(u, /^https:\/\/api\.quickemailverification\.com\/v1\/verify\?/)
  assert.ok(u.includes('email=a%2Bb%40x.com'))
})

test('erroSeguro tira chave, senha e e-mail do texto', () => {
  const t = erroSeguro(new Error('falhou https://x/verify?email=a@b.com&apikey=SEGREDOLONGO senha=abc12345 para fulano@empresa.com'), ['abc12345'])
  assert.ok(!t.includes('SEGREDOLONGO') && !t.includes('abc12345') && !t.includes('fulano@empresa.com'))
})

test('eTimeout reconhece timeout e abort', () => {
  assert.equal(eTimeout(new Error('The operation timed out')), true)
  assert.equal(eTimeout(Object.assign(new Error('x'), { name: 'AbortError' })), true)
  assert.equal(eTimeout(new Error('QEV recusou')), false)
})

test('rodada normal: usa so o QEV, grava tudo e para em MAX_POR_RODADA', async () => {
  const { deps, chamadas, gravados, cota } = falsos()
  const r = await executarRodada(lista(50), deps)
  assert.equal(r.verificados, MAX_POR_RODADA)
  assert.equal(chamadas.length, MAX_POR_RODADA)
  assert.ok(chamadas.every((c) => c.f === 'qev'))
  assert.equal(gravados.length, MAX_POR_RODADA)
  assert.equal(cota.qev, 95 - MAX_POR_RODADA)
  assert.equal(cota.verifalia, 24)
})

test('QEV sem cota: cai para a Verifalia; sem nenhuma cota: para sem erro', async () => {
  const a = falsos({ cota: { qev: 0, verifalia: 2 } })
  const ra = await executarRodada(lista(10), a.deps)
  assert.equal(ra.porFornecedor.verifalia, 2)
  assert.equal(ra.verificados, 2)
  assert.equal(ra.semCota, true)
  assert.equal(ra.erros.length, 0)
  assert.ok(!resumoDaRodada(ra).startsWith('erro'))
  const b = falsos({ cota: { qev: 0, verifalia: 0 } })
  const rb = await executarRodada(lista(10), b.deps)
  assert.equal(rb.verificados, 0)
  assert.equal(b.chamadas.length, 0)           // nenhuma chamada real quando nao ha cota
  assert.equal(rb.semCota, true)
})

test('falha do QEV devolve a cota, tenta a Verifalia no mesmo e-mail e nao perde o e-mail', async () => {
  const { deps, cota, gravados } = falsos({ resposta: (f) => (f === 'qev' ? new Error('QEV recusou: erro') : 'invalido') })
  const r = await executarRodada(lista(3), deps)
  assert.equal(r.verificados, 3)
  assert.ok(gravados.every((g) => g.f === 'verifalia' && g.r === 'invalido'))
  assert.equal(cota.qev, 95 - 0)               // todas as reservas do QEV foram devolvidas...
  assert.equal(cota.verifalia, 24 - 3)         // ...e so a Verifalia gastou
})

test('3 falhas seguidas deixam o fornecedor de lado ate o fim da rodada', async () => {
  const { deps, chamadas } = falsos({ resposta: (f) => (f === 'qev' ? new Error('QEV recusou') : 'valido') })
  await executarRodada(lista(10), deps)
  assert.equal(chamadas.filter((c) => c.f === 'qev').length, MAX_FALHAS)
})

test('timeout nao conta como falha (o fornecedor continua sendo tentado)', async () => {
  const { deps, chamadas } = falsos({ resposta: (f) => (f === 'qev' ? new Error('timed out') : 'valido') })
  await executarRodada(lista(6), deps)
  assert.equal(chamadas.filter((c) => c.f === 'qev').length, 6)
})

test('dois fornecedores falhando: encerra sem gastar cota e sem erro de excecao', async () => {
  const { deps, cota } = falsos({ resposta: () => new Error('fora do ar') })
  const r = await executarRodada(lista(20), deps)
  assert.equal(r.verificados, 0)
  assert.equal(cota.qev, 95); assert.equal(cota.verifalia, 24)   // tudo devolvido
  assert.ok(resumoDaRodada(r).startsWith('erro'))
})

test('sem credencial de um fornecedor, ele nao e chamado; e-mail repetido e invalido nao entram', async () => {
  const { deps, chamadas } = falsos({ disponiveis: ['verifalia'] })
  const r = await executarRodada([{ email: 'A@x.com.br' }, { email: 'a@x.com.br' }, { email: 'lixo' }, { email: 'b@y.com.br' }], deps)
  assert.equal(r.verificados, 2)
  assert.ok(chamadas.every((c) => c.f === 'verifalia'))
})

test('orcamento de tempo: para antes de acabar a lista e avisa', async () => {
  const f = falsos()
  const r = await executarRodada(lista(50), f.deps, 35)   // o relogio falso anda 10 por leitura
  assert.equal(r.parouPorTempo, true)
  assert.ok(r.verificados < MAX_POR_RODADA)
})

test('resumoDaRodada: pulada por trava, normal e com erro', () => {
  assert.match(resumoDaRodada({ verificados: 0, porResultado: { valido: 0, catch_all: 0, invalido: 0, desconhecido: 0 }, porFornecedor: { qev: 0, verifalia: 0 }, semCota: false, falhasPorFornecedor: { qev: 0, verifalia: 0 }, erros: [], parouPorTempo: false }, true), /^pulou/)
  assert.match(resumoDaRodada({ verificados: 4, porResultado: { valido: 2, catch_all: 1, invalido: 1, desconhecido: 0 }, porFornecedor: { qev: 4, verifalia: 0 }, semCota: false, falhasPorFornecedor: { qev: 0, verifalia: 0 }, erros: [], parouPorTempo: false }), /^4 verificados \(2 validos/)
})
