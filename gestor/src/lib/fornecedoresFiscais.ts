// Fornecedores fiscais por operação (VPO, CIOT/pagamento do frete) e chamadas à Repom pelo ERP. Aqui NÃO há credencial: só as funções do Supabase.
import { supabase } from '@rbr/shared/supabaseClient'
import type { DetalheOperacao } from './operacaoDetalhe'
import {
  fornecedorEfetivo, type DadosContratoOperacao, type DadosValeOperacao, type FornecedorFiscal, type TipoFornecimento,
} from '../../../supabase/functions/_shared/fornecedorFiscal.ts'

export type { FornecedorFiscal, TipoFornecimento }

/** O controle de saldo da conta 9520 (erro 2768) só a Repom configura. Enquanto for false, quitação e autorização de pagamento pela API ficam bloqueadas. */
export const CONTROLE_SALDO_9520_CONFIGURADO = false

export interface EstadoFornecedores {
  fornecedores: FornecedorFiscal[]
  escolhido: Record<TipoFornecimento, string | null>
  padrao: Record<TipoFornecimento, string | null>
  emitidoPor: Record<TipoFornecimento, string | null>
  efetivo: Record<TipoFornecimento, FornecedorFiscal | null>
}

const texto = (v: unknown): string | null => (typeof v === 'string' ? v : null)

export async function carregarFornecedores(operacaoId: string): Promise<EstadoFornecedores> {
  const [f, o, p, v, nsp] = await Promise.all([
    supabase.from('fornecedores_fiscais').select('*').eq('ativo', true).order('nome'),
    supabase.from('operacao_fornecedores').select('tipo, fornecedor_id').eq('operacao_id', operacaoId),
    supabase.from('parametros_sistema').select('chave, valor').in('chave', ['fornecedor_padrao_vpo', 'fornecedor_padrao_ciot_frete']),
    supabase.from('operacao_ciot_vpo').select('ciot, ciot_origem, ciot_status, vpo_idvpo').eq('operacao_id', operacaoId).maybeSingle(),
    supabase.from('vpo_requisicoes').select('id', { count: 'exact', head: true }).eq('operacao_id', operacaoId),
  ])
  const fornecedores = ((f.data ?? []) as unknown as FornecedorFiscal[]).map((x) => ({ ...x }))
  const escolhido = { vpo: null, ciot_frete: null } as Record<TipoFornecimento, string | null>
  for (const r of (o.data ?? []) as { tipo: TipoFornecimento; fornecedor_id: string }[]) escolhido[r.tipo] = r.fornecedor_id
  const padrao = { vpo: null, ciot_frete: null } as Record<TipoFornecimento, string | null>
  for (const r of (p.data ?? []) as { chave: string; valor: unknown }[]) padrao[r.chave === 'fornecedor_padrao_vpo' ? 'vpo' : 'ciot_frete'] = texto(r.valor)
  // documento já emitido continua apontando para quem emitiu (efrete / NSPEDAGIO); a Repom manual vira "rbr_repom"
  const ciotVpo = v.data as { ciot?: string | null; ciot_origem?: string | null; ciot_status?: string | null; vpo_idvpo?: string | null } | null
  const emitidoPor = { vpo: null, ciot_frete: null } as Record<TipoFornecimento, string | null>
  if (ciotVpo?.ciot && ciotVpo.ciot_status !== 'cancelado' && ciotVpo.ciot_origem === 'efrete') emitidoPor.ciot_frete = 'efrete'
  if (ciotVpo?.vpo_idvpo && (nsp.count ?? 0) > 0) emitidoPor.vpo = 'nspedagio'
  const efetivo = {
    vpo: fornecedorEfetivo({ lista: fornecedores, tipo: 'vpo', escolhido: escolhido.vpo, emitidoPor: emitidoPor.vpo, padrao: padrao.vpo }),
    ciot_frete: fornecedorEfetivo({ lista: fornecedores, tipo: 'ciot_frete', escolhido: escolhido.ciot_frete, emitidoPor: emitidoPor.ciot_frete, padrao: padrao.ciot_frete }),
  }
  return { fornecedores, escolhido, padrao, emitidoPor, efetivo }
}

