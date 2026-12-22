import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  RESULTADOS_LIGACAO, amanhaNove, atalhosRetorno, formatarTelefone, linkEmail, linkWhatsapp, paraCampo, rascunhoModelo, resumoConversa, textoRetorno, travaEnvio,
  type Conversa, type EstadoEnvio, type ItemTrab, type MsgConversa, type Resultado,
} from '../../lib/prospeccaoTrab'
import { dispensarSugestao, enviarEmailFicha, lerConversa, lerEnvio, pedirSugestao, registrar, virarLead } from '../../lib/prospeccaoTrabDb'
import { AC, AC_TEXTO, LINHA, MUDO, TINTA, campo } from './estilo'

// Peças da Prospecção usadas nos dois lugares: a ficha (janela) e o modo em sequência ("Começar").

export function SeloRetorno({ r }: { r: NonNullable<ReturnType<typeof textoRetorno>> }) {
  const cor = r.tom === 'vencido' ? { background: '#fbe9e9', color: '#9a2a2a' } : r.tom === 'hoje' ? { background: 'var(--ac-suave)', color: AC_TEXTO } : { background: '#f0f2f5', color: MUDO }
  return <span className="text-[12px] font-semibold rounded-full px-2.5 py-0.5 whitespace-nowrap flex-shrink-0" style={cor}>{r.texto}</span>
}

type Escolha = Resultado | 'virou_lead'
const ROTULO_RES: Record<string, string> = { atendeu: 'Atendeu', sem_resposta: 'Não atendeu', ligar_depois: 'Ligar depois', sem_interesse: 'Sem interesse', telefone_errado: 'Telefone errado', nao_contatar: 'Não contatar', virou_lead: 'Virou lead' }

/** "Como foi a ligação?": resultado, anotação e o que cada um pede (data, nome). Nada vem marcado, para ninguém salvar sem querer. */
export function ResultadoLigacao({ i, mensagens, aviso, onFeito, titulo = 'Resultado da ligação', rotulo = 'Salvar' }: { i: ItemTrab; mensagens: MsgConversa[]; aviso: (m: string) => void; onFeito: () => void; titulo?: string; rotulo?: string }) {
  const nav = useNavigate()
  const [resultado, setResultado] = useState<Escolha | null>(null)
  const [nota, setNota] = useState('')
  const [quando, setQuando] = useState(() => paraCampo(amanhaNove(new Date())))
  const [contato, setContato] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const tel = i.telefone ?? i.whatsapp

  async function rodar(fn: () => Promise<void>, ok: string) {
    setOcupado(true)
    try { await fn(); aviso(ok); onFeito() } catch (e) { aviso(e instanceof Error ? e.message : 'Não deu certo.') } finally { setOcupado(false) }
  }
  async function salvar() {
    if (resultado === 'virou_lead') {
      setOcupado(true)
      try { await virarLead(i.cnpj, contato, nota); aviso('Virou lead. Agora é só fazer a cotação.')
        const obs = [`Lead da Prospecção: ${i.empresa} (CNPJ ${i.cnpj})`, contato && `Contato: ${contato}`, tel && `Telefone: ${formatarTelefone(tel)}`, i.email && `E-mail: ${i.email}`, (nota || resumoConversa(mensagens)) && `Conversa: ${[nota, resumoConversa(mensagens)].filter(Boolean).join(' | ')}`].filter(Boolean).join('. ')
        nav(`/cotacao?nova=1&obs=${encodeURIComponent(obs)}`) } catch (e) { aviso(e instanceof Error ? e.message : 'Não deu certo.') } finally { setOcupado(false) }
      return
    }
    if (!resultado) return
    const r = resultado
    const volta = r === 'ligar_depois' ? (quando ? new Date(quando) : amanhaNove(new Date())) : undefined
    if (volta && volta.getTime() <= Date.now()) return aviso('Escolha um dia e hora que ainda não passaram.')
    await rodar(() => registrar(i.cnpj, 'ligacao', r, nota, volta), volta ? `Retorno marcado. ${textoRetorno({ status: 'ligar_depois', retornar_em: volta.toISOString() }, new Date())!.texto}.` : 'Ligação registrada.')
  }

  return (
    <div>
            {titulo && <b className="text-[13px]">{titulo}</b>}
            <div className="flex gap-1.5 flex-wrap my-1.5">
              {([...RESULTADOS_LIGACAO.map((r) => r.valor), 'virou_lead'] as Escolha[]).map((v) => (
                <button key={v} type="button" aria-pressed={resultado === v} onClick={() => setResultado(v)} className="rounded-full px-3.5 py-2 text-[13px] font-semibold border" style={resultado === v ? { background: 'var(--ac-suave)', color: AC_TEXTO, borderColor: AC } : { background: '#fff', color: TINTA, borderColor: LINHA }}>{ROTULO_RES[v]}</button>
              ))}
            </div>
            {resultado === 'ligar_depois' && <div className="mb-2 flex flex-col gap-1.5">
              <div className="flex gap-1.5 flex-wrap">
                {atalhosRetorno(new Date()).map((a) => <button key={a.rotulo} type="button" onClick={() => setQuando(paraCampo(a.quando))} className="rounded-full px-3 py-1.5 text-[12px] font-semibold border bg-white" style={{ borderColor: LINHA, color: TINTA }}>{a.rotulo}</button>)}
              </div>
              <label className="text-[12px] font-semibold flex flex-col gap-1">Quando
                <input type="datetime-local" value={quando} onChange={(e) => setQuando(e.target.value)} className={campo} style={{ borderColor: LINHA }} /></label>
              <p className="text-[12px]" style={{ color: MUDO }}>No dia, a empresa aparece em <b>Início</b> e no topo de <b>Meu dia</b> e do <b>Quadro</b>.</p>
            </div>}
            {resultado === 'virou_lead' && <label className="text-[12px] font-semibold flex flex-col gap-1 mb-1.5">Nome de quem conversou
              <input value={contato} onChange={(e) => setContato(e.target.value)} className={campo} style={{ borderColor: LINHA }} /><span className="font-normal" style={{ color: MUDO }}>Só vira lead depois de uma conversa. Em seguida abre a cotação.</span></label>}
            {resultado === 'nao_contatar' && <p className="text-[12px] mb-1.5" style={{ color: MUDO }}>A empresa e os telefones dela saem da fila para sempre (LGPD).</p>}
            <textarea value={nota} onChange={(e) => setNota(e.target.value)} maxLength={1000} rows={2} placeholder="Anotação" className={`${campo} w-full`} style={{ borderColor: LINHA }} />
            <button type="button" disabled={ocupado || !resultado} onClick={() => void salvar()} className="rounded-[10px] px-4 py-2.5 text-[14px] font-semibold text-white mt-2.5 disabled:opacity-50" style={{ background: AC }}>{ocupado ? 'Salvando…' : resultado === 'virou_lead' ? 'Virar lead e fazer a cotação' : rotulo}</button>
    </div>
  )
}

