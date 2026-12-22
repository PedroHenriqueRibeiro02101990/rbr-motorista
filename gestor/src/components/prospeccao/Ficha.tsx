import { useCallback, useEffect, useState } from 'react'
import { linkLigar, linkWhatsapp, rotuloStatus, type Conversa, type ItemTrab } from '../../lib/prospeccaoTrab'
import { liberar, registrar } from '../../lib/prospeccaoTrabDb'
import { AC, LINHA, MSG_WA, MUDO, TINTA, cartao, notaTxt } from './estilo'
import { CartaoContato, ConversaSugestao, ResultadoLigacao, useContato } from './pecas'

/** Ficha da empresa em janela: contatos, conversa com a sugestão da IA e o resultado. Usada em Meu dia e em Minhas empresas. */
export default function Ficha({ i: base, minha, onFechar: fechar, onPegar, onFeito, aviso, podeEditar }: { i: ItemTrab; minha: boolean; onFechar: () => void; onPegar: () => void; onFeito: () => void; aviso: (m: string) => void; podeEditar: boolean }) {
  const { item: i, contato, setContato } = useContato(base, minha)
  const [ligou, setLigou] = useState(false) // clicou em Ligar: não fecha sem dizer como foi
  const [cobrou, setCobrou] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [escrever, setEscrever] = useState(0)
  const [abriuZap, setAbriuZap] = useState(false) // o WhatsApp abre fora: na volta a ficha pergunta se mandou
  const [conversa, setConversa] = useState<Conversa>({ mensagens: [], sugestao: null })
  const tel = i.telefone ?? i.whatsapp
  const ligar = linkLigar(tel), zap = linkWhatsapp(i.whatsapp ?? i.telefone, MSG_WA)
  const falta = podeEditar && (ligou || abriuZap)
  const onFechar = useCallback(() => { if (falta) setCobrou(true); else fechar() }, [falta, fechar])

  async function rodar(fn: () => Promise<void>, ok: string) {
    setOcupado(true)
    try { await fn(); aviso(ok); onFeito() } catch (e) { aviso(e instanceof Error ? e.message : 'Não deu certo.') } finally { setOcupado(false) }
  }
  const btn = 'rounded-[10px] px-3 py-2.5 text-[13px] font-semibold text-center'
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onFechar() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onFechar])

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center" style={{ background: 'rgba(31,36,48,.4)' }} onClick={(e) => { if (e.target === e.currentTarget) onFechar() }}>
      <div className={`bg-white w-full ${minha ? 'max-w-[1180px]' : 'max-w-[560px]'} max-h-[92vh] overflow-auto rounded-t-[18px] md:rounded-[18px] p-4`} role="dialog" aria-label={i.empresa}>
        <div className="-mx-4 -mt-4 mb-3 px-4 pt-4 pb-3 sticky -top-4 z-10 bg-white border-b" style={{ borderColor: LINHA }}>
          <button type="button" onClick={onFechar} aria-label="Fechar" className="absolute z-10 right-3 top-3 w-9 h-9 rounded-full cursor-pointer" style={{ background: '#f0f2f5', color: MUDO }}>✕</button>
          <div className="flex items-center gap-3 relative pr-10">
            <span className="w-[52px] h-[52px] rounded-full grid place-items-center flex-shrink-0" style={{ background: `conic-gradient(var(--ac) ${(i.nota ?? 0) * 3.6}deg, #eceef2 0)` }} aria-label={`Nota ${notaTxt(i.nota)} de 10`}>
              <span className="w-[45px] h-[45px] rounded-full bg-white grid place-items-center text-[15px] font-bold" style={{ color: TINTA, fontFamily: 'Archivo, sans-serif' }}>{notaTxt(i.nota)}</span>
            </span>
            <div className="min-w-0">
              <h2 className="text-[18px] font-bold leading-tight" style={{ fontFamily: 'Archivo, sans-serif' }}>{i.empresa}</h2>
              <small style={{ color: MUDO }}>{[i.municipio && `${i.municipio} ${i.uf ?? ''}`.trim(), i.segmento].filter(Boolean).join(' · ')}{minha ? ` · ${rotuloStatus(i.status)}` : ''}</small>
            </div>
          </div>
        </div>
        <div className={minha ? 'flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-x-5 lg:gap-y-3 lg:grid-rows-[auto_1fr] lg:items-start' : ''}>
        <div className={`${cartao} text-[14px] flex flex-col gap-0.5 lg:col-start-2 lg:row-start-1`} style={{ borderColor: LINHA }}>
          {minha ? <CartaoContato i={i} contato={contato} podeEditar={podeEditar} onSalvo={setContato} aviso={aviso} /> : <div style={{ color: MUDO }}>Pegue a empresa para ver os contatos.</div>}
          {minha && i.ultima_anotacao && <div className="mt-1 text-[13px]"><b>Última anotação:</b> {i.ultima_anotacao}</div>}
        </div>
        {!minha ? (
          <button type="button" onClick={onPegar} className={`${btn} w-full text-white mt-2.5`} style={{ background: AC }}>Pegar esta empresa</button>
        ) : (<>
          <div className="min-w-0 lg:col-start-1 lg:row-start-1 lg:row-span-2"><ConversaSugestao i={i} podeEditar={podeEditar} escrever={escrever} aviso={aviso} onConversa={setConversa} /></div>
          <div className="min-w-0 lg:col-start-2 lg:row-start-2">
          <div className="grid grid-cols-3 gap-1.5 mb-3">
            {ligar ? <a href={ligar} onClick={() => setLigou(true)} className={`${btn} text-white`} style={{ background: AC }}>Ligar</a> : <span className={`${btn} opacity-50 text-white`} style={{ background: AC }}>Ligar</span>}
            {zap ? <a href={zap} target="_blank" rel="noopener noreferrer" onClick={() => setAbriuZap(true)} className={`${btn} border`} style={{ borderColor: LINHA, color: TINTA }}>WhatsApp</a> : <span className={`${btn} border opacity-50`} style={{ borderColor: LINHA, color: TINTA }}>WhatsApp</span>}
            <button type="button" disabled={!podeEditar} onClick={() => setEscrever((n) => n + 1)} className={`${btn} border disabled:opacity-50`} style={{ borderColor: LINHA, color: TINTA }}>E-mail</button>
          </div>
          {podeEditar && abriuZap && (
            <div role="group" aria-label="Mandou a mensagem no WhatsApp?" className="rounded-[10px] p-2.5 mb-3 flex items-center gap-2 flex-wrap" style={{ background: 'var(--ac-suave)' }}>
              <b className="text-[13px] flex-1 basis-[160px]" style={{ color: TINTA }}>Mandou a mensagem no WhatsApp?</b>
              <button type="button" disabled={ocupado} onClick={() => void rodar(() => registrar(i.cnpj, 'whatsapp', 'enviado', ''), 'WhatsApp anotado no histórico.')} className={`${btn} text-white disabled:opacity-50`} style={{ background: AC }}>Sim, anotar</button>
              <button type="button" onClick={() => setAbriuZap(false)} className={`${btn} border bg-white`} style={{ borderColor: LINHA, color: TINTA }}>Não</button>
            </div>
          )}
          {podeEditar ? (<>
            {cobrou && falta && <p role="alert" className="rounded-[10px] px-3 py-2 mb-2 text-[13px]" style={{ background: '#fbefd6', color: '#6b480d' }}><b>Antes de fechar, diga como foi o contato.</b> <button type="button" onClick={fechar} className="underline">Não cheguei a falar</button></p>}
            <ResultadoLigacao i={i} contato={contato} mensagens={conversa.mensagens} aviso={aviso} onFeito={onFeito} onContato={setContato} />
            <button type="button" disabled={ocupado} onClick={() => void rodar(() => liberar(i.cnpj), 'Devolvida para a fila.')} className="text-[12px] underline mt-2.5" style={{ color: MUDO }}>Devolver para a fila</button>
          </>) : <p className="text-[12px]" style={{ color: MUDO }}>Reserva de outra pessoa: só leitura.</p>}
          </div>
        </>)}
        </div>
      </div>
    </div>
  )
}
