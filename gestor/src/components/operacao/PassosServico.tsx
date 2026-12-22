import { useEffect, useState } from 'react'
import { supabase } from '@rbr/shared/supabaseClient'
import { formatMoney } from '@rbr/shared/format'
import { passoDaEsteira } from '../../lib/quadros'
import { carregarPosicoes, COLUNAS_POSICAO, type OpBase } from '../../lib/posicaoDb'
import { useAoVivo } from '../../lib/aoVivo'

// Esteira do serviço no topo da Operação/Fiscal (visuais Operacao-Servico e Operacao-Viagem): Cotação → Operação → Fiscal → Liberação → Viagem.
// A etapa vem do status da operação; só apresentação.
const ETAPAS = ['Cotação', 'Operação', 'Fiscal', 'Liberação', 'Viagem']
const POR_STATUS: Record<string, number> = {
  alocando_motorista: 1,
  aguardando_assumir: 1,
  aguardando_aceite_motorista: 1,
  pausada_por_alteracao: 1,
  aguardando_liberacao_fiscal: 2,
  em_emissao: 2,
  devolvida_pelo_fiscal: 2,
  aguardando_liberacao_gestor: 3,
  ordem_liberada: 3,
  // Liberada para coleta: a Liberação já foi feita, a etapa atual é a Viagem.
  liberada_coleta: 4,
  carregando: 4,
  em_transito: 4,
  em_viagem: 4,
  finalizando: 4,
  entregue: 4,
  finalizada: 4,
  fechada: 4,
}

export function etapaDoStatus(status: string): number {
  return POR_STATUS[status] ?? 1
}

// Com a operação informada, o passo sai da posição real (documentos, nota, carreta), a mesma do Quadro: tudo emitido já é Liberação.
export default function PassosServico({ status, operacaoId }: { status: string; operacaoId?: string }) {
  const [real, setReal] = useState<number | null>(null)
  const [vez, setVez] = useState(0)
  useAoVivo(() => setVez((n) => n + 1))
  useEffect(() => {
    if (!operacaoId) return
    let vivo = true
    void supabase.from('operacoes').select(COLUNAS_POSICAO).eq('id', operacaoId).maybeSingle().then(async ({ data }) => {
      if (!data) return
      const m = await carregarPosicoes([data as unknown as OpBase])
      if (vivo) setReal(passoDaEsteira(m.get(operacaoId)?.pos ?? null))
    })
    return () => { vivo = false }
  }, [operacaoId, status, vez])
  const atual = real ?? etapaDoStatus(status)
  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      {ETAPAS.map((e, i) => (
        <span key={e} className="flex items-center gap-1.5">
          {i > 0 && <span className="w-3.5 h-0.5" style={{ background: i <= atual ? '#bfe0cb' : '#e6e8ec' }} />}
          <span
            className="text-[12px] font-extrabold rounded-full px-3 py-1.5 border"
            style={i < atual ? { background: '#e8f5ec', color: '#1a6b3c', borderColor: '#bfe0cb' } : i === atual ? { background: 'var(--ac-suave)', color: 'var(--ac-texto)', borderColor: 'var(--ac)' } : { background: '#fff', color: '#8a91ad', borderColor: '#d5d9e6' }}
          >
            {i < atual ? '✓ ' : ''}
            {e}
          </span>
        </span>
      ))}
    </div>
  )
}

export function FaixaResumo({ itens }: { itens: { rotulo: string; valor: string | number | null | undefined }[] }) {
  return (
    <div className="bg-white border rounded-2xl px-4 py-2.5 flex items-center gap-x-6 gap-y-1 flex-wrap text-[13px]" style={{ borderColor: 'var(--rbr-border)' }}>
      {itens.map((i) => (
        <span key={i.rotulo} style={{ color: 'var(--rbr-muted)' }}>
          {i.rotulo} <b style={{ color: 'var(--rbr-navy-dark)' }}>{i.valor ?? '—'}</b>
        </span>
      ))}
    </div>
  )
}

export const moeda = formatMoney
