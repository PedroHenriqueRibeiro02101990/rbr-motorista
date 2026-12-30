import { tamanhoLegivel, travaAnexos, type AnexoCaixa } from '../../lib/comercialCaixa'
import { subirAnexo } from '../../lib/comercialCaixaDb'
import { lerPerfil } from '../../lib/comercialPerfil'
import { Fragment, useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  MOTIVOS_SEM_INTERESSE, NAO_CONTATAR, RESULTADOS_LIGACAO, amanhaNove, atalhosRetorno, comContato, faltaNoResultado, formatarTelefone, linkEmail, linkWhatsapp, oQueAcontece, paraCampo, rascunhoModelo, resumoConversa, telefoneNacional, textoRetorno, travaEnvio,
  type Contato, type Conversa, type EscolhaResultado, type EstadoEnvio, type ItemTrab, type MsgConversa,
} from '../../lib/prospeccaoTrab'
import { dispensarSugestao, enviarEmailFicha, lerContato, lerConversa, lerEnvio, pedirSugestao, registrar, salvarContato, telefoneErrado, virarLead } from '../../lib/prospeccaoTrabDb'
import { useEsperaIa } from '../../lib/useEsperaIa'
import { AC, AC_TEXTO, LINHA, MUDO, TINTA, campo } from './estilo'

// Peças da Prospecção usadas nos dois lugares: a ficha (janela) e o modo em sequência ("Começar").

export function SeloRetorno({ r }: { r: NonNullable<ReturnType<typeof textoRetorno>> }) {
  const cor = r.tom === 'vencido' ? { background: '#fbe9e9', color: '#9a2a2a' } : r.tom === 'hoje' ? { background: 'var(--ac-suave)', color: AC_TEXTO } : { background: '#f0f2f5', color: MUDO }
  return <span className="text-[12px] font-semibold rounded-full px-2.5 py-0.5 whitespace-nowrap flex-shrink-0" style={cor}>{r.texto}</span>
}

const ROTULO_RES: Record<EscolhaResultado, string> = { atendeu: 'Atendeu', sem_resposta: 'Não atendeu', ligar_depois: 'Ligar depois', sem_interesse: 'Sem interesse', telefone_errado: 'Telefone errado', virou_lead: 'Quer cotação' }
const chip = (on: boolean) => (on ? { background: 'var(--ac-suave)', color: AC_TEXTO, borderColor: AC } : { background: '#fff', color: TINTA, borderColor: LINHA })

/** Contato que vale agora: o da base com as correções do vendedor. `recarregar` recebe o que o banco devolveu. */
export function useContato(i: ItemTrab, minha = true): { item: ItemTrab; contato: Contato | null; setContato: (c: Contato) => void } {
  const [contato, setContato] = useState<Contato | null>(null)
  useEffect(() => { if (!minha) return; let vivo = true; void lerContato(i.cnpj).then((c) => { if (vivo) setContato(c) }); return () => { vivo = false } }, [i.cnpj, minha])
  return { item: comContato(i, contato), contato, setContato }
}

