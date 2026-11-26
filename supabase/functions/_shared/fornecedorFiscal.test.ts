// node --test supabase/functions/_shared/fornecedorFiscal.test.ts   (sem rede e sem banco)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  aguardarContrato, fornecedorEfetivo, fornecedoresDoTipo, habilitarCiot, habilitarMdfe, habilitarVpo, montarContrato, montarPedidoVale, podeCancelarCiot, podeTrocarFornecedor,
  validarCiot16, validarFornecedorParaTipo, validarIdvpo, validarRegistroManual, type DadosContratoOperacao, type EstadoFiscal, type FornecedorFiscal,
} from './fornecedorFiscal.ts'
import { validarPedidoVale, type PedidoVale } from './repomVprClient.ts'
import { validarContratoFrete } from './repomFreteClient.ts'

const F = (id: string, atende: FornecedorFiscal['atende'], adaptador: FornecedorFiscal['adaptador'], conta: string | null, ativo = true): FornecedorFiscal => ({ id, nome: id, atende, ativo, ambiente: 'ambos', adaptador, conta })
const LISTA = [F('nspedagio', ['vpo'], 'nspedagio', null), F('efrete', ['ciot_frete'], 'efrete', null), F('repom_9501', ['vpo'], 'repom_vpr', '9501'), F('repom_9520', ['ciot_frete'], 'repom_frete', '9520')]

test('cadastro: cada tipo só oferece quem atende; VPO nunca pela 9520 e CIOT nunca pela 9501', () => {
  assert.deepEqual(fornecedoresDoTipo(LISTA, 'vpo').map((f) => f.id), ['nspedagio', 'repom_9501'])
  assert.deepEqual(fornecedoresDoTipo(LISTA, 'ciot_frete').map((f) => f.id), ['efrete', 'repom_9520'])
  assert.match(String(validarFornecedorParaTipo(LISTA[3], 'vpo')), /nunca sai pela conta 9520/)
  assert.match(String(validarFornecedorParaTipo(LISTA[2], 'ciot_frete')), /nunca saem pela conta 9501/)
  // mesmo um cadastro errado (9520 marcada como vpo) é recusado
  assert.notEqual(validarFornecedorParaTipo(F('x', ['vpo'], 'repom_frete', '9520'), 'vpo'), null)
  assert.notEqual(validarFornecedorParaTipo(F('y', ['ciot_frete'], 'repom_vpr', '9501'), 'ciot_frete'), null)
  assert.notEqual(validarFornecedorParaTipo(F('z', ['vpo'], 'nspedagio', null, false), 'vpo'), null) // inativo
})

test('fornecedor efetivo: escolhido > quem já emitiu > padrão global (Repom); fornecedor que não atende é ignorado', () => {
  assert.equal(fornecedorEfetivo({ lista: LISTA, tipo: 'vpo', escolhido: 'nspedagio', padrao: 'repom_9501' })?.id, 'nspedagio')
  assert.equal(fornecedorEfetivo({ lista: LISTA, tipo: 'ciot_frete', emitidoPor: 'efrete', padrao: 'repom_9520' })?.id, 'efrete')
  assert.equal(fornecedorEfetivo({ lista: LISTA, tipo: 'vpo', padrao: 'repom_9501' })?.id, 'repom_9501')
  assert.equal(fornecedorEfetivo({ lista: LISTA, tipo: 'vpo', escolhido: 'repom_9520', padrao: 'repom_9501' })?.id, 'repom_9501') // 9520 não atende vpo
  assert.equal(fornecedorEfetivo({ lista: LISTA, tipo: 'vpo' }), null)
})

test('troca de fornecedor bloqueada depois de emitido (a não ser que cancele)', () => {
  assert.equal(podeTrocarFornecedor({ emitido: true, atualId: 'repom_9501', novoId: 'nspedagio' }).pode, false)
  assert.equal(podeTrocarFornecedor({ emitido: true, atualId: 'repom_9501', novoId: 'repom_9501' }).pode, true)
  assert.equal(podeTrocarFornecedor({ emitido: false, atualId: 'repom_9501', novoId: 'nspedagio' }).pode, true)
})

