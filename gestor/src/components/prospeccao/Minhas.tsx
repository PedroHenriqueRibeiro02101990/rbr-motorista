import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import type { ItemTrab } from '../../lib/prospeccaoTrab'
import { ETAPAS_MINHAS, aberta, etapaDe, proximoPasso, ultimoContato, type EtapaMinha, type ItemMeu, type NumerosMeus } from '../../lib/radarVendedor'
import { lerMinhas } from '../../lib/radarVendedorDb'
import { AC, AC_TEXTO, LINHA, MUDO, TINTA, campo, notaTxt } from './estilo'
import { useAoVivo } from '../../lib/aoVivo'
import Ficha from './Ficha'

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Minhas empresas: em que pé está cada uma e o próximo passo. O gestor pode ver as de toda a equipe. */
export default function Minhas({ gestor, empresa, onRadar }: { gestor: boolean; empresa: string | null; onRadar: () => void }) {
  const [d, setD] = useState<{ itens: ItemMeu[]; numeros: NumerosMeus } | null>(null)
  const [erro, setErro] = useState('')
  const [msg, setMsg] = useState('')
  const [todos, setTodos] = useState(false)
  const [etapa, setEtapa] = useState<EtapaMinha | null>(null)
  const [q, setQ] = useState('')
  const [sel, setSel] = useState<string | null>(empresa)

  const ler = useCallback(async () => {
    try { setD(await lerMinhas(todos)); setErro('') } catch (e) { setErro(e instanceof Error ? e.message : 'Não consegui ler as empresas.') }
  }, [todos])
  useEffect(() => { void ler() }, [ler])
  useAoVivo(() => void ler())
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(''), 4000); return () => clearTimeout(t) }, [msg])
  const achada = d?.itens.find((i) => i.cnpj === sel)
  // o link era de uma empresa de outra pessoa: o gestor abre na lista de todos
  useEffect(() => { if (gestor && d && !todos && sel && sel === empresa && !achada) setTodos(true) }, [gestor, d, todos, sel, empresa, achada])

  if (!d) return erro ? <div role="alert" className="rounded-[10px] px-4 py-3 text-sm" style={{ background: '#fdecec', color: '#8a1c1c' }}>{erro}</div> : <div className="text-sm" style={{ color: MUDO }}>Carregando…</div>
  const agora = new Date()
  const busca = semAcento(q.trim())
  const conta = (e: EtapaMinha) => d.itens.filter((i) => etapaDe(i) === e).length
  // sem etapa escolhida, ficam de fora as encerradas e as que já falaram com a gente (essas seguem em Conversas)
  const itens = d.itens.filter((i) => (busca || (etapa ? etapaDe(i) === etapa : !['encerrada', 'conversa'].includes(etapaDe(i)))) && (!busca || semAcento([i.empresa, i.municipio, i.segmento, i.responsavel_nome].join(' ')).includes(busca)))
  const ordem = (i: ItemMeu) => (i.status === 'ligar_depois' && i.retornar_em && Date.parse(i.retornar_em) <= agora.getTime() ? 0 : 1 + ETAPAS_MINHAS.findIndex((e) => e.id === etapaDe(i)))
  itens.sort((a, b) => ordem(a) - ordem(b) || (b.nota ?? -1) - (a.nota ?? -1))
  const numeros: [number, string][] = [[d.numeros.hoje, 'contatos hoje'], [d.numeros.contatos, 'contatos em 7 dias'], [d.numeros.conversas, 'conversas em 7 dias'], [d.numeros.leads, 'viraram lead em 7 dias']]
  const naoAchou = empresa && sel === empresa && !achada && (todos || !gestor)
  return (
    <div className="flex flex-col gap-3">
      <section className="bg-white rounded-[18px] border grid grid-cols-2 lg:grid-cols-4" style={{ borderColor: LINHA, boxShadow: '0 6px 20px rgba(31,36,48,.06)' }} aria-label={todos ? 'Números da equipe' : 'Meus números'}>
        {numeros.map(([n, t], k) => <div key={t} className={`px-5 py-4 ${k % 2 ? 'border-l' : ''} ${k === 2 ? 'lg:border-l' : ''} ${k > 1 ? 'border-t lg:border-t-0' : ''}`} style={{ borderColor: LINHA }}><b className="block text-[28px] leading-none tabular-nums" style={{ fontFamily: 'Archivo, sans-serif' }}>{n}</b><span className="text-[13px]" style={{ color: MUDO }}>{t}</span></div>)}
      </section>
      <div className="flex gap-1.5 flex-wrap items-center">
        {ETAPAS_MINHAS.map((e) => { if (e.id === 'conversa') return <Link key={e.id} to="/conversas?ver=clientes" className="rounded-full px-3 py-1.5 text-[13px] font-semibold border bg-white flex items-center gap-2" style={{ borderColor: LINHA, color: TINTA }}><i aria-hidden className="w-2 h-2 rounded-full" style={{ background: e.cor }} />{e.nome} <span className="font-normal" style={{ color: MUDO }}>{conta(e.id)} em Conversas ›</span></Link>
          const on = etapa === e.id && !busca; return (
          <button key={e.id} type="button" aria-pressed={on} onClick={() => { setQ(''); setEtapa(on ? null : e.id) }} className="rounded-full px-3 py-1.5 text-[13px] font-semibold border flex items-center gap-2" style={on ? { background: 'var(--ac-suave)', borderColor: AC, color: AC_TEXTO } : { background: '#fff', borderColor: LINHA, color: TINTA }}>
            <i aria-hidden className="w-2 h-2 rounded-full" style={{ background: e.cor }} />{e.nome} <span className="font-normal" style={{ color: MUDO }}>{conta(e.id)}</span></button>) })}
        <span className="flex items-center gap-3 flex-wrap w-full sm:w-auto sm:ml-auto">
          {gestor && <label className="text-[13px] flex items-center gap-1.5"><input type="checkbox" checked={todos} onChange={(e) => setTodos(e.target.checked)} />Toda a equipe</label>}
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar nas minhas" aria-label="Buscar nas minhas empresas" className={`${campo} flex-1 sm:w-[210px]`} style={{ borderColor: LINHA }} />
        </span>
      </div>
      {erro && <div role="alert" className="rounded-[10px] px-4 py-3 text-sm" style={{ background: '#fdecec', color: '#8a1c1c' }}>{erro}</div>}
      {naoAchou && <div role="status" className="rounded-[10px] px-4 py-2 text-[13px] font-semibold" style={{ background: '#fbefd6', color: '#8a5f14' }}>A empresa desse link não está {gestor ? 'com ninguém da equipe' : 'com você'} agora.</div>}
      <section className="bg-white rounded-[18px] border overflow-hidden" style={{ borderColor: LINHA }} aria-label="Empresas">
        {itens.length === 0 && <div className="p-6 text-center">
          <p className="text-[14px]" style={{ color: MUDO }}>{d.itens.length === 0 ? 'Você ainda não pegou nenhuma empresa.' : 'Nenhuma empresa aqui.'}</p>
          {d.itens.length === 0 && <button type="button" onClick={onRadar} className="rounded-[12px] px-6 py-3 mt-3 text-[15px] font-semibold text-white" style={{ background: AC }}>Escolher no Radar</button>}
        </div>}
        <ul>{itens.map((i, k) => <li key={i.cnpj} style={{ borderTop: k ? `1px solid ${LINHA}` : undefined }}><LinhaMinha i={i} agora={agora} equipe={todos} onAbrir={() => setSel(i.cnpj)} /></li>)}</ul>
      </section>
      {achada && aberta(achada) && <Ficha i={achada as ItemTrab} minha onFechar={() => setSel(null)} onPegar={() => undefined} onFeito={() => { setSel(null); void ler() }} aviso={setMsg} podeEditar={achada.meu} />}
      {msg && <div role="status" className="fixed bottom-14 left-1/2 -translate-x-1/2 px-4 py-2 rounded-[10px] text-sm font-semibold text-white z-[60]" style={{ background: TINTA }}>{msg}</div>}
    </div>
  )
}

