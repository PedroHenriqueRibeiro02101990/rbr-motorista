import test from 'node:test'
import assert from 'node:assert/strict'
import { avisoColeta, pendenciaDaCarga, situacaoCarga } from '../src/lib/situacaoCarga.ts'
import type { PosicaoOperacao } from '../src/lib/quadros.ts'

const pos = (p: Partial<PosicaoOperacao>): PosicaoOperacao => ({ coluna: 'transito', faltam: [], travado: null, canhoto: false, fiscalConcluidas: 0, toque: null, retomar: false, ...p })

test('cada carga diz onde está e o que falta', () => {
  assert.equal(situacaoCarga(null, null), null)
  assert.equal(situacaoCarga(pos({ coluna: 'sem_motorista' }), null)?.falta, 'Escolher o motorista')
  assert.equal(situacaoCarga(pos({ coluna: 'alocado', faltam: ['Nota do cliente'] }), null)?.falta, 'Falta: Nota do cliente')
  const t = situacaoCarga(pos({ coluna: 'travado', travado: { motivo: 'CT-e com erro', dono: 'Pedro' } }), null)
  assert.deepEqual([t?.onde, t?.tom], ['Travada', 'perigo'])
  assert.match(t!.falta, /com Pedro/)
  assert.equal(situacaoCarga(pos({ coluna: 'aguardando_canhoto' }), {})?.tom, 'agir')
  assert.equal(situacaoCarga(pos({ coluna: 'transito', toque: 'Saiu carregado' }), {})?.falta, 'Saiu carregado')
  assert.equal(situacaoCarga(pos({ coluna: 'finalizada' }), {})?.tom, 'fim')
})

test('aviso de coleta só vale antes de coletar', () => {
  const agora = Date.parse('2026-12-22T12:00:00Z')
  assert.equal(avisoColeta('2026-12-22T10:00:00Z', false, agora), 'atrasada')
  assert.equal(avisoColeta('2026-12-22T20:00:00Z', false, agora), 'hoje')
  assert.equal(avisoColeta('2026-12-25T10:00:00Z', false, agora), null)
  assert.equal(avisoColeta('2026-12-22T10:00:00Z', true, agora), null)
})

test('o Início só cala quando a carga anda sozinha', () => {
  assert.equal(pendenciaDaCarga(pos({ coluna: 'transito', toque: 'Saiu carregado' }), {}), null)
  assert.equal(pendenciaDaCarga(pos({ coluna: 'finalizada' }), {}), null)
  assert.equal(pendenciaDaCarga(pos({ coluna: 'para_assumir' }), null)?.onde, 'operacoes')
  assert.deepEqual(pendenciaDaCarga(pos({ coluna: 'trava_saida', faltam: ['CIOT', 'MDF-e'] }), {}), { texto: 'Emitir: CIOT, MDF-e', onde: 'fiscal', peso: 2 })
  assert.equal(pendenciaDaCarga(pos({ coluna: 'travado', travado: { motivo: 'CT-e com erro', dono: 'Pedro' } }), {})?.onde, 'fiscal')
  assert.equal(pendenciaDaCarga(pos({ coluna: 'aguardando_canhoto' }), {})?.onde, 'operacoes')
})
