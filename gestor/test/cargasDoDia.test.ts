import assert from 'node:assert/strict'
import { test } from 'node:test'
import { agendaCargas, avisosQueValem, avisosSemRepetir, contarFases, diaAgenda, type CargaDia } from '../src/lib/cargasDoDia.ts'

const agora = new Date(2026, 11, 22, 10, 0).getTime()
const em = (d: number, h: number) => new Date(2026, 11, d, h, 0).toISOString()
const carga = (id: string, coluna: string, extra: Partial<CargaDia> = {}) => ({ id, status: 'x', cliente: id, origem: 'A', destino: 'B', pos: { coluna } as CargaDia['pos'], pendencia: null, coleta_prevista: null, entrega_prevista: null, desde: '', ...extra }) as CargaDia

test('cada carga conta em um ponto só da esteira', () => {
  const f = contarFases([carga('1', 'para_assumir'), carga('2', 'alocado'), carga('3', 'trava_saida'), carga('4', 'transito'), carga('5', 'aguardando_canhoto'), carga('6', 'trava_baixa')])
  assert.deepEqual(f.map((x) => x.n), [1, 1, 1, 0, 1, 2])
})

test('agenda: atrasada primeiro, sem coleta de quem já coletou e sem entrega de quem já entregou', () => {
  const a = agendaCargas([
    carga('1', 'transito', { coleta_prevista: em(21, 8), entrega_prevista: em(22, 18) }),
    carga('2', 'trava_saida', { coleta_prevista: em(22, 8), entrega_prevista: em(23, 8) }),
    carga('3', 'aguardando_canhoto', { entrega_prevista: em(22, 9) }),
    carga('4', 'alocado', { coleta_prevista: em(28, 8) }),
  ], agora)
  assert.deepEqual(a.map((x) => [x.id, x.tipo, x.atrasada]), [['2', 'coleta', true], ['1', 'entrega', false], ['2', 'entrega', false]])
  assert.equal(diaAgenda(em(22, 23), agora), 'Hoje')
  assert.equal(diaAgenda(em(23, 1), agora), 'Amanhã')
  assert.equal(diaAgenda(em(21, 23), agora), 'Atrasadas')
})

test('aviso de carga terminada some; o de carga já listada não repete', () => {
  const av = (id: string, referencia_id: string | null) => ({ id, referencia_id, tipo: 'x', conteudo: null, criado_em: '' })
  const l = [av('a', 'op1'), av('b', 'op2'), av('c', null)]
  assert.deepEqual(avisosQueValem(l, new Map([['op1', 'finalizada'], ['op2', 'em_transito']])).map((x) => x.id), ['b', 'c'])
  assert.deepEqual(avisosSemRepetir(l, new Set(['op2'])).map((x) => x.id), ['a', 'c'])
})
