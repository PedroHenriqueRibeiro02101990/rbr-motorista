// @ts-nocheck
// Financeiro INVENTADO da prévia sem login. Um só conjunto de lançamentos; saldo, fluxo, faturas e DRE são calculados dele, para as abas baterem entre si.
const dia = (n) => new Date(Date.now() + n * 86_400_000).toLocaleDateString('sv-SE')
const iso = (n) => new Date(Date.now() + n * 86_400_000).toISOString()
const HOJE = dia(0)
const CAT = [
  ['rec', 'receber', 'receita_operacional', 'Frete recebido'], ['mot', 'pagar', 'custo_operacional', 'Frete do motorista'], ['ped', 'pagar', 'custo_operacional', 'Vale-pedágio'], ['seg', 'pagar', 'custo_operacional', 'Seguro da carga'],
  ['das', 'pagar', 'deducoes', 'Simples Nacional'], ['ctb', 'pagar', 'despesa_administrativa', 'Contabilidade'], ['alu', 'pagar', 'despesa_administrativa', 'Aluguel e internet'], ['sis', 'pagar', 'despesa_administrativa', 'Sistemas'],
  ['sal', 'pagar', 'despesa_pessoal', 'Salários'], ['mkt', 'pagar', 'despesa_comercial', 'Marketing'], ['tar', 'pagar', 'despesa_financeira', 'Tarifas do banco'],
].map(([id, tipo, grupo, nome], i) => ({ id: `cat-${id}`, codigo: id, tipo: tipo === 'receber' ? 'receita' : 'despesa', lado: tipo, grupo, nome, ordem: i, ativa: true, sistema: true, natureza: ['despesa_administrativa', 'despesa_pessoal', 'despesa_financeira'].includes(grupo) ? 'fixa' : 'variavel', tributavel: tipo === 'receber', created_at: iso(-300) }))
const FORN = [['f1', 'Escritório Contábil Modelo', 'cat-ctb'], ['f2', 'Imobiliária Exemplo', 'cat-alu'], ['f3', 'Seguradora Exemplo', 'cat-seg'], ['f4', 'Sistemas Modelo', 'cat-sis'], ['f5', 'Gráfica Exemplo', 'cat-mkt']]
  .map(([id, nome, categoria_id]) => ({ id, nome, razao_social: nome, cnpj: '55555555000105', cpf: null, pix: null, categoria_id, condicao_prazo_id: null, status: 'ativo' }))