test('ordem CT-e, VPO, CIOT, MDF-e: cada botão só habilita com o anterior OK; MDF-e bloqueia sem IDVPO/CIOT', () => {
  const base: EstadoFiscal = { cteOk: false, vpoAplicavel: true, vpoOk: false, ciotAplicavel: true, ciotOk: false }
  assert.equal(habilitarVpo(base).habilitado, false)
  assert.equal(habilitarCiot(base).habilitado, false)
  const comCte = { ...base, cteOk: true }
  assert.equal(habilitarVpo(comCte).habilitado, true)
  const c = habilitarCiot(comCte)
  assert.ok(!c.habilitado && /vale-pedágio antes do CIOT/.test(c.motivo))
  assert.equal(habilitarCiot({ ...comCte, vpoOk: true }).habilitado, true)
  assert.equal(habilitarCiot({ ...comCte, vpoAplicavel: false }).habilitado, true)
  const m = habilitarMdfe(comCte, { idvpo: null, ciot: null })
  assert.ok(!m.habilitado && /IDVPO/.test(m.motivo) && /CIOT/.test(m.motivo))
  assert.equal(habilitarMdfe(comCte, { idvpo: '12345678901234567890', ciot: '018000361417' }).habilitado, true)
  assert.equal(habilitarMdfe({ ...comCte, vpoAplicavel: false }, { ciot: '018000361417' }).habilitado, true)
})

test('registro manual: IDVPO 20 dígitos, CIOT 16 dígitos, comprovante obrigatório', () => {
  assert.equal(validarIdvpo('53281139708594652971'), null)
  assert.notEqual(validarIdvpo('123'), null)
  assert.equal(validarCiot16('0180 0036 1417 9105'), null)
  assert.notEqual(validarCiot16('018000361417'), null)
  assert.equal(validarRegistroManual('vpo', { idvpo: '53281139708594652971', codigoViagem: '10164586', valor: 50.4, temComprovante: true }), null)
  assert.match(String(validarRegistroManual('vpo', { idvpo: '53281139708594652971', codigoViagem: '10164586', valor: 50.4, temComprovante: false })), /comprovante/)
  assert.match(String(validarRegistroManual('vpo', { idvpo: '53281139708594652971', codigoViagem: '', valor: 50.4, temComprovante: true })), /viagem/)
  assert.equal(validarRegistroManual('ciot', { ciot: '0180003614179105', temComprovante: true }), null)
  assert.equal(validarRegistroManual('pagamento', { dataPagamento: '2026-11-27', valor: 100, temComprovante: true }), null)
  assert.notEqual(validarRegistroManual('pagamento', { dataPagamento: '', valor: 100, temComprovante: true }), null)
})

const DV = { placa: 'abc1d23', eixosTracao: 3, carretaPlaca: 'def4g56', carretaEixos: 4, transportadorNome: 'Transp Teste', transportadorDoc: '00000000000100', motoristaNome: 'Motorista Teste', motoristaCpf: '000.000.000-00', cnpjFilial: '00.000.000/0001-00', usuario: 'Pedro', roteiro: { roteiroCodigo: 140476, percursoCodigo: 334 } }
test('pedido do vale: monta só com tudo preenchido e passa na validação do cliente; senão lista o que falta e NÃO monta', () => {
  const r = montarPedidoVale(DV)
  assert.deepEqual(r.faltam, [])
  assert.equal(validarPedidoVale({ ...r.pedido!, processoCodigoCliente: 'X' } as PedidoVale), null)
  const f = montarPedidoVale({ ...DV, roteiro: null, motoristaCpf: '1' })
  assert.equal(f.pedido, null)
  assert.ok(f.faltam.some((x) => /rota/.test(x)) && f.faltam.some((x) => /motorista/.test(x)))
})

