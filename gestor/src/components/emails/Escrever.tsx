import { useCallback, useEffect, useRef, useState } from 'react'
import { travaEscrita, type Escrita, type MsgAberta } from '../../lib/comercialCaixa'
import { enviar, mudar, pedirIa, salvarRascunho } from '../../lib/comercialCaixaDb'
import type { EstadoEnvio } from '../../lib/prospeccaoTrab'
import { AC, LINHA, MUDO, TINTA, campo } from '../prospeccao/estilo'

const AJUSTES = ['Mais curto', 'Mais formal', 'Mais simpático']
const btn = 'rounded-[10px] px-3 py-2 text-[13px] font-semibold'

/** Escrever, responder ou retomar um rascunho. Guarda sozinho em Rascunhos; o texto da IA já vem na caixa, pronto para mudar. */
export default function Escrever({ inicial, origem, envio, aviso, onEnviado, onFechar, onPediuIa, onRascunho }: {
  inicial: Escrita; origem?: MsgAberta; envio: EstadoEnvio | null; aviso: (m: string) => void
  onEnviado: () => void; onFechar?: () => void; onPediuIa?: () => void; onRascunho?: () => void
}) {
  // null = ninguém mexeu: a caixa acompanha a sugestão (troca sozinha quando a IA devolve outra)
  const [mexido, setMexido] = useState<Escrita | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const [salvo, setSalvo] = useState(false)
  const [comCc, setComCc] = useState(!!inicial.cc)
  const rascunho = useRef(inicial.rascunho)
  const fila = useRef<Promise<unknown>>(Promise.resolve())
  const parado = useRef(false) // enviado ou descartado: não grava mais
  const [usarIa, setUsarIa] = useState(false) // pediu outra versão: o texto novo da IA vale mais que o rascunho antigo
  const e = mexido ?? (usarIa && origem ? { ...inicial, corpo: origem.sugestao ?? '' } : inicial)
  const muda = (p: Partial<Escrita>) => { setErro(''); setSalvo(false); setMexido({ ...e, ...p }) }

  const guardar = useCallback((x: Escrita) => {
    // em fila: a primeira gravação cria o rascunho e as outras usam o mesmo, sem duplicar
    fila.current = fila.current.then(async () => {
      if (parado.current) return
      const novo = !rascunho.current
      try { rascunho.current = await salvarRascunho({ ...x, rascunho: rascunho.current }); setSalvo(true); if (novo) onRascunho?.() } catch { /* sem rascunho; o texto continua na tela */ }
    })
  }, [onRascunho])
  const pendente = useRef<Escrita | null>(null)
  useEffect(() => {
    if (!mexido) return
    pendente.current = mexido
    const t = setTimeout(() => { pendente.current = null; guardar(mexido) }, 1200)
    return () => clearTimeout(t)
  }, [mexido, guardar])
  // saiu da tela antes do 1,2 s: grava o que faltou
  const guardarRef = useRef(guardar)
  useEffect(() => { guardarRef.current = guardar }, [guardar])
  useEffect(() => () => { if (pendente.current && !parado.current) guardarRef.current(pendente.current) }, [])

  const semEnvio = !envio ? 'Conferindo a caixa de e-mail…' : !envio.ligado ? 'O envio pelo sistema ainda está desligado. O que você escrever fica em Rascunhos.' : !envio.tem_senha ? 'Falta cadastrar a senha da caixa de e-mail.' : null
  const trava = semEnvio ?? travaEscrita(e)
  const naFila = origem?.ia === 'pendente' || origem?.ia === 'lendo'
  const temIa = origem && origem.direcao === 'entrada' && !['reclamacao', 'sair', 'devolucao'].includes(origem.classe ?? '')

  async function mandar() {
    if (trava) return
    setOcupado(true); setErro('')
    await fila.current
    pendente.current = null
    parado.current = true
    try {
      const { teste } = await enviar({ ...e, rascunho: rascunho.current })
      aviso(teste ? 'Enviado em modo teste: foi só para os e-mails de teste.' : 'E-mail enviado.')
      onEnviado()
    } catch (x) { parado.current = false; setErro(x instanceof Error ? x.message : 'Não consegui enviar agora.') } finally { setOcupado(false) }
  }
  async function descartar() {
    await fila.current
    parado.current = true; pendente.current = null
    if (rascunho.current) { try { await mudar(rascunho.current, 'excluir') } catch { /* já não existe */ } }
    aviso('Rascunho descartado.'); onFechar?.()
  }
  async function outra(instrucao?: string) {
    if (!origem) return
    setOcupado(true)
    try { await pedirIa(origem.id, instrucao); pendente.current = null; setMexido(null); setUsarIa(true); onPediuIa?.() } catch (x) { aviso(x instanceof Error ? x.message : 'Não deu certo.') } finally { setOcupado(false) }
  }

  return (
    <div className="flex flex-col gap-2" data-testid="escrever">
      {temIa && (
        <div className="flex gap-1.5 flex-wrap items-center text-[12px]" style={{ color: MUDO }}>
          <span className="mr-1"><span style={{ color: AC }} aria-hidden>✦</span> {naFila ? 'A IA está escrevendo. Aparece aqui sozinho.' : origem.sugestao ? 'Texto da IA. Mude o que quiser.' : 'Peça um texto para a IA:'}</span>
          {!naFila && ['Outra versão', ...AJUSTES].map((a, k) => <button key={a} type="button" disabled={ocupado} onClick={() => void outra(k ? a : undefined)} className="rounded-full border px-2.5 py-1 font-semibold bg-white disabled:opacity-50" style={{ borderColor: LINHA, color: TINTA }}>{a}</button>)}
          {mexido && origem.sugestao && mexido.corpo !== origem.sugestao && <button type="button" onClick={() => muda({ corpo: origem.sugestao! })} className="underline px-1">Voltar ao texto da IA</button>}
        </div>
      )}
      <label className="flex items-center gap-2 text-[12px]" style={{ color: MUDO }}><span className="w-11">Para</span>
        <input value={e.para} onChange={(x) => muda({ para: x.target.value })} inputMode="email" placeholder="nome@empresa.com.br" className={`${campo} flex-1 min-w-0`} style={{ borderColor: LINHA, color: TINTA }} />
        {!comCc && <button type="button" onClick={() => setComCc(true)} className="underline">Cópia</button>}</label>
      {comCc && <label className="flex items-center gap-2 text-[12px]" style={{ color: MUDO }}><span className="w-11">Cópia</span>
        <input value={e.cc} onChange={(x) => muda({ cc: x.target.value })} inputMode="email" placeholder="opcional" className={`${campo} flex-1 min-w-0`} style={{ borderColor: LINHA, color: TINTA }} /></label>}
      <label className="flex items-center gap-2 text-[12px]" style={{ color: MUDO }}><span className="w-11">Assunto</span>
        <input value={e.assunto} onChange={(x) => muda({ assunto: x.target.value })} className={`${campo} flex-1 min-w-0`} style={{ borderColor: LINHA, color: TINTA }} /></label>
      <textarea value={e.corpo} onChange={(x) => muda({ corpo: x.target.value })} rows={9} aria-label="Texto" placeholder="Escreva aqui. A assinatura entra sozinha." className={`${campo} w-full`} style={{ borderColor: LINHA }} />
      <div className="sticky bottom-0 bg-white flex gap-3 items-center flex-wrap py-2.5 border-t" style={{ borderColor: LINHA }}>
        <button type="button" disabled={ocupado || !!trava} onClick={() => void mandar()} className={`${btn} px-5 text-white disabled:opacity-50`} style={{ background: AC }}>{ocupado ? 'Aguarde…' : 'Enviar'}</button>
        {(mexido || inicial.rascunho || !origem) && <button type="button" disabled={ocupado} onClick={() => void descartar()} className="text-[13px] underline" style={{ color: MUDO }}>Descartar</button>}
        <span className="text-[12px] ml-auto" role={erro ? 'alert' : undefined} style={{ color: erro ? 'var(--rbr-danger)' : MUDO }}>{erro || (salvo ? 'Guardado em Rascunhos' : mexido || semEnvio ? trava : envio?.teste ? 'Modo teste: só para os e-mails de teste' : `Sai de ${origem?.caixa ?? envio?.de ?? 'caixa da RBR'}`)}</span>
      </div>
    </div>
  )
}
