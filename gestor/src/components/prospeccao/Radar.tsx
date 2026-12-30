import { useEffect, useRef, useState } from 'react'
import { SEGMENTOS_RADAR } from '../../lib/radar'
import { FILTROS_RADAR, POR_PAGINA, motivos, nomeCidade, textoPegou, type EmpresaRadar, type FiltrosRadar, type RespostaRadar } from '../../lib/radarVendedor'
import { buscarRadar, pegarVarias } from '../../lib/radarVendedorDb'
import { lerEnvio } from '../../lib/prospeccaoTrabDb'
import { AC, AC_TEXTO, LINHA, MUDO, TINTA, campo, notaTxt } from './estilo'
import Mapa from './Mapa'

// Radar do vendedor (pedido do Pedro, 22/12): escolher, nas empresas livres da base, com quem trabalhar.
// Aqui não aparece telefone nem e-mail: só depois de pegar. Chaves, robôs, limites e bloqueios continuam só no Controle.
const milhar = (n: number) => n.toLocaleString('pt-BR')
const chip = 'rounded-full px-3 py-1.5 text-[13px] font-semibold border whitespace-nowrap'
const corChip = (on: boolean) => (on ? { background: 'var(--ac-suave)', borderColor: AC, color: AC_TEXTO } : { background: '#fff', borderColor: LINHA, color: TINTA })

