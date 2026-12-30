import { useCallback, useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { tamanhoLegivel, travaAnexos, travaEscrita, type AnexoCaixa, type Escrita, type MsgAberta } from '../../lib/comercialCaixa'
import { enviar, mudar, pedirIa, salvarRascunho, subirAnexo } from '../../lib/comercialCaixaDb'
import { lerPerfil, type Perfil } from '../../lib/comercialPerfil'
import { AVISO_IA, type EstadoEnvio, type SituacaoIa } from '../../lib/prospeccaoTrab'
import { AC, LINHA, MUDO, TINTA, campo } from '../prospeccao/estilo'

const AJUSTES = ['Mais curto', 'Mais formal', 'Mais simpático']
const btn = 'rounded-[10px] px-3 py-2 text-[13px] font-semibold'
const mini = 'rounded-[10px] border px-3 py-2 text-[13px] font-semibold bg-white disabled:opacity-50'

/** Escrever, responder ou retomar um rascunho. Guarda sozinho em Rascunhos; o texto da IA já vem na caixa, pronto para mudar. */
export default function Escrever({ inicial, origem, ia = 'livre', envio, aviso, onEnviado, onFechar, onPediuIa, onRascunho, acoes }: {
  inicial: Escrita; origem?: MsgAberta; ia?: SituacaoIa; envio: EstadoEnvio | null; aviso: (m: string) => void
  onEnviado: () => void; onFechar?: () => void; onPediuIa?: () => void; onRascunho?: () => void
  /** botões menores da mensagem (arquivar, excluir…), na mesma barra do Enviar */ acoes?: ReactNode
}) {
  // null = ninguém mexeu: a caixa acompanha a sugestão (troca sozinha quando a IA devolve outra)
  const [mexido, setMexido] = useState<Escrita | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const [salvo, setSalvo] = useState(false)
  const [comCc, setComCc] = useState(!!inicial.cc)
  const [destino, setDestino] = useState(!origem) // respondendo, para e assunto já estão certos: ficam em uma linha até a pessoa querer mudar
  const [perfil, setPerfil] = useState<Perfil | null>(null)
  const [semPerfil, setSemPerfil] = useState(false)
  const [subindo, setSubindo] = useState(0)
  const [menuIa, setMenuIa] = useState(false)
  const arquivo = useRef<HTMLInputElement>(null)
  useEffect(() => { let vivo = true; void lerPerfil().then((p) => { if (vivo) { setPerfil(p); setSemPerfil(!p.preenchido) } }, () => undefined); return () => { vivo = false } }, [])
  const rascunho = useRef(inicial.rascunho)
  const fila = useRef<Promise<unknown>>(Promise.resolve())
  const parado = useRef(false) // enviado ou descartado: não grava mais
  const [usarIa, setUsarIa] = useState(false) // pediu outra versão: o texto novo da IA vale mais que o rascunho antigo
  const antes = useRef<Escrita | null>(null) // o que estava escrito quando pediu outro texto: volta se a IA não responder
  const e = mexido ?? (usarIa && origem ? { ...inicial, corpo: origem.sugestao ?? '' } : inicial)
  const muda = (p: Partial<Escrita>) => { setErro(''); setSalvo(false); setMexido({ ...e, ...p }) }

  // o arquivo sobe enquanto a pessoa escreve: junta na versão mais nova do texto, não na de quando começou a subir
  const ultimo = useRef(e)
  useEffect(() => { ultimo.current = e })
  async function anexar(lista: FileList | null) {
    const fs = [...(lista ?? [])]
    if (!fs.length) return
    const t = travaAnexos(e.anexos, fs)
    if (t) return setErro(t)
    if (!perfil) return setErro('Ainda não consegui preparar o anexo. Tente de novo em instantes.')
    setErro(''); setSubindo((n) => n + fs.length)
    for (const f of fs) {
      try { const a = await subirAnexo(perfil.pessoa_id, f); muda({ ...ultimo.current, anexos: [...ultimo.current.anexos, a] }); ultimo.current = { ...ultimo.current, anexos: [...ultimo.current.anexos, a] } } catch (x) { setErro(x instanceof Error ? x.message : 'Não consegui anexar.') } finally { setSubindo((n) => n - 1) }
    }
  }
  const soltar = (x: DragEvent) => { if (x.dataTransfer.files.length) { x.preventDefault(); void anexar(x.dataTransfer.files) } }
  const tirar = (a: AnexoCaixa) => muda({ anexos: e.anexos.filter((y) => y !== a) })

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
  const trava = semEnvio ?? travaEscrita(e) ?? (subindo ? 'Esperando o anexo terminar de subir.' : null)
  const naFila = ia === 'esperando'
  const iaParada = ia === 'sem_resposta' || ia === 'desligada' ? AVISO_IA[ia] : null
  useEffect(() => { if (iaParada && usarIa) { setUsarIa(false); setMexido((m) => m ?? antes.current) } }, [iaParada, usarIa])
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
    try { await pedirIa(origem.id, instrucao); antes.current = mexido; pendente.current = null; setMexido(null); setUsarIa(true); onPediuIa?.() } catch (x) { aviso(x instanceof Error ? x.message : 'Não deu certo.') } finally { setOcupado(false) }
  }

  const rot = { color: MUDO }
  const linha = 'flex items-center gap-2 text-[13px]'
  return (
    <div className="flex flex-col gap-2" data-testid="escrever" onDragOver={(x) => x.preventDefault()} onDrop={soltar}>
      {destino ? <>
        <label className={linha} style={rot}><span className="w-14">Para</span>
          <input value={e.para} onChange={(x) => muda({ para: x.target.value })} inputMode="email" placeholder="nome@empresa.com.br" className={`${campo} flex-1 min-w-0`} style={{ borderColor: LINHA, color: TINTA }} />
          {!comCc && <button type="button" onClick={() => setComCc(true)} className="underline">Cópia</button>}</label>
        {comCc && <label className={linha} style={rot}><span className="w-14">Cópia</span>
          <input value={e.cc} onChange={(x) => muda({ cc: x.target.value })} inputMode="email" placeholder="opcional" className={`${campo} flex-1 min-w-0`} style={{ borderColor: LINHA, color: TINTA }} /></label>}
        <label className={linha} style={rot}><span className="w-14">Assunto</span>
          <input value={e.assunto} onChange={(x) => muda({ assunto: x.target.value })} className={`${campo} flex-1 min-w-0`} style={{ borderColor: LINHA, color: TINTA }} /></label>
      </> : <p className="text-[13px] flex gap-2" style={rot}><span className="truncate min-w-0">Resposta para <b style={{ color: TINTA }}>{e.para || '…'}</b></span><button type="button" onClick={() => setDestino(true)} className="underline whitespace-nowrap">Mudar ou pôr cópia</button></p>}
      <div className="border rounded-[12px] bg-white" style={{ borderColor: LINHA }}>
        <textarea value={e.corpo} onChange={(x) => muda({ corpo: x.target.value })} rows={7} aria-label="Texto" placeholder={naFila ? 'A IA está escrevendo. O texto aparece aqui sozinho.' : 'Escreva aqui.'} className="w-full rounded-[12px] px-3 pt-2.5 text-[15px] leading-relaxed bg-transparent" />
        <div className="px-3 py-2 border-t text-[12px] whitespace-pre-line leading-snug" style={{ borderColor: LINHA, color: MUDO }} aria-label="Assinatura">
          {(perfil?.assinatura ?? (semPerfil ? 'Sua assinatura ainda não foi preenchida.' : 'A assinatura entra sozinha.')).split('\n').map((l, k) => /^whatsapp\b/i.test(l) ? <span key={k} className="block"><a href="https://wa.me/5511953977966" className="underline" style={{ color: 'var(--ac-texto)' }}>{l}</a></span> : <span key={k} className="block">{l}</span>)}
          <Link to="/perfil" className="underline">{semPerfil ? 'Preencher' : 'Editar'}</Link>
        </div>
      </div>
      {(erro || semEnvio || salvo || (mexido && trava)) && <p className="text-[12px]" role={erro ? 'alert' : 'status'} style={{ color: erro ? 'var(--rbr-danger)' : MUDO }}>{erro || semEnvio || (mexido && trava) || 'Guardado em Rascunhos'}</p>}
      <div className="sticky bottom-0 lg:-bottom-4 bg-white flex gap-2 items-center flex-wrap py-2.5 border-t" style={{ borderColor: LINHA }}>
        {e.anexos.length + subindo > 0 && <ul className="flex gap-1.5 flex-wrap w-full" aria-label="Anexos">
          {e.anexos.map((a, k) => <li key={a.caminho ?? k} className="rounded-[8px] border pl-2 text-[12px] flex items-center gap-1 max-w-full" style={{ borderColor: LINHA }}><span className="truncate">📎 {a.nome}</span><span className="whitespace-nowrap" style={rot}>{tamanhoLegivel(a.tamanho)}</span><button type="button" onClick={() => tirar(a)} aria-label={`Tirar ${a.nome}`} className="px-2 py-1" style={rot}>✕</button></li>)}
          {subindo > 0 && <li className="text-[12px] py-1" style={rot}>Anexando…</li>}
        </ul>}
        <button type="button" disabled={ocupado || !!trava} title={trava ?? `Sai de ${origem?.caixa ?? envio?.de ?? 'caixa da RBR'}`} onClick={() => void mandar()} className={`${btn} px-6 text-white disabled:opacity-50`} style={{ background: AC }}>{ocupado ? 'Aguarde…' : 'Enviar'}</button>
        <input ref={arquivo} type="file" multiple hidden aria-label="Arquivos para anexar" onChange={(x) => { void anexar(x.target.files); x.target.value = '' }} />
        <button type="button" disabled={ocupado} onClick={() => arquivo.current?.click()} className={mini} style={{ borderColor: LINHA }}>Anexar</button>
        {temIa && iaParada && <span role="status" className="text-[12px] px-1" style={rot}>{iaParada}</span>}
        {temIa && !iaParada && <span className="relative">
          <button type="button" disabled={ocupado || naFila} aria-expanded={menuIa} onClick={() => setMenuIa((v) => !v)} className={mini} style={{ borderColor: LINHA }}><span style={{ color: AC }} aria-hidden>✦</span> {naFila ? 'Escrevendo…' : 'Outro texto'}</button>
          {menuIa && !naFila && <span role="menu" className="absolute left-0 bottom-full mb-1 z-10 bg-white border rounded-[12px] p-1 flex flex-col w-[190px]" style={{ borderColor: LINHA, boxShadow: '0 8px 24px rgba(31,36,48,.16)' }}>
            {['Outra versão', ...AJUSTES].map((a, k) => <button key={a} type="button" role="menuitem" onClick={() => { setMenuIa(false); void outra(k ? a : undefined) }} className="text-left rounded-[8px] px-3 py-2 text-[13px] hover:bg-[#f7f8fa]">{a}</button>)}
            {mexido && origem.sugestao && mexido.corpo !== origem.sugestao && <button type="button" role="menuitem" onClick={() => { setMenuIa(false); muda({ corpo: origem.sugestao! }) }} className="text-left rounded-[8px] px-3 py-2 text-[13px] hover:bg-[#f7f8fa]">Voltar ao texto da IA</button>}
          </span>}
        </span>}
        {(mexido || inicial.rascunho || !origem) && <button type="button" disabled={ocupado} onClick={() => void descartar()} className="text-[12px] underline px-1" style={rot}>Descartar</button>}
        {acoes && <span className="flex gap-0.5 flex-wrap sm:ml-auto">{acoes}</span>}
      </div>
    </div>
  )
}
