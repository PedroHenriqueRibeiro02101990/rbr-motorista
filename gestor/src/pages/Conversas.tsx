// Comercial · Conversas (era "E-mails"): onde se fala com quem JÁ respondeu; quem ainda não respondeu fica na Prospecção (regra combinada com o Pedro, 22/12).
// Hoje o canal é o e-mail; WhatsApp e ligação entram aqui quando forem integrados. É a caixa do comercial dentro do sistema (era a "Caixa de e-mail" do Radar). Pastas, lista e leitura; a IA resume, classifica,
// direciona e escreve o rascunho, e aprende com o que a pessoa manda. Nada é enviado sem clique.
import { useAoVivo } from '../lib/aoVivo'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CLASSES, PASTAS, VAZIA, encaminhar, fraseAprendizado, linkCotacao, nomeDe, quandoLista, quemE, responder, retomar, separarEntrada, type Acao, type Cadastro, type Classe, type Escrita, type ItemCaixa, type Lista, type MsgAberta, type Pasta, type ResumoIa } from '../lib/comercialCaixa'
import { abrir, buscarCadastro, corrigirClasse, esquecer, lerResumoIa, listar, mudar, type AcaoCaixa } from '../lib/comercialCaixaDb'
import { useEsperaIa } from '../lib/useEsperaIa'
import { lerEnvio, registrar } from '../lib/prospeccaoTrabDb'
import type { EstadoEnvio } from '../lib/prospeccaoTrab'
import Escrever from '../components/emails/Escrever'
import { Conversa, ProximoPasso, SeloClasse, Topo } from '../components/emails/Leitura'
import EmConversa from '../components/emails/EmConversa'
import { AC, AC_TEXTO, LINHA, MUDO, TINTA, campo } from '../components/prospeccao/estilo'

const FEITO: Partial<Record<AcaoCaixa, string>> = { arquivar: 'Arquivado.', excluir: 'Foi para Excluídos.', spam: 'Marcado como spam.', restaurar: 'Voltou para o lugar.' }
const msgErro = (e: unknown) => (e instanceof Error ? e.message : 'Não deu certo.')
const btnTopo = 'rounded-[10px] px-2.5 py-1.5 text-[13px] font-semibold border bg-white'
const menor = 'rounded-[8px] px-2 py-1.5 text-[12px] font-medium hover:bg-[#f0f2f5] disabled:opacity-50'