export const escolherFornecedor = async (operacaoId: string, tipo: TipoFornecimento, fornecedorId: string) => {
  const { error } = await supabase.rpc('escolher_fornecedor_fiscal', { p_operacao: operacaoId, p_tipo: tipo, p_fornecedor: fornecedorId })
  return error ? { ok: false as const, erro: error.message } : { ok: true as const }
}
export const definirPadrao = async (tipo: TipoFornecimento, fornecedorId: string) => {
  const { error } = await supabase.rpc('definir_fornecedor_padrao', { p_tipo: tipo, p_fornecedor: fornecedorId })
  return error ? { ok: false as const, erro: error.message } : { ok: true as const }
}

// ---------- Repom pelo ERP ----------
export interface RespostaRepom { ok: boolean; erro?: string; status: number; corpo: Record<string, unknown> }
async function invocar(funcao: string, body: Record<string, unknown>): Promise<RespostaRepom> {
  const { data, error } = await supabase.functions.invoke(funcao, { body })
  if (!error) return { ok: Boolean(data?.ok), erro: data?.erro, status: 200, corpo: (data ?? {}) as Record<string, unknown> }
  const ctx = (error as { context?: Response }).context
  const corpo = ctx ? ((await ctx.json().catch(() => null)) as Record<string, unknown> | null) : null
  return { ok: false, erro: String(corpo?.erro ?? 'Não consegui falar com a Repom agora. Confira no portal antes de repetir.'), status: ctx?.status ?? 0, corpo: corpo ?? {} }
}
export const repomVpo = (acao: string, operacaoId: string, extra: Record<string, unknown> = {}) => invocar('repom-vpo', { acao, operacao_id: operacaoId, ...extra })
export const repomFrete = (acao: string, operacaoId: string, extra: Record<string, unknown> = {}) => invocar('repom-frete', { acao, operacao_id: operacaoId, ...extra })
export const repomStatus = () => invocar('repom-status', {})

export interface StatusRepom { ambiente: 'qa' | 'prd'; emTeste: boolean; apiLiberada: boolean; producaoLiberada: boolean }
export async function lerStatusRepom(): Promise<StatusRepom | null> {
  const r = await repomStatus()
  if (!r.ok) return null
  const c = r.corpo
  return { ambiente: c.ambiente === 'prd' ? 'prd' : 'qa', emTeste: c.emTeste !== false, apiLiberada: c.apiLiberada === true, producaoLiberada: c.producaoLiberada === true }
}

/** Texto simples para qualquer erro da Repom (inclui 316 e demais): nunca reenvia sozinho, só o botão manual. */
export function erroSimples(r: RespostaRepom): string {
  const e = String(r.erro ?? '')
  if (/316/.test(e)) return `A Repom recusou (erro 316): ${e.replace(/\s*316\s*/, ' ').trim() || 'confira os dados e tente de novo pelo botão'}. Nada foi repetido sozinho.`
  if (r.status === 503) return e || 'Emissão pelo ERP desligada.'
  return e || 'A Repom não concluiu. Nada foi repetido sozinho: confira e use o botão para tentar de novo.'
}