let n = 0
const L = []
/** venc e pago em dias a partir de hoje; pago = null deixa em aberto. */
function lanc(tipo, cat, descricao, contraparte, valor, venc, pago, extra = {}) {
  const c = CAT.find((x) => x.id === `cat-${cat}`), v = dia(venc), aberto = pago == null
  const situacao = !aberto ? 'pago' : v < HOJE ? 'vencido' : v === HOJE ? 'vence_hoje' : 'a_vencer'
  L.push({
    id: `lan${++n}`, tipo, status: aberto ? 'aberto' : 'pago', situacao, descricao, contraparte, contraparte_nome: contraparte, categoria_id: c.id, categoria_codigo: c.codigo, categoria_nome: c.nome, categoria_grupo: c.grupo, valor, valor_pago: aberto ? 0 : valor, saldo_aberto: aberto ? valor : 0,
    data_emissao: dia(venc - 20), data_vencimento: v, data_vencimento_original: v, data_pagamento: aberto ? null : dia(pago), competencia: `${dia(Math.min(venc, pago ?? venc) - 12).slice(0, 7)}-01`, dias_atraso: situacao === 'vencido' ? -venc : 0,
    forma_pagamento: tipo === 'receber' ? 'boleto' : 'pix', conta_bancaria_id: 'cta1', parcela_numero: 1, parcela_total: 1, qtd_documentos: 0, juros_multa: 0, desconto: 0, eh_teste: false, fatura_id: null, fatura_numero: null, operacao_id: null, cliente_id: null, pessoa_id: null, fornecedor_id: null,
    origem: 'manual', cancelado_motivo: null, linha_digitavel: null, observacoes: null, created_at: iso(venc - 20), updated_at: iso(-1), ...extra,
  })
}
const OP = (x) => `00000000-0000-4000-8000-000000000${x}`
const OPS = [ // número, cliente, valor do cliente, frete, pedágio, vencimento, recebido, frete pago
  ['380', 'c2', 'Radiomex', 21000, 12800, 520, -6, -5, -34], ['391', 'c4', 'Hospitalar Norte', 12600, 7600, 290, 17, null, null], ['396', 'c3', 'Consórcio Manancial', 15400, 9200, 360, 26, null, null],
  ['403', 'c2', 'Radiomex', 11900, 7100, 418.3, 22, null, null], ['405', 'c3', 'Consórcio Manancial', 15800, 9400, 342.6, 28, null, null], ['407', 'c1', 'Logik Transportes', 14200, 8600, 310, 30, null, null],
]
const mesDe = (d) => `${dia(d).slice(0, 7)}-01`
const FAT = []
function fatura(numero, cliente_id, cliente_nome, ls) {
  const id = `fat${numero}`, soma = (k) => ls.reduce((a, l) => a + l[k], 0)
  ls.forEach((l) => Object.assign(l, { fatura_id: id, fatura_numero: numero }))
  FAT.push({ id, numero, cliente_id, cliente_nome, cliente_email: 'financeiro@exemplo.invalid', cliente_whatsapp: null, cliente_cnpj: null, cliente_cpf: null, operacao_id: ls[0].operacao_id, cotacao_id: null, data_emissao: ls[0].data_emissao, data_vencimento: ls[0].data_vencimento, data_pagamento: ls[0].data_pagamento, valor_total: soma('valor'), saldo_aberto: soma('saldo_aberto'), qtd_lancamentos: ls.length, situacao: ls[0].situacao, status: ls[0].status === 'pago' ? 'paga' : 'aberta', forma_cobranca: 'boleto', enviada_em: ls[0].status === 'pago' ? iso(-30) : null, linha_digitavel: null, boleto_documento_id: null, observacoes: null, created_at: ls[0].created_at, updated_at: iso(-1) })
}
for (const [num, cid, cli, valor, frete, ped, venc, rec, pago] of OPS) {
  const e = { operacao_id: OP(num), origem: 'operacao', competencia: num === '380' ? mesDe(-32) : mesDe(0) }
  lanc('receber', 'rec', `Frete S-0${num}`, cli, valor, venc, rec, { ...e, cliente_id: cid })
  fatura(Number(num) - 200, cid, cli, [L[L.length - 1]])
  lanc('pagar', 'mot', `Adiantamento do motorista S-0${num}`, num === '396' || num === '380' ? 'Marcos Vieira' : 'Antônio Prado', frete * 0.8, pago ?? 1, pago, { ...e, origem_chave: `op:${num}:motorista:adiantamento` })
  lanc('pagar', 'mot', `Saldo do motorista S-0${num}`, num === '396' || num === '380' ? 'Marcos Vieira' : 'Antônio Prado', frete * 0.2, num === '380' ? -30 : 8, num === '380' ? -30 : null, { ...e, origem_chave: `op:${num}:motorista:saldo` })
  lanc('pagar', 'ped', `Vale-pedágio S-0${num}`, 'Repom', ped, pago ?? 1, pago, { ...e, origem_chave: `op:${num}:pedagio` })
}
// Uma fatura atrasada, para a tela mostrar como cobra, e o histórico dos meses anteriores.
lanc('receber', 'rec', 'Frete S-0362', 'Logik Transportes', 9800, -4, null, { cliente_id: 'c1' }); fatura(162, 'c1', 'Logik Transportes', [L[L.length - 1]])
;[[-150, 38200], [-120, 42600], [-90, 51300], [-60, 47800], [-30, 58900]].forEach(([d, v], i) => {
  lanc('receber', 'rec', `Fretes do mês (${3 + i} cargas)`, 'Vários clientes', v, d, d); lanc('pagar', 'mot', 'Fretes dos motoristas', 'Vários motoristas', Math.round(v * (d === -30 ? 0.6 : 0.5)), d, d); lanc('pagar', 'ped', 'Vale-pedágio do mês', 'Repom', Math.round(v * 0.025), d, d)
})
for (const m of [-150, -120, -90, -60, -30, 5]) {
  const p = m < 0 ? m : null
  lanc('pagar', 'das', 'DAS do Simples', 'Receita Federal', m < 0 ? 3100 + ((m * -7) % 900) : 3850, m + 4, p); lanc('pagar', 'sal', 'Salários', 'Equipe', 6400, m, p); lanc('pagar', 'ctb', 'Contabilidade', 'Escritório Contábil Modelo', 890, m + 2, p, { fornecedor_id: 'f1' })
  lanc('pagar', 'alu', 'Aluguel e internet', 'Imobiliária Exemplo', 1650, m + 1, p, { fornecedor_id: 'f2' }); lanc('pagar', 'seg', 'Seguro da carga do mês', 'Seguradora Exemplo', 780, m + 6, p, { fornecedor_id: 'f3' }); lanc('pagar', 'sis', 'Sistemas', 'Sistemas Modelo', 420, m + 3, p, { fornecedor_id: 'f4' })
}
lanc('pagar', 'mkt', 'Cartões e adesivos', 'Gráfica Exemplo', 640, -2, null, { fornecedor_id: 'f5' })