export default function Radar({ onPegou }: { onPegou: (jaComeca: boolean) => void }) {
  const [f, setF] = useState<FiltrosRadar>(FILTROS_RADAR)
  const [q, setQ] = useState('')
  const [r, setR] = useState<RespostaRadar | null>(null)
  const [erro, setErro] = useState('')
  const [buscando, setBuscando] = useState(true)
  const [sel, setSel] = useState<string[]>([])
  const [ia, setIa] = useState(true)
  const [semIa, setSemIa] = useState(false) // ninguém atende a fila da IA: não promete o e-mail escrito
  useEffect(() => { void lerEnvio().then((e) => setSemIa(e.ia_ligada?.primeiro_contato === false)) }, [])
  const [maisSeg, setMaisSeg] = useState(false)
  const [pegando, setPegando] = useState(false)
  const [aviso, setAviso] = useState('')
  const [versao, setVersao] = useState(0)
  const pedido = useRef(0)

  useEffect(() => { const t = setTimeout(() => setF((x) => (x.q === q.trim() ? x : { ...x, q: q.trim(), pagina: 1 })), 350); return () => clearTimeout(t) }, [q])
  useEffect(() => {
    const n = ++pedido.current
    setBuscando(true)
    buscarRadar(f).then((x) => { if (n === pedido.current) { setR(x); setErro('') } })
      .catch((e) => { if (n === pedido.current) setErro(e instanceof Error ? e.message : 'Não consegui buscar.') })
      .finally(() => { if (n === pedido.current) setBuscando(false) })
  }, [f, versao])

  const muda = (p: Partial<FiltrosRadar>) => setF((x) => ({ ...x, ...p, pagina: 1 }))
  const alterna = (l: string[], v: string) => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v])
  const vagas = r?.vagas ?? 0, teto = Math.min(vagas, 30)
  const itens = r?.itens ?? []
  const marcar = (c: string) => setSel((s) => (s.includes(c) ? s.filter((x) => x !== c) : s.length >= teto ? s : [...s, c]))
  const melhores = itens.map((i) => i.cnpj).filter((c) => !sel.includes(c)).slice(0, Math.min(10, teto - sel.length))
  const filtrou = JSON.stringify({ ...f, pagina: 1 }) !== JSON.stringify(FILTROS_RADAR)
  const segs = SEGMENTOS_RADAR.map((s) => ({ ...s, n: r?.segmentos[s.slug] ?? 0 })).filter((s) => s.n > 0 || f.segmentos.includes(s.slug)).sort((a, b) => b.n - a.n)
  const segsVisiveis = maisSeg ? segs : segs.filter((s, k) => k < 6 || f.segmentos.includes(s.slug))
  const cidades = [...(r?.cidades ?? [])].sort((a, b) => b.n - a.n)
  const paginas = Math.max(1, Math.ceil((r?.total ?? 0) / POR_PAGINA))

  async function pegar(jaComeca: boolean) {
    setPegando(true)
    try {
      const x = await pegarVarias(sel, ia && !semIa)
      setSel([])
      if (x.pegas > 0 && jaComeca) return onPegou(true)
      setAviso(textoPegou(x)); setVersao((v) => v + 1)
    } catch (e) { setAviso(e instanceof Error ? e.message : 'Não deu certo.') } finally { setPegando(false) }
  }

  const btn = 'rounded-[12px] px-5 py-2.5 text-[14px] font-semibold disabled:opacity-50'
  return (
    <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(340px,400px)_minmax(0,1fr)] lg:items-start">
      <section className="bg-white rounded-[18px] border p-4 min-w-0 lg:sticky lg:top-[70px]" style={{ borderColor: LINHA, boxShadow: '0 6px 20px rgba(31,36,48,.06)' }} aria-label="Onde estão as empresas">
        <div className="max-w-[360px] mx-auto"><Mapa cidades={r?.cidades ?? []} raio={f.raio} marcadas={f.cidades} buscando={buscando} onCidade={(c) => muda({ cidades: alterna(f.cidades, c) })} /></div>
        <div className="flex rounded-[12px] p-1 mt-2" style={{ background: '#f0f2f5' }} role="group" aria-label="Distância de São Paulo">
          {[25, 50, 100, 150].map((k) => <button key={k} type="button" aria-pressed={f.raio === k} onClick={() => muda({ raio: k })} className="flex-1 rounded-[9px] py-1.5 text-[13px] font-semibold" style={f.raio === k ? { background: '#fff', color: AC_TEXTO, boxShadow: '0 1px 3px rgba(31,36,48,.14)' } : { color: MUDO }}>{k} km</button>)}
        </div>
        <div className="flex gap-1.5 overflow-x-auto pt-3 pb-1" aria-label="Cidades">
          {[...cidades.filter((c) => f.cidades.includes(c.cidade)), ...cidades.filter((c) => !f.cidades.includes(c.cidade)).slice(0, 12)].map((c) => {
            const on = f.cidades.includes(c.cidade)
            return <button key={c.cidade} type="button" aria-pressed={on} onClick={() => muda({ cidades: alterna(f.cidades, c.cidade) })} className={chip} style={corChip(on)}>{nomeCidade(c.cidade)} <span className="font-normal" style={{ color: on ? AC_TEXTO : MUDO }}>{milhar(c.n)}{on ? ' ✕' : ''}</span></button>
          })}
        </div>
      </section>

      <div className="flex flex-col gap-3 min-w-0">
        <section className="bg-white rounded-[18px] border p-4 flex flex-col gap-3" style={{ borderColor: LINHA }} aria-label="Filtros">
          <div className="flex gap-2 flex-wrap">
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Empresa ou o que ela faz: ração, estrutura, tinta" aria-label="Buscar empresa" className={`${campo} flex-1 basis-[220px] min-w-0`} style={{ borderColor: LINHA }} />
            <select value={f.nota} onChange={(e) => muda({ nota: Number(e.target.value) })} className={campo} style={{ borderColor: LINHA }} aria-label="Nota mínima"><option value={0}>Qualquer nota</option><option value={60}>Nota 6 ou mais</option><option value={70}>Nota 7 ou mais</option><option value={80}>Nota 8 ou mais</option></select>
          </div>
          <div className="flex gap-1.5 overflow-x-auto sm:flex-wrap" role="group" aria-label="O que ela precisa ter">
            {([['email', 'Com e-mail'], ['whatsapp', 'Com WhatsApp'], ['fora_sp', 'Vende para outros estados'], ['exporta', 'Exporta']] as const).map(([k, t]) => <button key={k} type="button" aria-pressed={f[k]} onClick={() => muda({ [k]: !f[k] })} className={chip} style={corChip(f[k])}>{t}</button>)}
          </div>
          <div className="flex gap-1.5 overflow-x-auto sm:flex-wrap items-center" role="group" aria-label="Segmentos">
            {segsVisiveis.map((s) => { const on = f.segmentos.includes(s.slug); return <button key={s.slug} type="button" aria-pressed={on} onClick={() => muda({ segmentos: alterna(f.segmentos, s.slug) })} className={chip} style={corChip(on)}>{s.label} <span className="font-normal" style={{ color: on ? AC_TEXTO : MUDO }}>{milhar(s.n)}</span></button> })}
            <button type="button" onClick={() => setMaisSeg((x) => !x)} className="text-[13px] font-semibold px-2 py-1.5 whitespace-nowrap" style={{ color: AC_TEXTO }}>{maisSeg ? 'Menos segmentos' : 'Todos os segmentos'}</button>
          </div>
        </section>

        {erro && <div role="alert" className="rounded-[10px] px-4 py-3 text-sm" style={{ background: '#fdecec', color: '#8a1c1c' }}>{erro}</div>}
        {aviso && <div role="status" className="rounded-[12px] px-4 py-3 text-[14px] font-semibold flex items-center gap-3 flex-wrap" style={{ background: 'var(--ac-suave)', color: AC_TEXTO }}><span className="flex-1 basis-[200px]">{aviso}</span><button type="button" onClick={() => onPegou(false)} className="underline">Ver minhas empresas</button><button type="button" aria-label="Fechar aviso" onClick={() => setAviso('')}>✕</button></div>}

        <section className="bg-white rounded-[18px] border min-w-0" style={{ borderColor: LINHA }} aria-label="Empresas livres" aria-busy={buscando}>
          <div className="flex items-center gap-3 flex-wrap px-4 py-3">
            <h2 className="text-[18px] font-bold mr-auto" style={{ fontFamily: 'Archivo, sans-serif' }}>{r ? milhar(r.total) : '…'} {r?.total === 1 ? 'empresa livre' : 'empresas livres'}</h2>
            {filtrou && <button type="button" onClick={() => { setF(FILTROS_RADAR); setQ('') }} className="text-[13px] underline" style={{ color: MUDO }}>Limpar filtros</button>}
            {melhores.length > 0 && <button type="button" onClick={() => setSel((s) => [...s, ...melhores])} className="rounded-[10px] px-3.5 py-2 text-[13px] font-semibold border" style={{ borderColor: LINHA, color: AC_TEXTO }}>{melhores.length === 1 ? 'Escolher a melhor' : `Escolher as ${melhores.length} melhores`}</button>}
          </div>
          {r && vagas === 0 && <p className="px-4 pb-3 text-[13px] font-semibold" style={{ color: '#8a5f14' }}>Você já está com {r.vagas_max} empresas abertas, que é o máximo. Conclua ou devolva alguma para pegar outras.</p>}
          {r && r.total === 0 && <p className="px-4 pb-5 text-[14px]" style={{ color: MUDO }}>Nenhuma empresa livre com esses filtros. Aumente a distância ou tire algum filtro.</p>}
          <ul style={{ opacity: buscando ? 0.55 : 1 }}>{itens.map((e) => <Linha key={e.cnpj} e={e} on={sel.includes(e.cnpj)} travada={!sel.includes(e.cnpj) && sel.length >= teto} onMarcar={() => marcar(e.cnpj)} />)}</ul>
          {paginas > 1 && <div className="flex items-center justify-end gap-3 px-4 py-3 border-t text-[13px]" style={{ borderColor: LINHA }}>
            <button type="button" disabled={f.pagina <= 1} onClick={() => setF((x) => ({ ...x, pagina: x.pagina - 1 }))} className="rounded-[10px] px-3 py-1.5 border font-semibold disabled:opacity-40" style={{ borderColor: LINHA }}>Anterior</button>
            <span className="tabular-nums" style={{ color: MUDO }}>{milhar(f.pagina)} de {milhar(paginas)}</span>
            <button type="button" disabled={f.pagina >= paginas} onClick={() => setF((x) => ({ ...x, pagina: x.pagina + 1 }))} className="rounded-[10px] px-3 py-1.5 border font-semibold disabled:opacity-40" style={{ borderColor: LINHA }}>Próxima</button>
          </div>}
        </section>

        {sel.length > 0 && (
          <div className="sticky z-20 bg-white rounded-[16px] border p-3 flex items-center gap-x-4 gap-y-2 flex-wrap" style={{ bottom: 'calc(var(--faixa, 0px) + 10px)', borderColor: AC, boxShadow: '0 10px 30px rgba(31,36,48,.18)' }} role="region" aria-label="Escolhidas" data-barra-acao>
            <span className="text-[14px]"><b>{sel.length} {sel.length === 1 ? 'escolhida' : 'escolhidas'}</b> <span style={{ color: MUDO }}>de {teto} que cabem</span> <button type="button" onClick={() => setSel([])} className="underline text-[13px] ml-1" style={{ color: MUDO }}>Desmarcar</button></span>
            {semIa ? <span className="text-[13px] mr-auto" style={{ color: MUDO }}>A IA ainda não está ligada: o primeiro e-mail vem de um modelo.</span>
              : <label className="text-[13px] flex items-center gap-2 mr-auto"><input type="checkbox" checked={ia} onChange={(e) => setIa(e.target.checked)} />A IA já deixa o primeiro e-mail escrito</label>}
            <span className="flex gap-2 w-full sm:w-auto">
              <button type="button" disabled={pegando} onClick={() => void pegar(false)} className={`${btn} flex-1 sm:flex-none border`} style={{ borderColor: LINHA }}>Só pegar</button>
              <button type="button" disabled={pegando} onClick={() => void pegar(true)} className={`${btn} flex-1 sm:flex-none text-white`} style={{ background: AC }}>{pegando ? 'Pegando…' : 'Pegar e começar'}</button>
            </span>
          </div>
        )}
      </div>
    </div>
  )
}