const fmtQuando = (iso: string) => { const d = new Date(iso); return `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` }

/** Conversa da empresa + quadro "Sugestão do agente" (igual ao aprovado na Caixa de e-mail do Radar). Sem IA ligada mostra um modelo, marcado como modelo. */
export function ConversaSugestao({ i, podeEditar, escrever = 0, aviso, onConversa, parte, onEnviado }: { i: ItemTrab; podeEditar: boolean; escrever?: number; aviso: (m: string) => void; onConversa?: (c: Conversa) => void; parte?: 'conversa' | 'email'; onEnviado?: (canal: 'email' | 'whatsapp') => void }) {
  const [c, setC] = useState<Conversa | null>(null)
  // null = ninguém mexeu ainda: a caixa mostra a sugestão do momento (e troca sozinha quando a IA devolve outra)
  const [mexido, setMexido] = useState<{ para: string; assunto: string; corpo: string } | null>(null)
  const caixa = useRef<HTMLDivElement>(null)
  const [envio, setEnvio] = useState<EstadoEnvio | null>(null)
  const [erroEnvio, setErroEnvio] = useState('')
  const [dispensou, setDispensou] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const carregar = useCallback(() => { void lerConversa(i.cnpj).then((x) => { setC(x); onConversa?.(x) }) }, [i.cnpj, onConversa])
  useEffect(() => { carregar() }, [carregar])
  // pedido na fila: confere sozinho a cada 8 s até a IA devolver o texto
  const naFila = c?.sugestao?.status === 'pendente' || c?.sugestao?.status === 'lendo'
  useEffect(() => { if (!naFila) return; const t = setInterval(carregar, 8000); return () => clearInterval(t) }, [naFila, carregar])
  useEffect(() => { void lerEnvio().then(setEnvio) }, [])
  // botão "E-mail" da ficha: reabre a caixa (se foi fechada ou já enviada) e leva até ela
  useEffect(() => {
    if (escrever === 0) return
    setDispensou(false)
    const t = setTimeout(() => { caixa.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); caixa.current?.querySelector('textarea')?.focus({ preventScroll: true }) }, 60)
    return () => clearTimeout(t)
  }, [escrever])
  if (!c) return <div className="text-[12px] my-2" style={{ color: MUDO }}>Carregando a conversa…</div>

  const modelo = rascunhoModelo(c.mensagens)
  const s = c.sugestao
  const ia = s?.status === 'ok' && s.texto ? s : null
  const texto = ia ? ia.texto! : modelo.corpo
  const porque = ia ? (ia.motivo ?? 'Sugestão da IA.') : modelo.motivo
  const tipo = c.mensagens.some((m) => m.direcao === 'eles') ? 'resposta' : 'primeiro_contato'
  const btn = 'rounded-[10px] px-3 py-2 text-[13px] font-semibold'
  const edit = parte !== 'conversa' && podeEditar && !dispensou ? mexido ?? { para: i.email ?? '', assunto: modelo.assunto, corpo: texto } : null
  const setEdit = setMexido
  const mail = edit ? linkEmail(edit.para || i.email, edit.assunto, edit.corpo) : null
  const zap = edit ? linkWhatsapp(i.whatsapp ?? i.telefone, edit.corpo) : null

  const trava = edit ? travaEnvio(envio, edit.para, edit.assunto, edit.corpo) : null

  async function enviar() {
    if (!edit || trava) return
    setOcupado(true); setErroEnvio('')
    try {
      const { teste } = await enviarEmailFicha({ cnpj: i.cnpj, para: edit.para.trim(), assunto: edit.assunto, corpo: edit.corpo })
      aviso(teste ? 'Enviado em modo teste: foi só para os e-mails de teste.' : `E-mail enviado para ${edit.para.trim()}.`)
      setEdit(null); setDispensou(true); carregar(); onEnviado?.('email')
    } catch (e) { setErroEnvio(e instanceof Error ? e.message : 'Não consegui enviar agora.') } finally { setOcupado(false) }
  }
  async function outra() {
    setOcupado(true)
    try { await pedirSugestao(i.cnpj, tipo); aviso('Pedido feito. A IA responde quando o Agente do PC estiver ligado.'); carregar() } catch (e) { aviso(e instanceof Error ? e.message : 'Não deu certo.') } finally { setOcupado(false) }
  }
  async function dispensar() {
    setDispensou(true); setEdit(null)
    if (ia) { try { await dispensarSugestao(ia.id) } catch { /* só esconde */ } }
  }
  async function registrarEnvio(canal: 'email' | 'whatsapp') {
    if (!edit) return
    setOcupado(true)
    try { await registrar(i.cnpj, canal, 'enviado', edit.corpo.slice(0, 1000)); aviso(canal === 'email' ? 'E-mail registrado.' : 'WhatsApp registrado.'); setEdit(null); setDispensou(true); carregar(); onEnviado?.(canal) } catch (e) { aviso(e instanceof Error ? e.message : 'Não deu certo.') } finally { setOcupado(false) }
  }

  return (
    <div className="flex flex-col gap-2">
      {parte === 'conversa' && c.mensagens.length === 0 && <p className="text-[13px]" style={{ color: MUDO }}>Ainda não há conversa registrada.</p>}
      {parte !== 'email' && c.mensagens.length > 0 && (
        <div className="flex flex-col gap-1.5" aria-label="Conversa">
          {c.mensagens.slice(0, 4).reverse().map((m, k) => (
            <div key={k} className="rounded-[12px] border px-3 py-2 text-[13px]" style={m.direcao === 'nos' ? { background: '#f7f8fa', borderColor: LINHA, marginRight: 24 } : { background: '#fff', borderColor: LINHA, marginLeft: 24 }}>
              <div className="flex justify-between gap-2 text-[11px] font-semibold" style={{ color: MUDO }}><span>{m.direcao === 'nos' ? 'RBR' : (m.de ?? i.empresa).replace(/<.*>/, '').trim()} · {m.canal === 'email' ? 'e-mail' : m.canal === 'ligacao' ? 'ligação' : m.canal}</span><span>{fmtQuando(m.quando)}</span></div>
              <div className="whitespace-pre-wrap mt-0.5">{m.texto}</div>
            </div>
          ))}
        </div>
      )}
      {edit && (
        <div ref={caixa} className="rounded-[14px] border p-3 flex flex-col gap-2" style={{ borderColor: LINHA }}>
          <div className="rounded-[10px] p-2.5 flex items-start gap-2.5 flex-wrap" style={{ background: 'var(--ac-suave)' }}>
            <span className="w-8 h-8 rounded-full flex-shrink-0 grid place-items-center text-[14px] bg-white" style={{ color: AC }} aria-hidden>✦</span>
            <div className="min-w-0 flex-1 basis-[200px]">
              <b className="block text-[14px]" style={{ color: TINTA }}>Sugestão do agente{ia ? '' : ' · modelo'}</b>
              <small className="block" style={{ color: MUDO }}>{porque}</small>
              {!ia && <small className="block" style={{ color: MUDO }}>{naFila ? 'Pedido na fila: a IA escreve quando o Agente do PC estiver ligado.' : s?.status === 'erro' ? 'A IA não conseguiu escrever desta vez. Tente "Outra versão".' : 'Toque em "Outra versão" para a IA escrever.'}</small>}
            </div>
            <div className="flex gap-1.5 flex-wrap">
              {mexido && mexido.corpo !== texto && <button type="button" onClick={() => setEdit({ ...mexido, corpo: texto })} className="text-[12px] underline px-1" style={{ color: MUDO }}>Voltar ao texto sugerido</button>}
              <button type="button" disabled={ocupado || naFila} onClick={() => void outra()} className={`${btn} border bg-white disabled:opacity-50`} style={{ borderColor: LINHA, color: TINTA }}>{naFila ? 'Na fila…' : 'Outra versão'}</button>
            </div>
          </div>
          <div className="text-[12px]" style={{ color: MUDO }}>De: <b style={{ color: TINTA }}>{envio?.de ?? 'caixa da RBR'}</b></div>
          <label className="flex items-center gap-2 text-[12px]" style={{ color: MUDO }}>Para
            <input type="email" value={edit.para} onChange={(e) => setEdit({ ...edit, para: e.target.value })} placeholder="e-mail do cliente" className={`${campo} flex-1 min-w-0`} style={{ borderColor: LINHA, color: TINTA }} /></label>
          <input value={edit.assunto} onChange={(e) => setEdit({ ...edit, assunto: e.target.value })} aria-label="Assunto" placeholder="Assunto" className={`${campo} w-full`} style={{ borderColor: LINHA }} />
          <textarea value={edit.corpo} onChange={(e) => setEdit({ ...edit, corpo: e.target.value })} rows={10} aria-label="Texto" className={`${campo} w-full`} style={{ borderColor: LINHA }} />
          {/* preso no pé da ficha: o botão de enviar fica à vista mesmo com conversa longa */}
          <div className={`${parte ? '' : 'sticky -bottom-4'} bg-white flex gap-2 items-center flex-wrap py-2.5 border-t`} style={{ borderColor: LINHA }}>
            <button type="button" disabled={ocupado || !!trava} onClick={() => void enviar()} className={`${btn} px-5 text-white disabled:opacity-50`} style={{ background: AC }}>{ocupado ? 'Enviando…' : 'Enviar e-mail'}</button>
            {!parte && <button type="button" onClick={() => void dispensar()} className="text-[12px] underline px-2" style={{ color: MUDO }}>Dispensar</button>}
          </div>
          {(erroEnvio || trava) ? <p className="text-[12px]" role={erroEnvio ? 'alert' : undefined} style={{ color: erroEnvio ? 'var(--rbr-danger)' : MUDO }}>{erroEnvio || trava}</p>
            : envio?.teste && <p className="text-[12px]" style={{ color: MUDO }}>Modo teste: vai só para os e-mails de teste, não para o cliente.</p>}
          <details className="text-[12px]" style={{ color: MUDO }}>
            <summary className="cursor-pointer">Mandar por fora do sistema</summary>
            <div className="flex gap-x-3 gap-y-1 flex-wrap mt-1.5">
              {zap && <a href={zap} target="_blank" rel="noopener noreferrer" className="underline">Abrir no WhatsApp</a>}
              {mail && <a href={mail} className="underline">Abrir no meu e-mail</a>}
              <button type="button" onClick={() => void navigator.clipboard?.writeText(edit.corpo).then(() => aviso('Texto copiado.'), () => aviso('Não consegui copiar.'))} className="underline">Copiar</button>
            </div>
            <div className="flex gap-x-3 gap-y-1 flex-wrap mt-1.5">Depois de mandar:
              <button type="button" disabled={ocupado} onClick={() => void registrarEnvio('whatsapp')} className="underline font-semibold" style={{ color: AC_TEXTO }}>registrar WhatsApp</button>
              <button type="button" disabled={ocupado} onClick={() => void registrarEnvio('email')} className="underline font-semibold" style={{ color: AC_TEXTO }}>registrar e-mail</button>
            </div>
          </details>
        </div>
      )}
    </div>
  )
}
