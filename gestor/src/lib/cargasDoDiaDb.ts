import { supabase } from '@rbr/shared/supabaseClient'
import { carregarPosicoes, COLUNAS_POSICAO, type OpBase } from './posicaoDb'
import { pendenciaDaCarga } from './situacaoCarga'
import type { CargaDia } from './cargasDoDia'

type Linha = OpBase & { clientes: { razao_social: string | null; nome_fantasia: string | null } | null; cotacoes: { cidade_origem: string | null; cidade_destino: string | null } | null }

/** Todas as cargas abertas, com a mesma posição do Quadro. Lança erro se não conseguir ler: a tela não pode dizer "nada pendente" sem saber. */
export async function lerCargasDoDia(): Promise<CargaDia[]> {
  const { data, error } = await supabase.from('operacoes').select(`${COLUNAS_POSICAO}, clientes(razao_social, nome_fantasia), cotacoes!operacoes_cotacao_id_fkey(cidade_origem, cidade_destino)`)
    .not('status', 'in', '(cancelada,fechada,finalizada)').eq('eh_teste', false).is('deleted_at', null).order('updated_at', { ascending: true }).limit(200)
  if (error) throw new Error(error.message)
  const ops = (data ?? []) as unknown as Linha[]
  const m = await carregarPosicoes(ops)
  return ops.map((o) => {
    const p = m.get(o.id)
    return {
      id: o.id, status: o.status, cliente: o.clientes?.nome_fantasia || o.clientes?.razao_social || 'Cliente', origem: o.cotacoes?.cidade_origem ?? '?', destino: o.cotacoes?.cidade_destino ?? '?',
      pos: p?.pos ?? null, pendencia: pendenciaDaCarga(p?.pos, p?.link), coleta_prevista: o.coleta_prevista ?? null, entrega_prevista: o.entrega_prevista ?? null, desde: o.updated_at,
    }
  })
}
/** As que dependem de alguém da equipe, a mais urgente primeiro. */
export const comPendencia = (l: CargaDia[]) => l.filter((c) => c.pendencia).sort((a, b) => a.pendencia!.peso - b.pendencia!.peso || a.desde.localeCompare(b.desde))
