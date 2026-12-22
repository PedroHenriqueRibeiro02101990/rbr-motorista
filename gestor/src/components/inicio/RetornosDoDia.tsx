import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { lerRetornos, type Retorno } from '../../lib/prospeccaoTrabDb'
import { textoRetorno } from '../../lib/prospeccaoTrab'

/** "Ligar depois" marcado na Prospecção: aparece no Início quando chega o dia. Sem retorno para hoje (ou sem acesso), não mostra nada. */
export default function RetornosDoDia({ onTotal }: { onTotal?: (n: number) => void }) {
  const [itens, setItens] = useState<Retorno[]>([])
  useEffect(() => {
    let vivo = true
    void lerRetornos().then((r) => { if (!vivo) return; setItens(r); onTotal?.(r.filter((i) => { const t = textoRetorno(i, new Date()); return t && t.tom !== 'futuro' }).length) }, () => { if (vivo) onTotal?.(0) })
    return () => { vivo = false }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const agora = new Date()
  const doDia = itens.map((i) => ({ i, r: textoRetorno(i, agora) })).filter((x) => x.r && x.r.tom !== 'futuro')
  if (doDia.length === 0) return null
  return (
    <section className="bg-white border rounded-2xl px-4 py-3" style={{ borderColor: 'var(--linha)' }} aria-label="Ligar de novo hoje">
      <h2 className="text-[14px] font-bold">Ligar de novo hoje <span className="font-normal" style={{ color: 'var(--mudo)' }}>· {doDia.length}</span></h2>
      {doDia.slice(0, 5).map(({ i, r }) => (
        <Link key={i.cnpj} to={`/prospeccao?empresa=${i.cnpj}`} className="flex items-center gap-3 py-2 border-t mt-2 first-of-type:mt-2" style={{ borderColor: 'var(--linha)' }}>
          <span className="flex-1 min-w-0">
            <b className="block text-[13px] truncate">{i.empresa}</b>
            <small className="block truncate" style={{ color: 'var(--mudo)' }}>{[i.municipio && `${i.municipio} ${i.uf ?? ''}`.trim(), i.responsavel_nome?.split(' ')[0]].filter(Boolean).join(' · ')}</small>
          </span>
          <span className="text-[12px] font-semibold rounded-full px-2.5 py-0.5 whitespace-nowrap" style={r!.tom === 'vencido' ? { background: '#fbe9e9', color: '#9a2a2a' } : { background: 'var(--ac-suave)', color: 'var(--ac-texto)' }}>{r!.texto}</span>
          <span aria-hidden style={{ color: '#b4bac6' }}>›</span>
        </Link>
      ))}
      {doDia.length > 5 && <Link to="/prospeccao" className="block text-[12px] underline pt-2 border-t" style={{ color: 'var(--mudo)', borderColor: 'var(--linha)' }}>Ver os outros {doDia.length - 5}</Link>}
    </section>
  )
}