// ---------- dados da operação para os pedidos ----------
const so = (v: string | null | undefined) => (v ?? '').replace(/\D/g, '')
export function dadosValeDe(d: DetalheOperacao, roteiro: DadosValeOperacao['roteiro'], usuario: string): DadosValeOperacao {
  const cte = d.documentos.find((x) => x.tipo === 'cte')
  const carreta = d.reboques[0]
  const t = d.titular
  return {
    placa: d.veiculo?.placa, eixosTracao: d.veiculo?.quantidade_eixos, carretaPlaca: carreta?.placa ?? null, carretaEixos: d.reboques.reduce((s, r) => s + Number(r.quantidade_eixos ?? 0), 0) || null,
    transportadorNome: t?.nome, transportadorDoc: so(t?.cnpj) || so(t?.cpf), motoristaNome: d.motorista?.nome, motoristaCpf: so(d.motorista?.cpf),
    cnpjFilial: so(d.empresa?.cnpj), usuario, roteiro, documentos: cte?.numero_documento ? [{ codigo: cte.numero_documento }] : undefined,
  }
}
export function dadosContratoDe(d: DetalheOperacao, extra: { routeRouteCode?: number | null; routeTraceCode?: number | null; branchCode?: string | null; anttCodeType?: number | null }): DadosContratoOperacao {
  const cte = d.documentos.find((x) => x.tipo === 'cte')
  const c = d.cotacao
  const t = d.titular
  return {
    operacaoId: d.operacao.id, prestadorDoc: so(t?.cnpj) || so(t?.cpf), prestadorPJ: !!so(t?.cnpj), ...extra,
    ncm: (c?.ncms_produtos ?? [])[0] ?? null, frete: d.condicao ? Number(d.condicao.valor_total_contrato) : null, pesoKg: c?.peso_bruto_kg != null ? Number(c.peso_bruto_kg) : null,
    valorCarga: c?.valor_nf != null ? Number(c.valor_nf) : null, adiantamento: d.condicao?.valor_adiantamento != null ? Number(d.condicao.valor_adiantamento) : 0,
    cte: cte ? { serie: undefined, numero: cte.numero_documento ?? undefined, chave: cte.chave_acesso ?? undefined } : null,
    placas: [d.veiculo?.placa, ...d.reboques.map((r) => r.placa)].filter((x): x is string => !!x), motoristaCpf: so(d.motorista?.cpf),
    destinatario: d.cliente ? { documento: so((d.cliente as { cnpj?: string | null }).cnpj), nome: (d.cliente as { razao_social?: string | null }).razao_social ?? '', tipo: 'Company' } : null,
    ibgeOrigem: c?.ibge_origem, ibgeDestino: c?.ibge_destino, cepOrigem: c?.origem_cep, distanciaKm: c?.distancia_km != null ? Number(c.distancia_km) : null,
    entregaPrevista: c?.prazo_entrega ?? null, impostos: null,
  }
}

// ---------- registro manual (portal) ----------
export async function anexarComprovante(operacaoId: string, arquivo: File): Promise<{ ok: true; path: string } | { ok: false; erro: string }> {
  if (arquivo.type !== 'application/pdf' && !/\.pdf$/i.test(arquivo.name)) return { ok: false, erro: 'Anexe o comprovante em PDF.' }
  if (arquivo.size > 10 * 1024 * 1024) return { ok: false, erro: 'O PDF passa de 10 MB.' }
  const path = `${operacaoId}/${Date.now()}-${arquivo.name.replace(/[^A-Za-z0-9._-]/g, '_')}`
  const { error } = await supabase.storage.from('repom-comprovantes').upload(path, arquivo, { contentType: 'application/pdf' })
  return error ? { ok: false, erro: 'Não consegui enviar o PDF.' } : { ok: true, path }
}
export async function registrarManual(p: { operacaoId: string; tipo: 'vpo' | 'ciot' | 'pagamento'; idvpo?: string; codigoViagem?: string; valor?: number | null; ciot?: string; comprovantePath?: string; dataPagamento?: string }) {
  const { error } = await supabase.rpc('registrar_emissao_manual_repom', {
    p_operacao: p.operacaoId, p_tipo: p.tipo, p_idvpo: p.idvpo ?? null, p_codigo_viagem: p.codigoViagem ?? null, p_valor: p.valor ?? null, p_ciot: p.ciot ?? null,
    p_comprovante_path: p.comprovantePath ?? null, p_data_pagamento: p.dataPagamento ?? null,
  })
  return error ? { ok: false as const, erro: error.message } : { ok: true as const }
}
