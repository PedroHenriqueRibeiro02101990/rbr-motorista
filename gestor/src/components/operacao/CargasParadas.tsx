import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAoVivo } from '../../lib/aoVivo'
import type { CargaDia } from '../../lib/cargasDoDia'
import { comPendencia, lerCargasDoDia } from '../../lib/cargasDoDiaDb'

// Início da Operação e do Fiscal: cargas que dependem de alguém da equipe para andar (assumir, motorista, documento, link, liberação,
// canhoto, baixa). Some sozinha quando a pessoa resolve. O Início do gestor mostra o mesmo dentro do cartão de pendências.
export default function CargasParadas() {
  const [linhas, setLinhas] = useState<CargaDia[]>([])
  const [todas, setTodas] = useState(false)
  const ler = useCallback(() => lerCargasDoDia().then((l) => setLinhas(comPendencia(l)), () => {}), [])
  useEffect(() => { void ler() }, [ler])
  useAoVivo(() => void ler())
  if (!linhas.length) return null
  return (
    <section className="bg-white border rounded-2xl overflow-hidden" style={{ borderColor: 'var(--linha)' }}>
      <div className="px-4 py-3 text-[14px] font-semibold" style={{ color: 'var(--tinta)' }}>Para a carga andar <span className="font-normal" style={{ color: 'var(--mudo)' }}>· {linhas.length}</span></div>
      {(todas ? linhas : linhas.slice(0, 6)).map((l) => (
        <Link key={l.id} to={`/${l.pendencia!.onde}?op=${l.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 border-t hover:bg-[#fafbfc]" style={{ borderColor: 'var(--linha)' }}>
          <span className="min-w-0">
            <span className="block text-[14px] font-semibold truncate" style={{ color: 'var(--tinta)' }}>{l.cliente}</span>
            <span className="block text-[12px] truncate" style={{ color: 'var(--mudo)' }}>{l.origem} → {l.destino}</span>
          </span>
          <span className="text-[13px] font-semibold text-right max-w-[60%]" style={{ color: l.pendencia!.peso === 0 ? '#b42318' : 'var(--ac-texto)' }}>{l.pendencia!.texto}</span>
        </Link>
      ))}
      {linhas.length > 6 && <button type="button" onClick={() => setTodas((v) => !v)} className="block w-full text-left px-4 py-2.5 border-t text-[13px] font-semibold" style={{ borderColor: 'var(--linha)', color: 'var(--ac-texto)' }}>{todas ? 'Mostrar menos' : `Ver as outras ${linhas.length - 6}`}</button>}
    </section>
  )
}