/** Contatos da empresa, com edição rápida no próprio cartão. */
export function CartaoContato({ i, contato, podeEditar, onSalvo, aviso }: { i: ItemTrab; contato: Contato | null; podeEditar: boolean; onSalvo: (c: Contato) => void; aviso: (m: string) => void }) {
  const [d, setD] = useState<Record<'nome' | 'cargo' | 'telefone' | 'whatsapp' | 'email' | 'info', string> | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const site = i.site ? (/^https?:\/\//.test(i.site) ? i.site : `https://${i.site}`) : null
  const abrir = () => { setErro(''); setD({ nome: contato?.nome ?? '', cargo: contato?.cargo ?? '', telefone: formatarTelefone(i.telefone), whatsapp: formatarTelefone(i.whatsapp), email: i.email ?? '', info: contato?.info ?? '' }) }
  async function salvar(e: FormEvent) {
    e.preventDefault()
    if (!d) return
    setOcupado(true); setErro('')
    try { onSalvo(await salvarContato(i.cnpj, d)); setD(null); aviso('Contato salvo.') } catch (x) { setErro(x instanceof Error ? x.message : 'Não consegui salvar.') } finally { setOcupado(false) }
  }
  if (d) return (
    <form onSubmit={(e) => void salvar(e)} className="flex flex-col gap-2 text-[13px]" aria-label="Editar contato">
      <b>Editar contato</b>
      {([['nome', 'Nome', 'text'], ['cargo', 'Cargo', 'text'], ['telefone', 'Telefone', 'tel'], ['whatsapp', 'WhatsApp', 'tel'], ['email', 'E-mail', 'email']] as const).map(([k, nome, tipo], n) => (
        <label key={k} className="flex items-center gap-2"><span className="w-[92px] flex-shrink-0" style={{ color: MUDO }}>{nome}</span>
          <input autoFocus={n === 0} type={tipo} value={d[k]} onChange={(e) => setD({ ...d, [k]: e.target.value })} className={`${campo} flex-1 min-w-0`} style={{ borderColor: LINHA }} /></label>))}
      <textarea value={d.info} onChange={(e) => setD({ ...d, info: e.target.value })} rows={2} maxLength={500} aria-label="Informações" placeholder="Informações. Ex.: carrega só de manhã" className={`${campo} w-full`} style={{ borderColor: LINHA }} />
      {erro && <p role="alert" style={{ color: 'var(--rbr-danger)' }}>{erro}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={ocupado} className="rounded-[10px] px-4 py-2 font-semibold text-white disabled:opacity-50" style={{ background: AC }}>{ocupado ? 'Salvando…' : 'Salvar contato'}</button>
        <button type="button" onClick={() => setD(null)} className="rounded-[10px] px-3 py-2 font-semibold border bg-white" style={{ borderColor: LINHA }}>Cancelar</button>
      </div>
    </form>
  )
  const tel = i.telefone ?? i.whatsapp
  const linhas: [string, ReactNode][] = []
  if (contato?.nome) linhas.push(['Falar com', <>{contato.nome}{contato.cargo ? `, ${contato.cargo}` : ''}</>])
  if (tel) linhas.push(['Telefone', formatarTelefone(tel)])
  if (i.whatsapp && i.whatsapp !== tel) linhas.push(['WhatsApp', formatarTelefone(i.whatsapp)])
  if (i.email) linhas.push(['E-mail', <span className="break-all">{i.email}</span>])
  if (site) linhas.push(['Site', <a href={site} target="_blank" rel="noopener noreferrer" className="underline break-all">{i.site}</a>])
  return (
    <div className="text-[14px]">
      <div className="flex items-center justify-between gap-2 mb-1"><b className="text-[13px]">Contatos</b>
        {podeEditar && <button type="button" onClick={abrir} className="text-[13px] font-semibold rounded-[8px] px-2 py-1 hover:bg-[#f0f2f5]" style={{ color: AC_TEXTO }}>Editar</button>}</div>
      {linhas.length > 0 ? <dl className="grid grid-cols-[72px_minmax(0,1fr)] gap-x-2 gap-y-1">{linhas.map(([t, v]) => <Fragment key={t}><dt className="text-[13px]" style={{ color: MUDO }}>{t}</dt><dd className="min-w-0">{v}</dd></Fragment>)}</dl> : <p className="text-[13px]" style={{ color: MUDO }}>Sem contato cadastrado.</p>}
      {contato?.info && <p className="text-[13px] mt-1.5 rounded-[8px] px-2.5 py-1.5" style={{ background: '#f7f8fa' }}>{contato.info}</p>}
    </div>
  )
}

/**
 * "Como foi?": resultado, e o que cada um pede. Nada vem marcado, para ninguém salvar sem querer.
 * Cada resultado diz o que o sistema faz depois. `onEmail` = "Não atendeu" oferece salvar e já mandar o e-mail.
 */
export function ResultadoLigacao({ i, contato, mensagens, aviso, onFeito, onContato, onEmail, canal = 'ligacao', titulo = 'Como foi?', rotulo = 'Salvar' }: { i: ItemTrab; contato: Contato | null; mensagens: MsgConversa[]; aviso: (m: string) => void; onFeito: () => void; onContato: (c: Contato) => void; onEmail?: () => void; canal?: 'ligacao' | 'whatsapp'; titulo?: string; rotulo?: string }) {
  const nav = useNavigate()
  const [resultado, setResultado] = useState<EscolhaResultado | null>(null)
  const [motivo, setMotivo] = useState<string | null>(null)
  const [nota, setNota] = useState('')
  const [quando, setQuando] = useState(() => paraCampo(amanhaNove(new Date())))
  const [nome, setNome] = useState<string | null>(null) // null = ninguém mexeu: vale o nome já salvo
  const [certo, setCerto] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const tel = i.telefone ?? i.whatsapp
  const pessoa = nome ?? contato?.nome ?? ''
  const falta = faltaNoResultado(resultado, nota, motivo)
  const outro = contato?.outros.find((x) => x !== telefoneNacional(tel))
  const seguinte = telefoneNacional(certo) ? formatarTelefone(certo) : outro ? formatarTelefone(outro) : i.email ? `o e-mail ${i.email}` : null
  const escolher = (r: EscolhaResultado) => { setResultado(r); setMotivo(null) }

  async function salvar(depois: () => void = onFeito) {
    if (!resultado || falta) return
    const r = resultado
    const volta = r === 'ligar_depois' ? (quando ? new Date(quando) : amanhaNove(new Date())) : undefined
    if (volta && volta.getTime() <= Date.now()) return aviso('Escolha um dia e hora que ainda não passaram.')
    setOcupado(true)
    try {
      if ((r === 'atendeu' || r === 'virou_lead') && contato && pessoa.trim() && pessoa.trim() !== contato.nome) await salvarContato(i.cnpj, { ...contato, nome: pessoa.trim() })
      if (r === 'virou_lead') {
        await virarLead(i.cnpj, pessoa, nota)
        const obs = [`Veio da Prospecção: ${i.empresa}`, [nota, resumoConversa(mensagens)].filter(Boolean).join(' | ')].filter(Boolean).join('. ')
        const q = new URLSearchParams({ nova: '1', cnpj: i.cnpj, obs })
        for (const [k, v] of [['empresa', i.razao_social || i.empresa], ['contato', pessoa.trim()], ['fone', telefoneNacional(i.whatsapp ?? tel)], ['email', i.email ?? '']]) if (v) q.set(k, v)
        aviso('Lead criado. Confira o cadastro e faça a cotação.')
        return nav(`/cotacao?${q}`)
      }
      if (r === 'telefone_errado') {
        const x = await telefoneErrado(i.cnpj, telefoneNacional(tel), certo.trim())
        if (x.fica) { onContato(x.contato); setResultado(null); setCerto(''); return aviso(x.contato.telefone ? `Número trocado. Agora é ${formatarTelefone(x.contato.telefone)}.` : 'Número retirado. Fale por e-mail.') }
        aviso('Número retirado. A empresa volta quando a pesquisa achar outro.')
        return depois()
      }
      const naoContatar = r === 'sem_interesse' && motivo === NAO_CONTATAR
      await registrar(i.cnpj, canal, naoContatar ? 'nao_contatar' : r, [motivo, nota.trim()].filter(Boolean).join('. '), volta)
      aviso(volta ? `Retorno marcado. ${textoRetorno({ status: 'ligar_depois', retornar_em: volta.toISOString() }, new Date())!.texto}.` : r === 'atendeu' ? 'Anotado. A empresa foi para Conversas.' : 'Resultado anotado.')
      depois()
    } catch (e) { aviso(e instanceof Error ? e.message : 'Não deu certo.') } finally { setOcupado(false) }
  }

  const rot = 'text-[13px] font-semibold flex flex-col gap-1'
  return (
    <div className="flex flex-col gap-2.5">
      {titulo && <b className="text-[13px]">{titulo}</b>}
      <div className="flex gap-1.5 flex-wrap" role="group" aria-label="Resultado do contato">
        {([...RESULTADOS_LIGACAO.map((r) => r.valor), 'virou_lead'] as EscolhaResultado[]).filter((v) => v !== 'telefone_errado' || telefoneNacional(tel)).map((v) => (
          <button key={v} type="button" aria-pressed={resultado === v} onClick={() => escolher(v)} className="rounded-full px-3.5 py-2 text-[13px] font-semibold border" style={chip(resultado === v)}>{ROTULO_RES[v]}</button>
        ))}
      </div>
      {resultado && <>
        <p className="text-[13px]" style={{ color: MUDO }}>{oQueAcontece(resultado, { tentativas: i.tentativas ?? 0, motivo, seguinte, temEmail: !!i.email })}</p>
        {resultado === 'ligar_depois' && <>
          <div className="flex gap-1.5 flex-wrap">
            {atalhosRetorno(new Date()).map((a) => <button key={a.rotulo} type="button" aria-pressed={quando === paraCampo(a.quando)} onClick={() => setQuando(paraCampo(a.quando))} className="rounded-full px-3 py-1.5 text-[12px] font-semibold border" style={chip(quando === paraCampo(a.quando))}>{a.rotulo}</button>)}
          </div>
          <label className={rot}>Quando
            <input type="datetime-local" value={quando} onChange={(e) => setQuando(e.target.value)} className={`${campo} font-normal`} style={{ borderColor: LINHA }} /></label>
        </>}
        {resultado === 'sem_interesse' && <div className="flex gap-1.5 flex-wrap" role="group" aria-label="Motivo">
          {MOTIVOS_SEM_INTERESSE.map((m) => <button key={m} type="button" aria-pressed={motivo === m} onClick={() => setMotivo(motivo === m ? null : m)} className="rounded-full px-3 py-1.5 text-[12px] font-semibold border" style={chip(motivo === m)}>{m}</button>)}
        </div>}
        {resultado === 'telefone_errado' && <label className={rot}>Número certo, se descobriu
          <input type="tel" value={certo} onChange={(e) => setCerto(e.target.value)} placeholder="Opcional" className={`${campo} font-normal`} style={{ borderColor: LINHA }} /></label>}
        {(resultado === 'atendeu' || resultado === 'virou_lead') && <label className={rot}>Com quem falou
          <input value={pessoa} onChange={(e) => setNome(e.target.value)} placeholder="Nome" className={`${campo} font-normal`} style={{ borderColor: LINHA }} /></label>}
        {resultado !== 'telefone_errado' && <textarea value={nota} onChange={(e) => setNota(e.target.value)} maxLength={1000} rows={2} aria-label="Anotação" placeholder={resultado === 'atendeu' ? 'O que conversaram' : resultado === 'virou_lead' ? 'Que carga é, de onde para onde' : 'Anotação (opcional)'} className={`${campo} w-full`} style={{ borderColor: LINHA }} />}
      </>}
      <div className="flex gap-2 items-center flex-wrap">
        {resultado === 'sem_resposta' && onEmail && i.email && <button type="button" disabled={ocupado} onClick={() => void salvar(onEmail)} className="rounded-[10px] px-4 py-2.5 text-[14px] font-semibold text-white disabled:opacity-50" style={{ background: AC }}>Salvar e mandar e-mail</button>}
        <button type="button" disabled={ocupado || !!falta} onClick={() => void salvar()} className={`rounded-[10px] px-4 py-2.5 text-[14px] font-semibold disabled:opacity-50 ${resultado === 'sem_resposta' && onEmail && i.email ? 'border bg-white' : 'text-white'}`} style={resultado === 'sem_resposta' && onEmail && i.email ? { borderColor: LINHA, color: TINTA } : { background: AC }}>{ocupado ? 'Salvando…' : resultado === 'virou_lead' ? 'Fazer a cotação' : resultado === 'telefone_errado' && seguinte ? 'Salvar e continuar nesta empresa' : rotulo}</button>
        {falta && <span className="text-[13px]" style={{ color: MUDO }}>{falta}</span>}
      </div>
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
  const [anexos, setAnexos] = useState<AnexoCaixa[]>([])
  const [subindo, setSubindo] = useState(0)
  const arquivo = useRef<HTMLInputElement>(null)
  const carregar = useCallback(() => { void lerConversa(i.cnpj).then((x) => { setC(x); onConversa?.(x) }) }, [i.cnpj, onConversa])
  useEffect(() => { carregar() }, [carregar])
  // pedido na fila: confere sozinho a cada 8 s até a IA devolver o texto; depois de 1 minuto a tela para de esperar e confere a cada 1 minuto
  const naFila = c?.sugestao?.status === 'pendente' || c?.sugestao?.status === 'lendo'
  const tipo = c?.mensagens.some((m) => m.direcao === 'eles') ? 'resposta' : 'primeiro_contato'
  const situacao = useEsperaIa(naFila ? c!.sugestao!.id : null, envio?.ia_ligada?.[tipo], c?.sugestao?.criado_em)
  const iaParada = situacao === 'sem_resposta' || situacao === 'desligada'
  useEffect(() => { if (!naFila) return; const t = setInterval(carregar, situacao === 'esperando' ? 8000 : 60_000); return () => clearInterval(t) }, [naFila, situacao, carregar])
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
  const btn = 'rounded-[10px] px-3 py-2 text-[13px] font-semibold'
  const edit = parte !== 'conversa' && podeEditar && !dispensou ? mexido ?? { para: i.email ?? '', assunto: modelo.assunto, corpo: texto } : null
  const setEdit = setMexido
  const mail = edit ? linkEmail(edit.para || i.email, edit.assunto, edit.corpo) : null
  const zap = edit ? linkWhatsapp(i.whatsapp ?? i.telefone, edit.corpo) : null

  const trava = edit ? travaEnvio(envio, edit.para, edit.assunto, edit.corpo) ?? (subindo ? 'Esperando o anexo terminar de subir.' : null) : null

  async function anexar(lista: FileList | null) {
    const fs = [...(lista ?? [])]
    if (!fs.length) return
    const t = travaAnexos(anexos, fs)
    if (t) return setErroEnvio(t)
    setErroEnvio(''); setSubindo((n) => n + fs.length)
    for (const f of fs) {
      try { const a = await subirAnexo((await lerPerfil()).pessoa_id, f); setAnexos((l) => [...l, a]) } catch (x) { setErroEnvio(x instanceof Error ? x.message : 'Não consegui anexar.') } finally { setSubindo((n) => n - 1) }
    }
  }

  async function enviar() {
    if (!edit || trava) return
    setOcupado(true); setErroEnvio('')
    try {
      const { teste } = await enviarEmailFicha({ cnpj: i.cnpj, para: edit.para.trim(), assunto: edit.assunto, corpo: edit.corpo, ...(anexos.length ? { anexos } : {}) })
      aviso(teste ? 'Enviado em modo teste: foi só para os e-mails de teste.' : `E-mail enviado para ${edit.para.trim()}.`)
      setAnexos([]); setEdit(null); setDispensou(true); carregar(); onEnviado?.('email')
    } catch (e) { setErroEnvio(e instanceof Error ? e.message : 'Não consegui enviar agora.') } finally { setOcupado(false) }
  }
  async function outra() {
    setOcupado(true)
    try { await pedirSugestao(i.cnpj, tipo); aviso('Pedido feito. O texto aparece aqui sozinho.'); carregar() } catch (e) { aviso(e instanceof Error ? e.message : 'Não deu certo.') } finally { setOcupado(false) }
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
              {!ia && <small className="block" style={{ color: MUDO }}>{situacao === 'desligada' ? 'A IA ainda não está ligada. Use este modelo e mude o que quiser.' : situacao === 'sem_resposta' ? 'A IA não respondeu. Use este modelo e mude o que quiser.' : naFila ? 'A IA está escrevendo. O texto aparece aqui sozinho.' : s?.status === 'erro' ? 'A IA não conseguiu escrever desta vez. Tente "Outra versão".' : 'Toque em "Outra versão" para a IA escrever.'}</small>}
            </div>
            <div className="flex gap-1.5 flex-wrap">
              {mexido && mexido.corpo !== texto && <button type="button" onClick={() => setEdit({ ...mexido, corpo: texto })} className="text-[12px] underline px-1" style={{ color: MUDO }}>Voltar ao texto sugerido</button>}
              {!iaParada && <button type="button" disabled={ocupado || naFila} onClick={() => void outra()} className={`${btn} border bg-white disabled:opacity-50`} style={{ borderColor: LINHA, color: TINTA }}>{naFila ? 'Escrevendo…' : 'Outra versão'}</button>}
            </div>
          </div>
          <div className="text-[12px]" style={{ color: MUDO }}>De: <b style={{ color: TINTA }}>{envio?.de ?? 'caixa da RBR'}</b></div>
          <label className="flex items-center gap-2 text-[12px]" style={{ color: MUDO }}>Para
            <input type="email" value={edit.para} onChange={(e) => setEdit({ ...edit, para: e.target.value })} placeholder="e-mail do cliente" className={`${campo} flex-1 min-w-0`} style={{ borderColor: LINHA, color: TINTA }} /></label>
          <input value={edit.assunto} onChange={(e) => setEdit({ ...edit, assunto: e.target.value })} aria-label="Assunto" placeholder="Assunto" className={`${campo} w-full`} style={{ borderColor: LINHA }} />
          <textarea value={edit.corpo} onChange={(e) => setEdit({ ...edit, corpo: e.target.value })} rows={10} aria-label="Texto" className={`${campo} w-full`} style={{ borderColor: LINHA }} />
          {anexos.length + subindo > 0 && <ul className="flex gap-1.5 flex-wrap" aria-label="Anexos">
            {anexos.map((a) => <li key={a.caminho} className="rounded-[8px] border pl-2 text-[12px] flex items-center gap-1 max-w-full" style={{ borderColor: LINHA }}><span className="truncate">📎 {a.nome}</span><span className="whitespace-nowrap" style={{ color: MUDO }}>{tamanhoLegivel(a.tamanho)}</span><button type="button" aria-label={`Tirar ${a.nome}`} onClick={() => setAnexos((l) => l.filter((x) => x !== a))} className="px-2 py-1.5" style={{ color: MUDO }}>×</button></li>)}
            {subindo > 0 && <li className="text-[12px] py-1" style={{ color: MUDO }}>Anexando…</li>}
          </ul>}
          {/* preso no pé da ficha: o botão de enviar fica à vista mesmo com conversa longa */}
          <div className={`${parte ? '' : 'sticky -bottom-4'} bg-white flex gap-2 items-center flex-wrap py-2.5 border-t`} style={{ borderColor: LINHA }}>
            <button type="button" disabled={ocupado || !!trava} onClick={() => void enviar()} className={`${btn} px-5 text-white disabled:opacity-50`} style={{ background: AC }}>{ocupado ? 'Enviando…' : 'Enviar e-mail'}</button>
            <input ref={arquivo} type="file" multiple hidden aria-label="Arquivos para anexar" onChange={(e) => { void anexar(e.target.files); e.target.value = '' }} />
            <button type="button" disabled={ocupado} onClick={() => arquivo.current?.click()} className={`${btn} border bg-white disabled:opacity-50`} style={{ borderColor: LINHA, color: TINTA }}>Anexar</button>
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