// INSS do autônomo: novembro já recolhido, dezembro a recolher. O saldo do motorista sai com o desconto.
const MES0 = mesDe(0), MES1 = mesDe(-32), dia20 = (m) => { const d = new Date(`${m}T12:00:00`); d.setMonth(d.getMonth() + 1); d.setDate(20); return d.toLocaleDateString('sv-SE') }
for (const [num, comp, inss, pago] of [['380', MES1, 281.6, -4], ['396', MES0, 202.4, null]]) {
  lanc('pagar', 'mot', `INSS retido do motorista S-0${num}`, 'Receita Federal (INSS retido)', inss, pago ?? 29, pago, { operacao_id: OP(num), origem: 'imposto', origem_chave: `op:${num}:inss`, competencia: comp })
  const s = L.find((l) => l.origem_chave === `op:${num}:motorista:saldo`); s.valor -= inss; if (s.status === 'pago') s.valor_pago = s.valor; else s.saldo_aberto = s.valor
}

const soma = (f, k = 'valor') => L.filter(f).reduce((a, l) => a + l[k], 0)
const INICIAL = 26000
const SALDO = Math.round((INICIAL + soma((l) => l.tipo === 'receber', 'valor_pago') - soma((l) => l.tipo === 'pagar', 'valor_pago')) * 100) / 100
const conta = (id, nome, banco_nome, saldo_atual, padrao, extra = {}) => ({ id, nome, banco_nome, banco_codigo: '000', agencia: '0001', conta: '00000-0', tipo: 'corrente', ativa: true, padrao, saldo_inicial: INICIAL, saldo_inicial_em: dia(-160), saldo_atual, itens_extrato_pendentes: 0, ultimo_extrato_em: dia(-1), ultimo_saldo_extrato: saldo_atual, created_at: iso(-300), updated_at: iso(-1), ...extra })
const cond = (id, nome, dias, aplica_a, padrao) => ({ id, nome, codigo: id, descricao: null, aplica_a, ativa: true, base: 'emissao_fatura', modo: 'dias', dia_fixo: null, ajustar_dia_util: true, forma_padrao: aplica_a === 'pagar' ? 'pix' : 'boleto', padrao_receber: padrao && aplica_a !== 'pagar', padrao_pagar: padrao && aplica_a === 'pagar', parcelas: dias.map((d) => ({ dias: d, percentual: 100 / dias.length })), created_at: iso(-300), updated_at: iso(-1) })
const docFin = (id, tipo, direcao, nome, valor, venc, revisado, extra = {}) => ({ id, tipo, direcao, emitente_nome: direcao === 'recebido' ? nome : 'RBR Cargo', destinatario_nome: direcao === 'recebido' ? 'RBR Cargo' : nome, emitente_documento: null, destinatario_documento: null, numero: String(1000 + n++), serie: '1', valor, data_emissao: dia(venc - 15), data_vencimento: dia(venc), revisado, revisado_em: revisado ? iso(-3) : null, status_ia: 'ok', erro_ia: null, extraido: null, sugestao: null, arquivo_nome: `${tipo}-${nome.split(' ')[0].toLowerCase()}.pdf`, arquivo_path: 'demo.pdf', arquivo_mime: 'application/pdf', descricao: null, categoria_id: null, fornecedor_id: null, cliente_id: null, operacao_id: null, pessoa_id: null, created_at: iso(-3), updated_at: iso(-3), ...extra })
const achar = (t) => L.find((l) => l.descricao.startsWith(t))
const cand = (l) => l && { lancamento_id: l.id, descricao: l.descricao, contraparte: l.contraparte, valor: l.valor, saldo: l.saldo_aberto, data_vencimento: l.data_vencimento, vencimento: l.data_vencimento, score: 95, motivo: 'mesmo valor' }
const extr = (id, d, descricao, valor, status, sug = null) => ({ id, conta_bancaria_id: 'cta1', extrato_id: 'ext1', data: dia(d), descricao, valor, status, sugestao: sug, documento_ref: null, hash: id, baixa_id: null, transferencia_id: null, ignorado_motivo: null, created_at: iso(d) })
const baixaDe = (l, data, conta = 'cta1') => ({ id: `bx-${l.id}`, lancamento_id: l.id, data, valor: l.valor, conta_bancaria_id: conta, estornada: false, juros_multa: 0, desconto: 0, forma_pagamento: l.forma_pagamento, observacao: null, comprovante_documento_id: null, created_at: iso(0) })
// A S-0403 teve custo extra, para o Resultado mostrar uma viagem abaixo da margem.
const extraOp = (o) => (o[0] === '403' ? 900 : 0)
const custoOp = (o) => o[4] + o[5] + extraOp(o) + Math.round(o[3] * 0.08)

