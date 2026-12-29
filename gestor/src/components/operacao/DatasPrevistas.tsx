import { useState } from 'react'
import { supabase } from '@rbr/shared/supabaseClient'
import { doInput, paraInput, sugerirEntrega, validarDatasPrevistas } from '../../lib/datasPrevistas'
import { mensagemClara } from '../../lib/mensagemClara'

// Coleta e entrega previstas. Aparece no próximo passo da carga, antes de mandar o link e liberar: é a data que o CIOT usa
// e a que cobra o atraso depois. Escolhida a coleta, a entrega já vem sugerida pela distância.
export default function DatasPrevistas({ operacaoId, coleta: coletaSalva, entrega: entregaSalva, km, onSalvo, onFechar }: {
  operacaoId: string
  coleta: string | null
  entrega: string | null
  km?: number | null
  onSalvo: () => void
  onFechar?: () => void
}) {
  const [coleta, setColeta] = useState(paraInput(coletaSalva))
  const [entrega, setEntrega] = useState(paraInput(entregaSalva))
  const [mexeuNaEntrega, setMexeuNaEntrega] = useState(!!entregaSalva)
  const [salvando, setSalvando] = useState(false)
  const [erroSalvar, setErroSalvar] = useState<string | null>(null)
  const erro = coleta && entrega ? validarDatasPrevistas(coleta, entrega) : null

  const mudarColeta = (v: string) => {
    setColeta(v)
    if (!mexeuNaEntrega) setEntrega(v ? sugerirEntrega(v, km ?? null) : '')
  }
  const atalho = (dias: number, hora: number) => {
    const d = new Date()
    d.setDate(d.getDate() + dias)
    d.setHours(hora, 0, 0, 0)
    return paraInput(d.toISOString())
  }
  async function salvar() {
    setSalvando(true)
    setErroSalvar(null)
    const { error } = await supabase.from('operacoes').update({ coleta_prevista: doInput(coleta), entrega_prevista: doInput(entrega) }).eq('id', operacaoId)
    setSalvando(false)
    if (error) return setErroSalvar(mensagemClara(error, 'Não consegui salvar as datas. Tente de novo.'))
    onSalvo()
  }

  const campo = 'border rounded-lg px-3 py-2 text-[14px] bg-white w-full'
  const borda = { borderColor: 'var(--linha)' }
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2.5 flex-wrap items-end">
        <label className="text-[13px] font-semibold flex flex-col gap-1 flex-1 basis-[200px] max-w-[260px]">Coleta
          <input type="datetime-local" value={coleta} onChange={(e) => mudarColeta(e.target.value)} className={`${campo} font-normal`} style={borda} />
        </label>
        <label className="text-[13px] font-semibold flex flex-col gap-1 flex-1 basis-[200px] max-w-[260px]">Entrega
          <input type="datetime-local" value={entrega} onChange={(e) => { setMexeuNaEntrega(true); setEntrega(e.target.value) }} className={`${campo} font-normal`} style={borda} />
        </label>
        <button type="button" disabled={salvando || !coleta || !entrega || !!erro} onClick={() => void salvar()} className="text-[14px] font-semibold px-4 py-2.5 rounded-lg text-white disabled:opacity-50" style={{ background: 'var(--ac)' }}>{salvando ? 'Salvando…' : 'Salvar datas'}</button>
        {onFechar && <button type="button" onClick={onFechar} className="text-[13px] font-semibold px-2 py-2.5" style={{ color: 'var(--mudo)' }}>Cancelar</button>}
      </div>
      {!coletaSalva && (
        <div className="flex gap-1.5 flex-wrap items-center text-[12px]" style={{ color: 'var(--mudo)' }}>
          {([['Hoje 14h', 0, 14], ['Amanhã 8h', 1, 8], ['Amanhã 14h', 1, 14]] as const).filter(([, d, h]) => new Date(atalho(d, h)).getTime() > Date.now()).map(([r, d, h]) => (
            <button key={r} type="button" onClick={() => mudarColeta(atalho(d, h))} className="rounded-full px-3 py-1.5 font-semibold border bg-white" style={{ ...borda, color: 'var(--tinta)' }}>{r}</button>
          ))}
          {!mexeuNaEntrega && entrega && <span>Entrega sugerida{km ? ` para ${Math.round(km).toLocaleString('pt-BR')} km` : ''}. Confira.</span>}
        </div>
      )}
      {(erro || erroSalvar) && <div role="alert" className="text-[13px] font-semibold" style={{ color: '#b42318' }}>{erro ?? erroSalvar}</div>}
    </div>
  )
}
