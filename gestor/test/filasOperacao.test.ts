// node --test gestor/test/filasOperacao.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { textoLegivel } from '../src/lib/textoEmissor.ts'
import { casaBusca, contarFilas, filasDe, passaFila, type DadosFila } from '../src/lib/filasOperacao.ts'

const base: DadosFila = { id: '1', status: 'aguardando_liberacao_fiscal', pessoaAlocada: true, bloqueioFiscal: false, ehTeste: false, nfes: 2, docsComProblema: 0 }

test('sem motorista: cai só em "Sem motorista"', () => assert.deepEqual(filasDe({ ...base, pessoaAlocada: false, nfes: 0, status: 'alocando_motorista' }), ['sem_motorista']))
test('com motorista e sem NF-e: "Sem nota"', () => assert.deepEqual(filasDe({ ...base, nfes: 0 }), ['sem_nota']))
test('tudo certo e aguardando documentos: "Prontas para o fiscal"', () => assert.deepEqual(filasDe(base), ['prontas_fiscal']))
test('bloqueio fiscal ou documento com problema: "Para revisar", nunca "Prontas"', () => {
  assert.deepEqual(filasDe({ ...base, bloqueioFiscal: true }), ['para_revisar'])
  assert.deepEqual(filasDe({ ...base, docsComProblema: 1 }), ['para_revisar'])
})
test('operação encerrada não aparece em fila nenhuma', () => {
  for (const status of ['cancelada', 'fechada', 'entregue']) assert.deepEqual(filasDe({ ...base, status }), [])
})
test('contadores e "testes ocultos"', () => {
  const lista = [base, { ...base, id: '2', ehTeste: true }, { ...base, id: '3', pessoaAlocada: false, nfes: 0 }]
  assert.deepEqual(contarFilas(lista, false), { para_assumir: 0, devolvidas: 0, sem_motorista: 1, sem_nota: 0, para_revisar: 0, prontas_fiscal: 2 })
  assert.deepEqual(contarFilas(lista, true), { para_assumir: 0, devolvidas: 0, sem_motorista: 1, sem_nota: 0, para_revisar: 0, prontas_fiscal: 1 })
  assert.equal(passaFila({ ...base, ehTeste: true }, null, true), false)
  assert.equal(passaFila(base, 'prontas_fiscal', true), true)
  assert.equal(passaFila(base, 'sem_nota', true), false)
})
test('busca por placa, NF-e, cliente e código', () => {
  const c = { texto: ['Mills Industria', 'Santo André', '965ceb0d'], placas: ['RQW4D58', 'RRD5B39'], nfes: ['148461', '35261069115969000104550010000009991123456783'] }
  assert.equal(casaBusca('rqw-4d58', c), true)
  assert.equal(casaBusca('148461', c), true)
  assert.equal(casaBusca('mills', c), true)
  assert.equal(casaBusca('965ceb', c), true)
  assert.equal(casaBusca('zzz999', c), false)
  assert.equal(casaBusca('14', c), false)
  assert.equal(casaBusca('', c), true)
})

test('esperando assumir fica numa fila só; depois de assumida entra em "Sem motorista"', () => {
  const nova = { ...base, status: 'alocando_motorista', pessoaAlocada: false, nfes: 0 }
  assert.deepEqual(filasDe({ ...nova, paraAssumir: true }), ['para_assumir'])
  assert.deepEqual(filasDe(nova), ['sem_motorista'])
})
test('para assumir e devolvidas pelo fiscal têm fila própria', () => {
  assert.ok(filasDe({ ...base, status: 'aguardando_assumir' }).includes('para_assumir'))
  assert.ok(filasDe({ ...base, status: 'devolvida_pelo_fiscal' }).includes('devolvidas'))
  assert.ok(!filasDe(base).includes('para_assumir'))
})

test('operação finalizada não entra em nenhuma fila (nem no aviso de cargas)', () => {
  const base = { status: 'finalizada', pessoaAlocada: false, bloqueioFiscal: false, ehTeste: false, nfes: 0, docsComProblema: 0 } as unknown as DadosFila
  assert.deepEqual(filasDe(base), [])
})

test('textoLegivel do histórico tira "post focus" e "HTTP 202"', () => {
  assert.equal(textoLegivel('MDFE: resposta post focus'), 'MDFE: resposta do emissor')
  assert.equal(textoLegivel('Focus respondeu HTTP 202'), 'O emissor recebeu o pedido e está processando.')
  assert.equal(textoLegivel('Focus respondeu HTTP 422'), 'O emissor não aceitou o pedido (código 422).')
})

test('seloDaConsulta: usa a consulta real, não a view com CNPJ pontuado', async () => {
  const { seloDaConsulta } = await import('../src/lib/seloProtesto.ts')
  const regra = { validade_dias: 60, custo_centavos: 0, fonte: 'x' }
  const agora = Date.parse('2026-12-30T12:00:00Z')
  const c = (dias: number, tem: boolean) => ({ cnpj: '1', created_at: new Date(agora - dias * 86_400_000).toISOString(), tem_protesto: tem, resultado: null, consultado_por: null }) as never
  assert.equal(seloDaConsulta(null, regra, agora), 'nao_consultado')
  assert.equal(seloDaConsulta(c(10, false), regra, agora), 'nada_consta')
  assert.equal(seloDaConsulta(c(90, false), regra, agora), 'consulta_antiga')
  assert.equal(seloDaConsulta(c(90, true), regra, agora), 'com_protesto')
})