const DC: DadosContratoOperacao = {
  operacaoId: '11111111-1111-1111-1111-111111111111', prestadorDoc: '16545346091', prestadorPJ: false, routeRouteCode: 123997, routeTraceCode: 4, ncm: '1005', anttCodeType: 1, frete: 3500, pesoKg: 20000, valorCarga: 40000, adiantamento: 0, branchCode: '1',
  cte: { serie: '1', numero: '660', chave: '51220706315338003134550010000660901237179782' }, placas: ['LXL6808'], motoristaCpf: '16545346091', destinatario: { documento: '06315338003134', nome: 'Dest', tipo: 'Company' }, entregaPrevista: '2026-11-30T12:00:00Z',
  impostos: [{ tipo: 'IRRF', valor: 0 }], emitidoEm: '2026-11-27T12:00:00Z',
}
test('contrato: CIOT padrão, cartão 0 (conta digital), adiantamento zero; sem impostos do prestador PF não monta (pendência com o Alan)', () => {
  const r = montarContrato(DC)
  assert.deepEqual(r.faltam, [])
  assert.equal(r.contrato!.cardNumber, 0)
  assert.equal(r.contrato!.advanceMoneyValue, 0)
  assert.equal(validarContratoFrete({ ...r.contrato!, identifier: 'RBR1' }), null)
  const semImp = montarContrato({ ...DC, impostos: null })
  assert.equal(semImp.contrato, null)
  assert.ok(semImp.faltam.some((x) => /Alan/.test(x)))
  assert.notEqual(montarContrato({ ...DC, impostos: null, prestadorPJ: true }).contrato, null) // PJ não depende da regra de PF
  assert.ok(montarContrato({ ...DC, cte: null, routeRouteCode: null }).faltam.length >= 2)
})

test('contrato assíncrono: consulta até 30 s sem reemitir; resultado final para de consultar', async () => {
  let n = 0
  const r = await aguardarContrato(async () => (++n < 3 ? { estado: 'processando' } : { estado: 'emitido' }), async () => {})
  assert.deepEqual(r, { estado: 'emitido', consultas: 3 })
  let m = 0
  const p = await aguardarContrato(async () => (m++, { estado: 'processando' as const }), async () => {})
  assert.equal(p.estado, 'processando')
  assert.equal(p.consultas, 11) // 0 s a 30 s de 3 em 3 s
  const e = await aguardarContrato(async () => ({ estado: 'erro', erro: 'x' }), async () => {})
  assert.equal(e.estado, 'erro'); assert.equal(e.consultas, 1)
})

test('cancelar CIOT só até 24 h da emissão', () => {
  const t = Date.parse('2026-11-27T12:00:00Z')
  assert.equal(podeCancelarCiot('2026-11-27T12:00:00Z', t + 23 * 3_600_000), true)
  assert.equal(podeCancelarCiot('2026-11-27T12:00:00Z', t + 25 * 3_600_000), false)
  assert.equal(podeCancelarCiot(null, t), false)
})

test('a migration mantém a regra dura de contas e as funções gravam auditoria; nenhum segredo nos arquivos novos', () => {
  const sql = readFileSync(new URL('../../migrations/20261126-1400-fornecedores-fiscais.sql', import.meta.url), 'utf8')
  assert.match(sql, /adaptador = 'repom_vpr' and conta = '9501' and atende = array\['vpo'\]/)
  assert.match(sql, /adaptador = 'repom_frete' and conta = '9520' and atende = array\['ciot_frete'\]/)
  assert.match(sql, /fornecedor_fiscal_escolhido/)
  assert.match(sql, /Cancele antes de trocar/)
  assert.doesNotMatch(sql, /\b(delete\s+from|drop\s+table|truncate)\b/i)
  const fonte = readFileSync(new URL('./fornecedorFiscal.ts', import.meta.url), 'utf8')
  assert.doesNotMatch(fonte, /REPOM_[A-Z_]+/)
  assert.doesNotMatch(fonte, /password|senha/i)
})

test('CIOT da Repom só vai para a operação quando confirmado (16 dígitos, estado emitido); "enviado" não grava; cancelar limpa', async () => {
  const { efeitoCiotRepom } = await import('./repomFluxos.ts')
  const ok = (estado: string, ciot: string | null) => ({ status: 200, corpo: { ok: true, registro: { estado, ciot } } })
  assert.deepEqual(efeitoCiotRepom('consultar_contrato', ok('emitido', '0180003614179105')), { gravar: { ciot: '018000361417', ciot_verificador: '9105' } })
  assert.equal(efeitoCiotRepom('emitir_contrato', ok('enviado', null)), null)
  assert.equal(efeitoCiotRepom('consultar_contrato', ok('emitido', '123')), null)
  assert.deepEqual(efeitoCiotRepom('cancelar_contrato', ok('cancelado', '0180003614179105')), { cancelar: true })
  assert.equal(efeitoCiotRepom('consultar_contrato', { status: 502, corpo: { ok: false } }), null)
})
