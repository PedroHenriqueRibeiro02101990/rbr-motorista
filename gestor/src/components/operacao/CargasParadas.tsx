import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '@rbr/shared/supabaseClient'
import { carregarPosicoes, COLUNAS_POSICAO, type OpBase } from '../../lib/posicaoDb'
import { continuarCarga } from '../../lib/continuarCarga'
import { useAoVivo } from '../../lib/aoVivo'

// Início: cargas que dependem de alguém da equipe para andar (link, liberação, canhoto, baixa). Some sozinha quando a pessoa resolve.
type Linha = { id: string; cliente: string; rota: string; resumo: string; desde: string }
const PESO: Record<string, number> = { liberar_e_link: 0, liberar: 0, canhoto: 1, baixa: 2, link: 3 }

export default function CargasParadas() {
  const [linhas, setLinhas] = useState<Linha[]>([])
  const ler = useCallback(async () => {
    const { data } = await supabase.from('operacoes').select(`${COLUNAS_POSICAO}, clientes(razao_social, nome_fantasia), cotacoes!operacoes_cotacao_id_fkey(cidade_origem, cidade_destino)`)
      .not('pessoa_alocada_id', 'is', null).not('status', 'in', '(cancelada,fechada,finalizada)').eq('eh_teste', false).is('deleted_at', null).order('updated_at', { ascending: true }).limit(200)
    const ops = (data ?? []) as unknown as (OpBase & { clientes: { razao_social: string | null; nome_fantasia: string | null } | null; cotacoes: { cidade_origem: string | null; cidade_destino: string | null } | null })[]
    const m = await carregarPosicoes(ops)
    setLinhas(ops.flatMap((o) => {
      const p = m.get(o.id), c = p ? continuarCarga(p.pos, p.link) : null
      if (!c || c.acao === 'esperar') return []
      return [{ id: o.id, cliente: o.clientes?.nome_fantasia || o.clientes?.razao_social || 'Cliente', rota: `${o.cotacoes?.cidade_origem ?? '?'} → ${o.cotacoes?.cidade_destino ?? '?'}`, resumo: c.resumo, desde: o.updated_at, peso: PESO[c.acao] ?? 9 }]
    }).sort((a, b) => a.peso - b.peso || a.desde.localeCompare(b.desde)))
  }, [])
  useEffect(() => { void ler() }, [ler])
  useAoVivo(() => void ler())
  if (!linhas.length) return null
  return (
    <section className="bg-white border rounded-2xl overflow-hidden" style={{ borderColor: 'var(--linha)' }}>
      <div className="px-4 py-3 text-[14px] font-semibold" style={{ color: 'var(--tinta)' }}>Para a carga andar <span className="font-normal" style={{ color: 'var(--mudo)' }}>· {linhas.length}</span></div>
      {linhas.slice(0, 6).map((l) => (
        <Link key={l.id} to={`/operacoes?op=${l.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 border-t hover:bg-[#fafbfc]" style={{ borderColor: 'var(--linha)' }}>
          <span className="min-w-0">
            <span className="block text-[14px] font-semibold truncate" style={{ color: 'var(--tinta)' }}>{l.cliente}</span>
            <span className="block text-[12px] truncate" style={{ color: 'var(--mudo)' }}>{l.rota}</span>
          </span>
          <span className="text-[13px] font-semibold text-right" style={{ color: 'var(--ac-texto)' }}>{l.resumo.charAt(0).toUpperCase() + l.resumo.slice(1)}</span>
        </Link>
      ))}
      {linhas.length > 6 && <Link to="/operacoes" className="block px-4 py-2.5 border-t text-[13px] font-semibold" style={{ borderColor: 'var(--linha)', color: 'var(--ac-texto)' }}>Ver todas em Operações</Link>}
    </section>
  )
}
