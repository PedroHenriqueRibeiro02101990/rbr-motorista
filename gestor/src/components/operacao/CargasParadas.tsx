import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '@rbr/shared/supabaseClient'
import { carregarPosicoes, COLUNAS_POSICAO, type OpBase } from '../../lib/posicaoDb'
import { pendenciaDaCarga } from '../../lib/situacaoCarga'
import { useAoVivo } from '../../lib/aoVivo'

// Início: cargas que dependem de alguém da equipe para andar (assumir, motorista, documento, link, liberação, canhoto, baixa).
// Some sozinha quando a pessoa resolve. `onTotal` conta para o Início poder dizer, de verdade, se há algo esperando.
type Linha = { id: string; para: string; cliente: string; rota: string; texto: string; perigo: boolean; peso: number; desde: string }
const ENCERRADAS = '(cancelada,fechada,finalizada)'

export default function CargasParadas({ onTotal }: { onTotal?: (n: number | 'erro') => void }) {
  const [linhas, setLinhas] = useState<Linha[]>([])
  const [todas, setTodas] = useState(false)
  const avisar = useRef(onTotal)
  avisar.current = onTotal
  const ler = useCallback(async () => {
    const { data, error } = await supabase.from('operacoes').select(`${COLUNAS_POSICAO}, clientes(razao_social, nome_fantasia), cotacoes!operacoes_cotacao_id_fkey(cidade_origem, cidade_destino)`)
      .not('status', 'in', ENCERRADAS).eq('eh_teste', false).is('deleted_at', null).order('updated_at', { ascending: true }).limit(200)
    if (error) return avisar.current?.('erro')
    const ops = (data ?? []) as unknown as (OpBase & { clientes: { razao_social: string | null; nome_fantasia: string | null } | null; cotacoes: { cidade_origem: string | null; cidade_destino: string | null } | null })[]
    const m = await carregarPosicoes(ops)
    const l = ops.flatMap((o) => {
      const p = m.get(o.id), c = pendenciaDaCarga(p?.pos, p?.link)
      if (!c) return []
      return [{ id: o.id, para: `/${c.onde}?op=${o.id}`, cliente: o.clientes?.nome_fantasia || o.clientes?.razao_social || 'Cliente', rota: `${o.cotacoes?.cidade_origem ?? '?'} → ${o.cotacoes?.cidade_destino ?? '?'}`, texto: c.texto, perigo: c.peso === 0, peso: c.peso, desde: o.updated_at }]
    }).sort((a, b) => a.peso - b.peso || a.desde.localeCompare(b.desde))
    setLinhas(l)
    avisar.current?.(l.length)
  }, [])
  useEffect(() => { void ler() }, [ler])
  useAoVivo(() => void ler())
  if (!linhas.length) return null
  return (
    <section className="bg-white border rounded-2xl overflow-hidden" style={{ borderColor: 'var(--linha)' }}>
      <div className="px-4 py-3 text-[14px] font-semibold" style={{ color: 'var(--tinta)' }}>Para a carga andar <span className="font-normal" style={{ color: 'var(--mudo)' }}>· {linhas.length}</span></div>
      {(todas ? linhas : linhas.slice(0, 6)).map((l) => (
        <Link key={l.id} to={l.para} className="flex items-center justify-between gap-3 px-4 py-2.5 border-t hover:bg-[#fafbfc]" style={{ borderColor: 'var(--linha)' }}>
          <span className="min-w-0">
            <span className="block text-[14px] font-semibold truncate" style={{ color: 'var(--tinta)' }}>{l.cliente}</span>
            <span className="block text-[12px] truncate" style={{ color: 'var(--mudo)' }}>{l.rota}</span>
          </span>
          <span className="text-[13px] font-semibold text-right max-w-[60%]" style={{ color: l.perigo ? '#b42318' : 'var(--ac-texto)' }}>{l.texto}</span>
        </Link>
      ))}
      {linhas.length > 6 && <button type="button" onClick={() => setTodas((v) => !v)} className="block w-full text-left px-4 py-2.5 border-t text-[13px] font-semibold" style={{ borderColor: 'var(--linha)', color: 'var(--ac-texto)' }}>{todas ? 'Mostrar menos' : `Ver as outras ${linhas.length - 6}`}</button>}
    </section>
  )
}
