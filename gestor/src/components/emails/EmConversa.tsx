import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import type { ItemTrab } from '../../lib/prospeccaoTrab'
import { etapaDe, proximoPasso, ultimoContato, type ItemMeu } from '../../lib/radarVendedor'
import { lerMinhas } from '../../lib/radarVendedorDb'
import { useAoVivo } from '../../lib/aoVivo'
import Ficha from '../prospeccao/Ficha'
import { AC_TEXTO, LINHA, MUDO, campo } from '../prospeccao/estilo'

/** Empresas que já falaram com a gente (atenderam ou responderam), por qualquer canal. Quem ainda não respondeu fica na Prospecção. */
export default function EmConversa({ aviso, prospeccao }: { aviso: (m: string) => void; prospeccao: boolean }) {
  const [itens, setItens] = useState<ItemMeu[] | null>(null)
  const [erro, setErro] = useState('')
  const [q, setQ] = useState('')
  const [sel, setSel] = useState<string | null>(null)
  const ler = useCallback(async () => { try { setItens((await lerMinhas(false)).itens.filter((i) => etapaDe(i) === 'conversa')); setErro('') } catch (e) { setErro(e instanceof Error ? e.message : 'Não consegui ler as empresas.') } }, [])
  useEffect(() => { void ler() }, [ler])
  useAoVivo(() => void ler())
  const agora = new Date()
  const lista = (itens ?? []).filter((i) => i.empresa.toLowerCase().includes(q.trim().toLowerCase()))
  const achada = itens?.find((i) => i.cnpj === sel)
  return (
    <section aria-label="Clientes em conversa" className="flex flex-col">
      <div className="p-3 flex gap-3 items-center flex-wrap border-b" style={{ borderColor: LINHA }}>
        <p className="text-[13px] flex-1 basis-[260px]" style={{ color: MUDO }}>Quem atendeu ou respondeu. {prospeccao && <>Quem ainda não respondeu fica na <Link to="/prospeccao" className="underline" style={{ color: AC_TEXTO }}>Prospecção</Link>.</>}</p>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar empresa" aria-label="Buscar empresa em conversa" className={`${campo} w-full sm:w-[220px]`} style={{ borderColor: LINHA }} />
      </div>
      {erro && <p role="alert" className="p-4 text-[13px]">{erro}</p>}
      {!itens && !erro && <p className="p-4 text-[13px]" style={{ color: MUDO }}>Carregando…</p>}
      {itens && lista.length === 0 && <p className="p-4 text-[13px]" style={{ color: MUDO }}>{q ? 'Nenhuma empresa com esse nome.' : 'Ninguém em conversa agora. Quando uma empresa atender ou responder, ela aparece aqui.'}</p>}
      <ul>{lista.map((i) => <li key={i.cnpj} className="border-b" style={{ borderColor: LINHA }}>
        <button type="button" onClick={() => setSel(i.cnpj)} className="w-full text-left px-4 py-3 grid gap-x-4 gap-y-0.5 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1.4fr)_auto] items-center hover:bg-[#f7f8fa]">
          <span className="min-w-0"><b className="block text-[14px] font-semibold truncate">{i.empresa}</b><small className="block text-[13px] truncate" style={{ color: MUDO }}>{[i.municipio, i.segmento].filter(Boolean).join(' · ')}</small></span>
          <span className="min-w-0 text-[13px]"><span className="block">{ultimoContato(i, agora)}</span>{i.ultima_anotacao && <small className="block text-[13px] truncate" style={{ color: MUDO }}>{i.ultima_anotacao}</small>}</span>
          <span className="text-[13px] font-semibold">{proximoPasso(i, agora)}</span>
        </button></li>)}</ul>
      {achada && <Ficha i={achada as ItemTrab} minha onFechar={() => setSel(null)} onPegar={() => undefined} onFeito={() => { setSel(null); void ler() }} aviso={aviso} podeEditar={achada.meu} />}
    </section>
  )
}