export const FX_FIN = {
  categorias_financeiras: CAT, fornecedores: FORN, feriados: [{ data: '2026-12-25' }, { data: '2027-01-01' }],
  v_saldos_contas: [conta('cta1', 'Conta principal', 'Banco Exemplo', SALDO, true, { itens_extrato_pendentes: 3 }), conta('cta2', 'Conta Repom (frete e pedágio)', 'Repom', 2350, false)],
  contas_bancarias: [], condicoes_prazo: [cond('30d', '30 dias', [30], 'receber', true), cond('28d', '28 dias', [28], 'receber', false), cond('8020', '80% na coleta, 20% na entrega', [0, 7], 'pagar', true)],
  v_lancamentos: L, lancamentos_financeiros: L, v_faturas: FAT, faturas: FAT, baixas_financeiras: L.filter((l) => l.status === 'pago').map((l) => baixaDe(l, l.data_pagamento)), lancamento_documentos: [], auditoria_financeira: [], comissoes_agenciador: [], assinaturas_motorista: [], transferencias_contas: [],
  documentos_financeiros: [docFin('df1', 'boleto', 'recebido', 'Escritório Contábil Modelo', 890, 7, false, { fornecedor_id: 'f1' }), docFin('df2', 'nfse', 'recebido', 'Gráfica Exemplo', 640, -2, false, { fornecedor_id: 'f5' }), docFin('df3', 'boleto', 'recebido', 'Imobiliária Exemplo', 1650, 6, true, { fornecedor_id: 'f2' })],
  extrato_itens: [
    extr('ex1', -1, 'PIX ENVIADO ANTONIO PRADO', -6080, 'pendente', { candidatos: [cand(achar('Saldo do motorista S-0391'))].filter(Boolean) }), extr('ex2', -1, 'TARIFA PACOTE DE SERVICOS', -69.9, 'pendente', { categoria_id: 'cat-tar', categoria_nome: 'Tarifas do banco' }),
    extr('ex3', 0, 'BOLETO RECEBIDO LOGIK TRANSPORTES', 9800, 'pendente', { candidatos: [cand(achar('Frete S-0362'))].filter(Boolean) }), extr('ex4', -5, 'BOLETO RECEBIDO RADIOMEX', 21000, 'conciliado'),
  ],
  recorrencias_financeiras: [['r1', 'Contabilidade', 'cat-ctb', 'f1', 890, 7], ['r2', 'Aluguel e internet', 'cat-alu', 'f2', 1650, 6], ['r3', 'Sistemas', 'cat-sis', 'f4', 420, 8]].map(([id, descricao, categoria_id, fornecedor_id, valor, dia_vencimento]) => ({ id, descricao, categoria_id, fornecedor_id, valor, dia_vencimento, tipo: 'pagar', frequencia: 'mensal', ativa: true, valor_variavel: false, inicio: dia(-300), fim: null, forma_pagamento: 'boleto', cliente_id: null, conta_bancaria_id: null, contraparte_nome: FORN.find((f) => f.id === fornecedor_id).nome, created_at: iso(-300), updated_at: iso(-30) })),
  regras_categorizacao: [{ id: 'rg1', campo: 'descricao', padrao: 'TARIFA', categoria_id: 'cat-tar', contraparte_nome: null, fornecedor_id: null, tipo: 'pagar', vezes_usada: 6, criado_por: null, created_at: iso(-90) }],
  v_inss_retido_mensal: [['396', MES0, 9200], ['380', MES1, 12800]].map(([op, competencia, f]) => ({ competencia, parceiro_id: 'mot-2', parceiro_nome: 'Marcos Vieira', parceiro_cpf: '00000000000', operacoes: 1, operacao_ids: [OP(op)], frete_bruto: f, base: f * 0.2, inss_retido: Math.round(f * 2.2) / 100, vencimento: dia20(competencia) })),
  v_notas_parceiro_pendentes: [{ parceiro_id: 'mot-2', parceiro_nome: 'Marcos Vieira ME', parceiro_cnpj: '66666666000106', parceiro_cpf: null, parceiro_celular: null, competencia: `${dia(-34).slice(0, 7)}-01`, frete_total: 12800, operacoes: 1, operacao_ids: [OP('380')] }],
  v_frete_pago_parceiro: [{ parceiro_id: 'mot-2', competencia: `${dia(-34).slice(0, 7)}-01`, operacao_id: OP('380'), frete: 12800, pago_em: dia(-30), tem_nota: false }], notas_parceiro: [],
  v_resultado_operacoes: OPS.map((o) => { const c = custoOp(o), pago = o[8] != null; return { operacao_id: OP(o[0]), cliente_id: o[1], cliente_nome: o[2], rota: 'Carga de exemplo', status: o[0] === '380' ? 'finalizada' : 'em_transito', created_at: iso(o[0] === '380' ? -40 : -5), entregue_em: null, receita_prevista: o[3], receita_real: o[3], custos_reais: o[4] + o[5] + extraOp(o), imposto_estimado: Math.round(o[3] * 0.08), imposto_previsto: Math.round(o[3] * 0.08), lucro_previsto: o[3] - c + extraOp(o), lucro_real: o[3] - c, margem_prevista: (o[3] - c + extraOp(o)) / o[3], margem_real: (o[3] - c) / o[3], recebido: o[7] != null ? o[3] : 0, a_receber: o[7] != null ? 0 : o[3], pago: pago ? o[4] + o[5] : 0, a_pagar: pago ? 0 : o[4] + o[5] } }),
  v_pendencias_painel: [{ modulo: 'financeiro', ref_id: 'fat162', ref_tipo: 'fatura', titulo: 'Fatura 162 da Logik Transportes vencida há 4 dias (R$ 9.800,00)', grupo: 'Vencidas', gravidade: 'atencao' }],
}
const val = (l) => (l.tipo === 'receber' ? 1 : -1) * l.valor
export const RPC_FIN = {
  fluxo_caixa: (a) => {
    const saida = []
    let saldo = SALDO - L.filter((l) => l.data_pagamento && l.data_pagamento >= a.p_de).reduce((s, l) => s + val(l), 0)
    const de = new Date(`${a.p_de}T12:00:00`), ate = new Date(`${a.p_ate}T12:00:00`)
    const s = (f) => L.filter(f).reduce((x, l) => x + l.valor, 0)
    for (let d = de; d <= ate; d = new Date(d.getTime() + 86_400_000)) {
      const k = d.toLocaleDateString('sv-SE'), pagoEm = (t) => s((l) => l.tipo === t && l.data_pagamento === k), prev = (t) => (k >= HOJE ? s((l) => l.tipo === t && l.status === 'aberto' && l.data_vencimento === k) : 0)
      const x = { dia: k, entradas_realizadas: pagoEm('receber'), saidas_realizadas: pagoEm('pagar'), entradas_previstas: prev('receber'), saidas_previstas: prev('pagar'), vencidos_receber: k === HOJE ? s((l) => l.tipo === 'receber' && l.situacao === 'vencido') : 0, vencidos_pagar: k === HOJE ? s((l) => l.tipo === 'pagar' && l.situacao === 'vencido') : 0 }
      saldo += x.entradas_realizadas - x.saidas_realizadas + x.entradas_previstas - x.saidas_previstas
      saida.push({ ...x, saldo: Math.round(saldo * 100) / 100 })
    }
    return saida
  },
  dre: (a) => {
    const m = new Map()
    for (const l of L) {
      const d = a.p_regime === 'caixa' ? l.data_pagamento : l.competencia
      if (!d || d < a.p_de || d > a.p_ate) continue
      const mes = `${d.slice(0, 7)}-01`, k = `${mes}|${l.categoria_id}`, c = CAT.find((x) => x.id === l.categoria_id)
      const x = m.get(k) ?? { mes, categoria_id: c.id, categoria_nome: c.nome, grupo: c.grupo, tipo: c.tipo, natureza: c.natureza, valor: 0 }
      x.valor += l.valor; m.set(k, x)
    }
    return [...m.values()]
  },
}