function Linha({ e, on, travada, onMarcar }: { e: EmpresaRadar; on: boolean; travada: boolean; onMarcar: () => void }) {
  const contatos = ['telefone', e.tem_whatsapp && 'WhatsApp', e.tem_email && 'e-mail'].filter(Boolean).join(', ')
  return (
    <li className="border-t" style={{ borderColor: LINHA, background: on ? 'var(--ac-suave)' : undefined }}>
      <label className={`flex items-start gap-3 px-4 py-3 ${travada ? 'opacity-60' : 'cursor-pointer hover:bg-[#f7f8fa]'}`}>
        <input type="checkbox" checked={on} disabled={travada} onChange={onMarcar} className="mt-1.5 w-[17px] h-[17px] flex-shrink-0" style={{ accentColor: AC }} />
        <span className="w-[34px] flex-shrink-0 text-[18px] font-bold tabular-nums leading-7" aria-label={`Nota ${notaTxt(e.nota)} de 10`} style={{ color: (e.nota ?? 0) >= 80 ? AC_TEXTO : TINTA, fontFamily: 'Archivo, sans-serif' }}>{notaTxt(e.nota)}</span>
        <span className="flex-1 min-w-0">
          <b className="block text-[15px] font-semibold truncate">{e.empresa}</b>
          <span className="block text-[13px] truncate" style={{ color: MUDO }}>{[e.municipio && `${e.municipio}${e.km ? `, ${e.km} km` : ''}`, e.segmento, e.veiculo].filter(Boolean).join(' · ')}</span>
          <span className="flex gap-1.5 flex-wrap mt-1.5">{motivos(e).map((m) => <span key={m} className="text-[12px] rounded-full px-2 py-0.5" style={{ background: '#f0f2f5', color: TINTA }}>{m}</span>)}</span>
        </span>
        <span className="hidden xl:block text-[13px] text-right w-[150px] flex-shrink-0 leading-snug pt-1" style={{ color: MUDO }}>Tem {contatos}</span>
      </label>
    </li>
  )
}