export default function Conversas({ prospeccao }: { prospeccao: boolean }) {
  const [params, setParams] = useSearchParams()
  const nav = useNavigate()
  const [pasta, setPasta] = useState<Pasta>('entrada')
  const [clientes, setClientes] = useState(() => params.get('ver') === 'clientes') // vista "Em conversa": por empresa, com qualquer canal
  const [busca, setBusca] = useState('')
  const [lista, setLista] = useState<Lista | null>(null)
  const [erro, setErro] = useState('')
  const [aberta, setAberta] = useState<MsgAberta | null>(null)
  const [novo, setNovo] = useState<{ chave: number; e: Escrita } | null>(null)
  const [cadastro, setCadastro] = useState<Cadastro | undefined>(undefined)
  const [respondendo, setRespondendo] = useState(false)
  const [enviada, setEnviada] = useState(false)
  const [envio, setEnvio] = useState<EstadoEnvio | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState<{ texto: string; desfazer?: () => void } | null>(null)
  const [aprendeu, setAprendeu] = useState<ResumoIa | null>(null)
  const pedido = useRef(0)
  const alvo = useRef<string | null>(null)
  const leitura = useRef<HTMLDivElement>(null)

  const avisar = useCallback((texto: string, desfazer?: () => void) => setAviso({ texto, desfazer }), [])
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(null), 6000); return () => clearTimeout(t) }, [aviso])
  // sempre a pasta da tela: um rascunho que termina de gravar depois da troca não pode trazer a lista da pasta anterior
  const atual = useRef({ pasta, busca })
  const carregar = useCallback(async () => {
    const n = ++pedido.current
    try { const l = await listar(atual.current.pasta, atual.current.busca.trim()); if (n === pedido.current) { setLista(l); setErro('') } } catch (e) { if (n === pedido.current) setErro(msgErro(e)) }
  }, [])
  useEffect(() => { atual.current = { pasta, busca }; const t = setTimeout(() => void carregar(), busca ? 300 : 0); return () => clearTimeout(t) }, [carregar, pasta, busca])
  useAoVivo(() => void carregar())
  useEffect(() => { void lerEnvio().then(setEnvio) }, [])

  // a IA ainda está lendo: confere sozinho a cada 8 s (depois de 1 minuto sem resposta, a cada 1 minuto), sem tocar no que a pessoa já escreveu
  const lendo = aberta?.ia === 'pendente' || aberta?.ia === 'lendo'
  const situacao = useEsperaIa(lendo && aberta ? aberta.id : null, envio?.ia_ligada?.caixa)
  const recarregarAberta = useCallback(async (id: string) => { try { const m = await abrir(id); if (alvo.current === id) setAberta(m) } catch { /* tenta de novo depois */ } }, [])
  useEffect(() => { if (!lendo || !aberta) return; const t = setInterval(() => void recarregarAberta(aberta.id), situacao === 'esperando' ? 8000 : 60_000); return () => clearInterval(t) }, [lendo, situacao, aberta, recarregarAberta])

  // já tem cadastro ou não? O vendedor precisa saber antes de cotar
  const abertaId = aberta?.id, abertaCnpj = aberta?.cnpj ?? null, abertaContato = aberta?.contato ?? null
  useEffect(() => {
    setCadastro(undefined)
    if (!abertaId) return
    let vivo = true
    void buscarCadastro(abertaCnpj, abertaContato).then((c) => { if (vivo) setCadastro(c) })
    return () => { vivo = false }
  }, [abertaId, abertaCnpj, abertaContato])
  // voltou da cotação (?msg=): reabre a mesma conversa, uma vez
  const msgDaUrl = params.get('msg'), reabriu = useRef(false)
  useEffect(() => {
    if (!msgDaUrl || reabriu.current) return
    reabriu.current = true
    void abrirMsg(msgDaUrl)
    setParams((p) => { const n = new URLSearchParams(p); n.delete('msg'); return n }, { replace: true })
  }, [msgDaUrl]) // eslint-disable-line react-hooks/exhaustive-deps

  const fechar = () => { alvo.current = null; setAberta(null); setNovo(null); setEnviada(false); setRespondendo(false) }
  async function abrirMsg(id: string) {
    alvo.current = id; setNovo(null); setEnviada(false); setRespondendo(false)
    try {
      const m = await abrir(id)
      if (alvo.current !== id) return
      setAberta(m); leitura.current?.scrollTo(0, 0); if (window.innerWidth < 1024) window.scrollTo(0, 0)
      setRespondendo(m.pasta === 'rascunhos' || (m.direcao === 'entrada' && m.pasta === 'entrada' && !m.respondida_em && !['sair', 'devolucao', 'outro', 'reclamacao', 'promocao'].includes(m.classe ?? '')))
      setLista((l) => l && { ...l, itens: l.itens.map((x) => (x.id === id ? { ...x, lida: true } : x)) })
      void carregar()
    } catch (e) { avisar(msgErro(e)) }
  }
  const trocarPasta = (p: Pasta) => { fechar(); setClientes(false); if (p !== pasta) { setLista(null); setPasta(p) } }
  const escrever = (e: Escrita) => { setClientes(false); alvo.current = null; setAberta(null); setEnviada(false); setNovo({ chave: Date.now(), e }) }

  async function fazer(m: { id: string }, acao: AcaoCaixa) {
    setOcupado(true)
    try {
      await mudar(m.id, acao)
      if (FEITO[acao]) { avisar(FEITO[acao]!, acao === 'restaurar' ? undefined : () => { setAviso(null); void mudar(m.id, 'restaurar').then(carregar, (e) => avisar(msgErro(e))) }); fechar() }
      else if (acao === 'nao_lida') fechar()
      await carregar()
    } catch (e) { avisar(msgErro(e)) } finally { setOcupado(false) }
  }
  async function agir(a: Acao) {
    if (!aberta) return
    if (a === 'cotacao') return nav(linkCotacao(aberta, cadastro))
    if (a === 'nao_contatar' && aberta.cnpj) {
      setOcupado(true)
      try { await registrar(aberta.cnpj, 'email', 'nao_contatar', 'Pediu por e-mail para não receber contato.') } catch (e) { avisar(msgErro(e)); return } finally { setOcupado(false) }
    }
    await fazer(aberta, 'arquivar')
  }
  async function corrigir(c: Classe) {
    if (!aberta) return
    try { await corrigirClasse(aberta.id, c); setAberta({ ...aberta, classe: c }); avisar(`Anotado: "${CLASSES[c].nome}". A IA vai usar isso nos próximos.`); void carregar() } catch (e) { avisar(msgErro(e)) }
  }
  async function depoisDeEnviar() {
    const velho = aberta?.pasta === 'saida' ? aberta.id : null // tentou de novo e saiu: o que tinha falhado sai da frente
    setNovo(null); setRespondendo(false); setEnviada(true)
    if (velho) { try { await mudar(velho, 'excluir') } catch { /* fica em Saída */ } }
    await carregar()
  }

  const verAprendizado = () => void lerResumoIa().then(setAprendeu, (e) => avisar(msgErro(e)))

  const itens = useMemo(() => lista?.itens ?? [], [lista])
  const blocos = useMemo(() => (pasta === 'entrada' && !busca ? separarEntrada(itens) : { primeiro: [], resto: itens }), [itens, pasta, busca])
  const proximo = blocos.primeiro.find((x) => x.id !== aberta?.id) ?? null
  const cont = (p: Pasta) => (lista?.contagem as Record<string, number> | undefined)?.[p] ?? 0
  const lendoAlgo = !!aberta || !!novo || enviada

  const botaoPasta = (p: (typeof PASTAS)[number], celular: boolean) => {
    const on = p.id === pasta && !clientes
    return (
      <button key={p.id} type="button" aria-current={on ? 'page' : undefined} onClick={() => trocarPasta(p.id)} className={`flex items-center justify-between gap-2 text-[14px] whitespace-nowrap ${celular ? 'rounded-full border px-3 py-1.5 bg-white' : 'rounded-[10px] px-3 py-2 w-full'}`}
        style={on ? { background: 'var(--ac-suave)', color: AC_TEXTO, fontWeight: 600, borderColor: AC } : { color: TINTA, borderColor: LINHA }}>
        {p.nome}{cont(p.id) > 0 && <span className="text-[12px] font-semibold tabular-nums" style={{ color: p.id === 'saida' ? '#9a2a2a' : AC_TEXTO }}>{cont(p.id)}</span>}
      </button>
    )
  }
  const botaoClientes = (celular: boolean) => (
    <button type="button" aria-current={clientes ? 'page' : undefined} onClick={() => { fechar(); setClientes(true) }} className={`text-left text-[14px] whitespace-nowrap ${celular ? 'rounded-full border px-3 py-1.5 bg-white' : 'rounded-[10px] px-3 py-2 w-full'}`}
      style={clientes ? { background: 'var(--ac-suave)', color: AC_TEXTO, fontWeight: 600, borderColor: AC } : { color: TINTA, borderColor: LINHA }}>Clientes em conversa</button>
  )
  // ações menores da mensagem: ficam embaixo, na mesma barra do Enviar
  const acoes = aberta && aberta.pasta !== 'rascunhos' ? <>
    <button type="button" onClick={() => escrever(encaminhar(aberta))} className={menor}>Encaminhar</button>
    {['arquivados', 'lixeira', 'spam', 'promocoes'].includes(aberta.pasta) ? <button type="button" disabled={ocupado} onClick={() => void fazer(aberta, 'restaurar')} className={menor}>{aberta.pasta === 'promocoes' ? 'Levar para a Entrada' : 'Restaurar'}</button>
      : aberta.pasta !== 'saida' && <button type="button" disabled={ocupado} onClick={() => void fazer(aberta, 'arquivar')} className={menor}>Arquivar</button>}
    {aberta.direcao === 'entrada' && aberta.pasta === 'entrada' && <>
      <button type="button" disabled={ocupado} onClick={() => void fazer(aberta, 'nao_lida')} className={menor}>Não lida</button>
      <button type="button" disabled={ocupado} onClick={() => void fazer(aberta, 'spam')} className={menor}>Spam</button>
    </>}
    {aberta.pasta !== 'lixeira' && <button type="button" disabled={ocupado} onClick={() => void fazer(aberta, 'excluir')} className={menor} style={{ color: '#9a2a2a' }}>Excluir</button>}
  </> : null
  const linha = (m: ItemCaixa) => {
    const on = m.id === aberta?.id
    return (
      <li key={m.id} className="relative border-b" style={{ borderColor: LINHA }}>
        <button type="button" onClick={() => void abrirMsg(m.id)} aria-current={on ? 'true' : undefined} className="w-full text-left px-3 py-2.5 flex flex-col gap-0.5" style={{ background: on ? 'var(--ac-suave)' : undefined, boxShadow: m.lida ? undefined : `inset 3px 0 0 ${AC}` }}>
          <span className="flex justify-between gap-2 text-[14px]"><span className="truncate" style={{ fontWeight: m.lida ? 500 : 700 }}>{quemE(m)}{m.empresa ? ` · ${m.empresa}` : ''}</span><time className="text-[12px] whitespace-nowrap" style={{ color: MUDO }}>{quandoLista(m.recebido_em, new Date())}</time></span>
          <span className="truncate text-[13px]" style={{ fontWeight: m.lida ? 400 : 600 }}>{m.assunto || 'Sem assunto'}</span>
          <span className="truncate text-[12px]" style={{ color: MUDO }}>{m.resumo ? <><span style={{ color: AC }} aria-hidden>✦ </span>{m.resumo}</> : m.trecho}</span>
          <span className="flex gap-1.5 items-center flex-wrap text-[11px] mt-0.5" style={{ color: MUDO }}>
            {m.classe && m.direcao === 'entrada' && <SeloClasse c={m.classe} />}
            {m.respondida_em && <span>Respondido</span>}{m.anexos > 0 && <span>{m.anexos} {m.anexos === 1 ? 'anexo' : 'anexos'}</span>}
            {m.pasta === 'saida' && <span style={{ color: '#9a2a2a' }}>{m.envio_erro ? 'Não saiu' : 'Saindo'}</span>}
          </span>
        </button>
      </li>
    )
  }
  const titulo = (t: string) => <li className="px-3 py-1.5 text-[12px] font-semibold border-b" style={{ background: '#f7f8fa', color: MUDO, borderColor: LINHA }}>{t}</li>

  return (
    <div className="flex flex-col gap-3" data-testid="emails">
      <div className={`${lendoAlgo ? 'hidden' : 'flex'} lg:hidden items-center gap-2 flex-wrap`}>
        <h1 className="text-[20px] font-bold mr-auto" style={{ fontFamily: 'Archivo, sans-serif' }}>Conversas</h1>
        <button type="button" onClick={verAprendizado} className={btnTopo} style={{ borderColor: LINHA, color: TINTA }}><span style={{ color: AC }} aria-hidden>✦</span> O que a IA aprendeu</button>
        <button type="button" onClick={() => escrever(VAZIA)} className="rounded-[10px] px-4 py-2 text-[14px] font-semibold text-white" style={{ background: AC }}>Escrever</button>
      </div>
      {erro && <p role="alert" className="rounded-[12px] border bg-white px-3 py-2.5 text-[13px]" style={{ borderColor: LINHA }}>{erro}</p>}
      <nav aria-label="Pastas" className={`${lendoAlgo ? 'hidden' : 'flex'} lg:hidden gap-1.5 overflow-x-auto rbr-sem-barra -mx-3 px-3`}>{botaoClientes(true)}{PASTAS.map((p) => botaoPasta(p, true))}</nav>

      <div className="bg-white rounded-[14px] border grid grid-cols-[minmax(0,1fr)] lg:grid-cols-[170px_minmax(280px,360px)_minmax(0,1fr)] lg:h-[calc(100dvh-138px-var(--faixa,0px))] lg:min-h-[480px] lg:overflow-hidden" style={{ borderColor: LINHA }}>
        <nav aria-label="Pastas" className="hidden lg:flex flex-col gap-0.5 p-2 border-r overflow-y-auto" style={{ borderColor: LINHA }}>
          <button type="button" onClick={() => escrever(VAZIA)} className="rounded-[10px] px-4 py-2.5 text-[14px] font-semibold text-white mb-2" style={{ background: AC }}>Escrever</button>
          {botaoClientes(false)}
          <span className="px-3 pt-2 pb-1 text-[12px]" style={{ color: MUDO }}>E-mail</span>
          {PASTAS.map((p) => botaoPasta(p, false))}
          <button type="button" onClick={verAprendizado} className="mt-auto rounded-[10px] px-3 py-2 text-[13px] text-left font-semibold" style={{ color: TINTA }}><span style={{ color: AC }} aria-hidden>✦</span> O que a IA aprendeu</button>
        </nav>

        {clientes ? <div className="lg:col-span-2 min-w-0 lg:overflow-y-auto"><EmConversa aviso={avisar} prospeccao={prospeccao} /></div> : <>
        <section aria-label="Lista" className={`${lendoAlgo ? 'hidden lg:flex' : 'flex'} flex-col min-h-0 min-w-0 lg:border-r`} style={{ borderColor: LINHA }}>
          <div className="p-2 border-b" style={{ borderColor: LINHA }}><input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar nesta pasta" aria-label="Buscar nesta pasta" className={`${campo} w-full`} style={{ borderColor: LINHA }} /></div>
          <ul className="lg:overflow-y-auto flex-1">
            {!lista && !erro && <li className="p-4 text-[13px]" style={{ color: MUDO }}>Carregando…</li>}
            {lista && itens.length === 0 && <li className="p-4 text-[13px]" style={{ color: MUDO }}>{busca ? 'Nada encontrado nesta pasta.' : PASTAS.find((p) => p.id === pasta)!.vazio}</li>}
            {blocos.primeiro.length > 0 && <>{titulo(`Responder primeiro (${blocos.primeiro.length})`)}{blocos.primeiro.map(linha)}{blocos.resto.length > 0 && titulo('Os outros')}</>}
            {blocos.resto.map(linha)}
          </ul>
        </section>

        <section aria-label="Leitura" ref={leitura} className={`${lendoAlgo ? 'flex' : 'hidden lg:flex'} flex-col gap-3 p-3 lg:p-4 min-w-0 lg:overflow-y-auto`}>
          {lendoAlgo && <button type="button" onClick={fechar} className="lg:hidden self-start text-[14px] font-semibold py-1" style={{ color: AC_TEXTO }}>← {PASTAS.find((p) => p.id === pasta)!.nome}</button>}
          {enviada ? (
            <div className="m-auto text-center flex flex-col gap-2 items-center py-10">
              <p className="text-[18px] font-bold" style={{ fontFamily: 'Archivo, sans-serif' }}>E-mail enviado</p>
              <p className="text-[13px]" style={{ color: MUDO }}>{proximo ? `Ainda ${blocos.primeiro.length === 1 ? 'falta 1 para responder' : `faltam ${blocos.primeiro.length} para responder`}.` : 'Não há mais nada esperando resposta.'}</p>
              {proximo && <button type="button" onClick={() => void abrirMsg(proximo.id)} className="rounded-[10px] px-4 py-2.5 text-[14px] font-semibold text-white mt-1" style={{ background: AC }}>Abrir o próximo: {proximo.empresa ?? nomeDe(proximo.de)}</button>}
            </div>
          ) : novo ? (
            <>
              <h2 className="text-[18px] font-bold" style={{ fontFamily: 'Archivo, sans-serif' }}>Novo e-mail</h2>
              <Escrever key={novo.chave} inicial={novo.e} envio={envio} aviso={avisar} onEnviado={() => void depoisDeEnviar()} onFechar={() => { fechar(); void carregar() }} onRascunho={() => void carregar()} />
            </>
          ) : aberta ? (
            <>
              <Topo key={`t-${aberta.id}`} m={aberta} lendo={situacao === 'esperando'} prospeccao={prospeccao} cadastro={aberta.direcao === 'entrada' && aberta.classe !== 'promocao' ? cadastro : undefined} onClasse={(c) => void corrigir(c)} />
              {aberta.pasta === 'saida' && <div role="status" className="rounded-[12px] px-3 py-2.5 text-[13px] flex items-center gap-3 flex-wrap" style={{ background: '#fbe9e9', color: '#7d2020' }}>
                <span className="flex-1 basis-[220px]">{aberta.envio_erro ? 'Este e-mail não saiu, ou a conexão caiu no meio. Confira em Enviados da Hostinger antes de mandar de novo.' : 'Este e-mail está saindo agora.'}</span>
                {aberta.envio_erro && !respondendo && <button type="button" onClick={() => setRespondendo(true)} className={btnTopo} style={{ borderColor: '#e3b9b9', color: '#7d2020' }}>Tentar de novo</button>}</div>}
              {aberta.pasta !== 'rascunhos' && !(aberta.pasta === 'saida' && respondendo) && <Conversa key={`c-${aberta.id}`} m={aberta} aviso={avisar} />}
              {aberta.direcao === 'entrada' && <ProximoPasso m={aberta} semCadastro={cadastro === null} ocupado={ocupado} onAcao={(a) => void agir(a)} />}
              {respondendo && <div>
                <Escrever key={`e-${aberta.id}`} inicial={aberta.direcao === 'entrada' ? responder(aberta) : retomar(aberta)} origem={aberta.direcao === 'entrada' ? aberta : undefined} ia={situacao} envio={envio} aviso={avisar}
                  onEnviado={() => void depoisDeEnviar()} onFechar={() => { setRespondendo(false); if (aberta.pasta === 'rascunhos') fechar(); void carregar() }} onPediuIa={() => void recarregarAberta(aberta.id)} onRascunho={() => void carregar()} acoes={acoes} />
              </div>}
              {!respondendo && <div className="sticky bottom-0 lg:-bottom-4 bg-white border-t py-2.5 flex items-center gap-2 flex-wrap" style={{ borderColor: LINHA }}>
                {aberta.direcao === 'entrada' && <button type="button" onClick={() => setRespondendo(true)} className="rounded-[10px] px-6 py-2 text-[13px] font-semibold text-white" style={{ background: AC }}>Responder</button>}
                <span className="flex gap-0.5 flex-wrap sm:ml-auto">{acoes}</span>
              </div>}
            </>
          ) : (
            <div className="m-auto text-center text-[14px] flex flex-col gap-3 items-center" style={{ color: MUDO }}>
              {proximo ? <><p>{blocos.primeiro.length === 1 ? 'Um cliente espera' : `${blocos.primeiro.length} clientes esperam`} a sua resposta.</p>
                <button type="button" onClick={() => void abrirMsg(proximo.id)} className="rounded-[10px] px-4 py-2.5 text-[14px] font-semibold text-white" style={{ background: AC }}>Começar por {proximo.empresa ?? nomeDe(proximo.de)}</button></> : 'Escolha um e-mail na lista.'}
            </div>
          )}
        </section></>}
      </div>

      {aprendeu && (
        <div className="fixed inset-0 z-40 grid place-items-center p-3" style={{ background: 'rgba(20,26,38,.35)' }} onClick={(e) => { if (e.target === e.currentTarget) setAprendeu(null) }}>
          <div role="dialog" aria-modal="true" aria-label="O que a IA aprendeu" className="bg-white rounded-[16px] w-full max-w-[600px] max-h-[85dvh] overflow-y-auto p-4 flex flex-col gap-3">
            <div className="flex justify-between items-center"><h2 className="text-[18px] font-bold" style={{ fontFamily: 'Archivo, sans-serif' }}>O que a IA aprendeu</h2><button type="button" onClick={() => setAprendeu(null)} className="text-[13px] font-semibold px-2 py-1" style={{ color: AC_TEXTO }}>Fechar</button></div>
            <p className="text-[14px]">{fraseAprendizado(aprendeu)}</p>
            <p className="text-[13px]" style={{ color: MUDO }}>Ela aprende quando você muda o texto antes de enviar e quando corrige o tipo do e-mail. Os exemplos mais parecidos entram no próximo pedido.</p>
            {aprendeu.exemplos.map((x) => (
              <div key={x.id} className="rounded-[12px] border p-3 text-[13px] flex flex-col gap-1" style={{ borderColor: LINHA }}>
                <div className="flex justify-between gap-2 items-center"><SeloClasse c={x.classe} />{aprendeu.pode_esquecer && <button type="button" className="underline text-[12px]" style={{ color: MUDO }} onClick={() => void esquecer(x.id).then(() => setAprendeu({ ...aprendeu, exemplos: aprendeu.exemplos.filter((y) => y.id !== x.id) }), (e) => avisar(msgErro(e)))}>Esquecer</button>}</div>
                <p><span style={{ color: MUDO }}>Cliente:</span> {x.pergunta}</p>
                <p><span style={{ color: MUDO }}>{x.tipo === 'classe' ? 'Correção:' : x.mudou ? 'Você mudou para:' : 'Saiu como ela escreveu:'}</span> {x.tipo === 'classe' ? `${CLASSES[x.classe].nome}${x.classe_ia ? `, e não ${CLASSES[x.classe_ia].nome.toLowerCase()}` : ''}` : x.enviado}</p>
              </div>
            ))}
          </div>
        </div>
      )}
      {aviso && <div role="status" className="fixed left-1/2 -translate-x-1/2 bottom-5 z-50 rounded-[12px] px-4 py-2.5 text-[13px] font-semibold text-white flex gap-3 max-w-[92vw]" style={{ background: '#1f2430' }}>{aviso.texto}{aviso.desfazer && <button type="button" onClick={aviso.desfazer} className="underline">Desfazer</button>}</div>}
    </div>
  )
}