const quitar = (l) => { if (!l || l.status === 'pago') return; FX_FIN.baixas_financeiras.push(baixaDe(l, HOJE)); FX_FIN.v_saldos_contas[0].saldo_atual += val(l); return Object.assign(l, { status: 'pago', situacao: 'pago', valor_pago: l.valor, saldo_aberto: 0, data_pagamento: HOJE, dias_atraso: 0 }) }
/** Mesma regra da migration 20261222-1500: finalizou a viagem, adiantamento e pedágio recebem baixa. */
export const baixarAoFinalizar = (op) => L.filter((l) => l.operacao_id === op && l.tipo === 'pagar' && l.status !== 'pago' && /:(adiantamento|avista|pedagio)$/.test(l.origem_chave ?? '')).forEach(quitar)
export const baixar = (id) => quitar(L.find((l) => l.id === id))

/** Prévia: qualquer arquivo solto vira um boleto de exemplo, para mostrar o cartão de confirmação. */
export const criarDocumento = (d) => { const x = { ...docFin(`df${++n}`, 'boleto', 'recebido', 'Escritório Contábil Modelo', 890, 9, false, { fornecedor_id: 'f1' }), ...d, status_ia: 'pendente' }; FX_FIN.documentos_financeiros.unshift(x); return x }
export const lerDocumento = (id) => {
  const d = FX_FIN.documentos_financeiros.find((x) => x.id === id)
  if (d) Object.assign(d, { status_ia: 'ok', sugestao: { acao: 'criar_lancamento', tipo_lancamento: 'pagar', contraparte: { tipo: 'fornecedor', id: 'f1', nome: 'Escritório Contábil Modelo' }, lancamento: { descricao: 'Contabilidade, honorários do mês', categoria_id: 'cat-ctb', fornecedor_id: 'f1', valor_total: 890, data_emissao: HOJE, numero_documento: '4471', forma_pagamento: 'boleto', parcelas: [{ vencimento: dia(9), valor: 890 }] } } })
  return { sucesso: true, sugestao: d?.sugestao }
}
export const criarLancamentos = (p) => { for (const x of p?.parcelas ?? []) { const c = CAT.find((k) => k.id === p.categoria_id) ?? CAT[1]; lanc(p.tipo ?? 'pagar', c.codigo, p.descricao, FORN.find((f) => f.id === p.fornecedor_id)?.nome ?? p.contraparte_nome ?? '—', Number(x.valor), Math.round((Date.parse(x.vencimento) - Date.parse(HOJE)) / 86_400_000), null) } for (const id of p?.documento_ids ?? []) { const d = FX_FIN.documentos_financeiros.find((k) => k.id === id); if (d) d.revisado = true } if (p?.pago) quitar(L[L.length - 1]); return L.slice(-1).map((l) => l.id) }