function LinhaMinha({ i, agora, equipe, onAbrir }: { i: ItemMeu; agora: Date; equipe: boolean; onAbrir: () => void }) {
  const e = ETAPAS_MINHAS.find((x) => x.id === etapaDe(i))!
  const atrasada = i.status === 'ligar_depois' && !!i.retornar_em && Date.parse(i.retornar_em) <= agora.getTime()
  const classe = 'w-full text-left grid gap-x-4 gap-y-1 px-4 py-3 items-center grid-cols-[38px_minmax(0,1fr)_auto] lg:grid-cols-[38px_minmax(0,1.3fr)_130px_minmax(0,1.2fr)_minmax(0,1fr)_14px]'
  const dentro = <>
    <span className="text-[17px] font-bold tabular-nums" aria-label={`Nota ${notaTxt(i.nota)} de 10`} style={{ fontFamily: 'Archivo, sans-serif' }}>{notaTxt(i.nota)}</span>
    <span className="min-w-0"><b className="block text-[14px] font-semibold truncate">{i.empresa}</b><small className="block text-[13px] truncate" style={{ color: MUDO }}>{[i.municipio, i.segmento, equipe && i.responsavel_nome].filter(Boolean).join(' · ')}</small></span>
    <span className="text-[13px] font-semibold flex items-center gap-2 whitespace-nowrap"><i aria-hidden className="w-2 h-2 rounded-full" style={{ background: e.cor }} />{e.nome}</span>
    <span className="hidden lg:block min-w-0 text-[13px]"><span className="block">{ultimoContato(i, agora)}</span>{i.ultima_anotacao && <small className="block text-[13px] truncate" style={{ color: MUDO }}>{i.ultima_anotacao}</small>}</span>
    <span className="col-start-2 col-span-2 lg:col-auto text-[13px] font-semibold" style={{ color: atrasada ? '#9a2a2a' : e.id === 'encerrada' ? MUDO : TINTA }}>{proximoPasso(i, agora)}</span>
    <span aria-hidden className="hidden lg:block" style={{ color: '#b4bac6' }}>{e.id === 'encerrada' ? '' : '›'}</span>
  </>
  if (i.status === 'virou_lead') return <Link to="/quadros?q=comercial" className={`${classe} hover:bg-[#f7f8fa]`}>{dentro}</Link>
  if (!aberta(i)) return <div className={classe}>{dentro}</div>
  return <button type="button" onClick={onAbrir} className={`${classe} hover:bg-[#f7f8fa]`}>{dentro}</button>
}
