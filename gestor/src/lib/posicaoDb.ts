// Leitura única da posição da carga na esteira. Quadro, Fiscal e o painel da operação usam esta mesma conta,
// para nenhuma tela dizer uma coisa e outra dizer outra. Só leitura.
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '@rbr/shared/supabaseClient'
import { faltaParaFiscal, posicaoOperacao, problemaAberto, type DocOp, type LinkOp, type PosicaoOperacao } from './quadros.ts'

const db = supabase as unknown as SupabaseClient // links_motorista ainda não está nos tipos gerados

export interface OpBase {
  id: string; status: string; cotacao_id: string | null; pessoa_alocada_id: string | null; assumida_por: string | null; veiculo_id: string | null
  entregue_em: string | null; comprovante_entrega_path: string | null; finalizada_em: string | null; updated_at: string; tipo_documento_cliente?: string | null; coleta_prevista?: string | null; entrega_prevista?: string | null
}
export const COLUNAS_POSICAO = 'id, status, cotacao_id, pessoa_alocada_id, assumida_por, veiculo_id, entregue_em, comprovante_entrega_path, finalizada_em, updated_at, tipo_documento_cliente, coleta_prevista, entrega_prevista'
export interface Posicao { pos: PosicaoOperacao | null; link: (LinkOp & { id: string }) | null; placa: string | null }

function porOp<T extends { operacao_id: string }>(rows: T[]): Map<string, T[]> {
  const m = new Map<string, T[]>()
  for (const r of rows) m.set(r.operacao_id, [...(m.get(r.operacao_id) ?? []), r])
  return m
}

export async function carregarPosicoes(ops: OpBase[]): Promise<Map<string, Posicao>> {
  const saida = new Map<string, Posicao>()
  if (!ops.length) return saida
  const ids = ops.map((o) => o.id)
  const uniq = (xs: (string | null)[]) => [...new Set(xs.filter((x): x is string => !!x))]
  const idsV = uniq(ops.map((o) => o.veiculo_id)), idsC = uniq(ops.map((o) => o.cotacao_id))
  const [docs, cv, veics, links, nfes, rebs, cots] = await Promise.all([
    supabase.from('documentacao_operacao').select('operacao_id, tipo, status, numero_documento, encerrado_em, mensagem_erro, atualizado_em, exigido').in('operacao_id', ids),
    supabase.from('operacao_ciot_vpo').select('operacao_id, ciot, ciot_verificador, ciot_status, ciot_ambiente, vpo_idvpo, vpo_valor').in('operacao_id', ids),
    idsV.length ? supabase.from('veiculos').select('id, placa, tipo_veiculo').in('id', idsV) : null,
    // Link do motorista: se a leitura falhar, a posição sai sem ele.
    db.from('links_motorista').select('*').in('operacao_id', ids),
    supabase.from('operacao_nfes').select('operacao_id').in('operacao_id', ids),
    supabase.from('operacao_reboques').select('operacao_id').in('operacao_id', ids),
    idsC.length ? supabase.from('cotacoes').select('id, nf_chave_acesso').in('id', idsC) : null,
  ])
  const linkRows = (links.error ? [] : (links.data ?? [])) as unknown as (LinkOp & { id: string; operacao_id: string })[]
  const eventos = linkRows.length ? (((await db.from('links_motorista_eventos').select('operacao_id, tipo, detalhe, criado_em').in('operacao_id', linkRows.map((l) => l.operacao_id)).order('criado_em', { ascending: false }).limit(1000)).data ?? []) as unknown as { operacao_id: string; tipo: string; detalhe: string | null; criado_em: string }[]) : []
  const docsPor = porOp((docs.data ?? []) as unknown as (DocOp & { operacao_id: string })[])
  const cvPor = new Map(((cv.data ?? []) as unknown as { operacao_id: string }[]).map((r) => [r.operacao_id, r]))
  const veiPor = new Map((veics?.data ?? []).map((v) => [v.id, v]))
  const linkPor = new Map(linkRows.map((l) => [l.operacao_id, l]))
  const evPor = porOp(eventos), nfPor = porOp((nfes.data ?? []) as { operacao_id: string }[]), rebPor = porOp((rebs.data ?? []) as { operacao_id: string }[])
  const comChave = new Set((cots?.data ?? []).filter((c) => c.nf_chave_acesso).map((c) => c.id))
  // Falha de leitura não pode virar "falta nota": sem a resposta, a conta volta a usar só o status.
  const lido = !nfes.error && !rebs.error && !veics?.error && !cots?.error
  const agora = new Date()
  for (const o of ops) {
    const v = veiPor.get(o.veiculo_id ?? ''), link = linkPor.get(o.id) ?? null
    const faltaPreparo = lido ? faltaParaFiscal({ ...o, tipoVeiculo: v?.tipo_veiculo, carretas: rebPor.get(o.id)?.length ?? 0, notas: (nfPor.get(o.id)?.length ?? 0) + (comChave.has(o.cotacao_id ?? '') ? 1 : 0), soNfse: o.tipo_documento_cliente === 'nfse' }) : undefined
    const pos = posicaoOperacao({ ...o, docs: docsPor.get(o.id) ?? [], ciotVpo: (cvPor.get(o.id) ?? null) as never, link, problema: problemaAberto(evPor.get(o.id) ?? []), faltaPreparo }, agora)
    saida.set(o.id, { pos, link, placa: v?.placa ?? null })
  }
  return saida
}
