import { useCallback, useEffect, useState } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { SEGMENTOS_RADAR } from '../lib/radar'
import { formatarTelefone, linkLigar, linkWhatsapp, ordemDoDia, rotuloStatus, textoRetorno, type Acesso, type Conversa, type FilaTrab, type ItemTrab, type PassoDia } from '../lib/prospeccaoTrab'
import { lerFila, liberar, pegar, registrar } from '../lib/prospeccaoTrabDb'
import { AC, AC_TEXTO, LINHA, MSG_WA, MUDO, TINTA, campo, cartao, notaTxt } from '../components/prospeccao/estilo'
import { ConversaSugestao, ResultadoLigacao, SeloRetorno } from '../components/prospeccao/pecas'
import { FimDaRodada, LeadDaVez, ProximoLead } from '../components/prospeccao/Sequencia'

// Prospecção · Meu dia: a pessoa clica em Começar e o sistema entrega um lead por vez (components/prospeccao/Sequencia.tsx).
// A lista inteira continua embaixo, fechada (protótipo de 19/12): fila do dia pela nota, ficha com ligar / WhatsApp / e-mail, resultado e anotação,
// reserva por pessoa. O banco decide tudo (papel, reserva, não contatar, horário); a tela só mostra.
// O Controle (só gestor) fica na engrenagem de Configurações: tela única /controle (Prospecção · Controle).
const UFS = ['AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO']

export default function ProspeccaoTrabalho({ acesso }: { acesso: Acesso }) {
  const gestor = acesso.papel === 'gestor'
  const [params] = useSearchParams()
  if (gestor && params.get('aba') === 'controle') return <Navigate to="/controle" replace />
  return <Trabalho gestor={gestor} emTeste={acesso.em_teste} />
}

// A rodada (quantos feitos, quais pulados) vale para esta aba do navegador: recarregar não perde, fechar a aba zera.
type Rodada = { feitos: number; pulados: string[] }
const CHAVE_RODADA = 'rbr-prospeccao-rodada'
function lerRodada(): Rodada { try { const r = JSON.parse(sessionStorage.getItem(CHAVE_RODADA) ?? ''); return { feitos: Number(r.feitos) || 0, pulados: Array.isArray(r.pulados) ? r.pulados : [] } } catch { return { feitos: 0, pulados: [] } } }
function gravarRodada(r: Rodada) { try { sessionStorage.setItem(CHAVE_RODADA, JSON.stringify(r)) } catch { /* sem armazenamento: só não lembra */ } }

function Trabalho({ gestor, emTeste }: { gestor: boolean; emTeste: boolean }) {
  const [fila, setFila] = useState<FilaTrab | null>(null)
  const [erro, setErro] = useState('')
  const [msg, setMsg] = useState('')
  const [uf, setUf] = useState('')
  const [cidade, setCidade] = useState('')
  const [segmento, setSegmento] = useState('')
  const [todos, setTodos] = useState(false)
  const [params] = useSearchParams()
  const [aberta, setAberta] = useState<string | null>(() => params.get('empresa'))

  const [rodada, setRodada] = useState(lerRodada)
  const [daVez, setDaVez] = useState<{ p: PassoDia; pegouAgora: boolean } | null>(null)
  const [fim, setFim] = useState<'vazio' | 'limite' | null>(null)
  const [buscando, setBuscando] = useState(false)
  const [lista, setLista] = useState(false)

  const ler = useCallback(async () => {
    try { setFila(await lerFila({ uf, cidade, segmento, todos })); setErro('') }
    catch (e) { setErro(e instanceof Error ? e.message : 'Não consegui ler a fila.') }
  }, [uf, cidade, segmento, todos])
  useEffect(() => { void ler() }, [ler])
  // veio de um cartão do Quadro ou do Início que é de outra pessoa: o gestor abre com a fila de todos
  useEffect(() => { if (gestor && fila && !todos && aberta && aberta === params.get('empresa') && ![...fila.minhas, ...fila.livres].some((i) => i.cnpj === aberta)) setTodos(true) }, [gestor, fila, todos, aberta, params])
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(''), 4000); return () => clearTimeout(t) }, [msg])

  async function pegarEmpresa(i: ItemTrab) {
    try {
      const r = await pegar(i.cnpj)
      if (!r.ok) setMsg(r.motivo === 'limite' ? 'Você já está com o máximo de empresas. Conclua ou devolva alguma.' : r.com ? `Essa empresa já está com ${r.com}.` : 'Essa empresa não está mais disponível.')
      else setMsg('Empresa reservada para você.')
    } catch (e) { setMsg(e instanceof Error ? e.message : 'Não deu certo.') }
    setAberta(null)
    void ler()
  }

  /** Entrega o próximo lead: relê a fila, escolhe pela ordem e já reserva se for uma empresa livre. */
  async function proximo(r: Rodada) {
    setRodada(r); gravarRodada(r); setBuscando(true); setFim(null)
    try {
      const limite = 20 + r.pulados.length // os pulados continuam no topo da fila do banco
      let f = await lerFila({ uf, cidade, segmento, limite })
      const fora = new Set(r.pulados)
      let achou: { p: PassoDia; pegouAgora: boolean } | null = null
      let parou: 'vazio' | 'limite' = 'vazio'
      for (let k = 0; k < 10 && !achou; k++) {
        const p = ordemDoDia(f, fora, new Date())[0]
        if (!p) break
        if (p.minha) { achou = { p, pegouAgora: false }; break }
        const g = await pegar(p.item.cnpj)
        if (g.ok) {
          f = await lerFila({ uf, cidade, segmento, limite })
          achou = { p: { ...p, minha: true, item: f.minhas.find((x) => x.cnpj === p.item.cnpj) ?? { ...p.item, status: 'reservada' } }, pegouAgora: true }
        } else if (g.motivo === 'limite') { parou = 'limite'; break }
        else fora.add(p.item.cnpj) // outra pessoa pegou antes: tenta a seguinte
      }
      setFila(f); setDaVez(achou); if (!achou) setFim(parou)
      window.scrollTo({ top: 0 })
    } catch (e) { setMsg(e instanceof Error ? e.message : 'Não consegui buscar o próximo lead.'); setDaVez(null); void ler() } finally { setBuscando(false) }
  }
  async function pular() {
    if (!daVez) return
    const { p, pegouAgora } = daVez
    // reservada só porque chegou a vez dela: volta para a fila geral
    if (pegouAgora) { try { await liberar(p.item.cnpj) } catch (e) { return setMsg(e instanceof Error ? e.message : 'Não consegui pular.') } }
    await proximo({ ...rodada, pulados: [...rodada.pulados, p.item.cnpj] })
  }

  const agora = new Date()
  if (!fila && !erro) return <div className="text-sm" style={{ color: MUDO }}>Carregando…</div>
  const minhas = fila?.minhas ?? []
  const livres = fila?.livres ?? []
  const linhas = [...minhas.map((i) => ({ i, minha: true })), ...livres.map((i) => ({ i, minha: false }))].sort((a, b) => (b.i.nota ?? -1) - (a.i.nota ?? -1))
  const retornos = minhas.flatMap((i) => { const r = textoRetorno(i, agora); return r ? [{ i, r }] : [] }).sort((a, b) => Date.parse(a.i.retornar_em!) - Date.parse(b.i.retornar_em!))
  const sel = linhas.find((l) => l.i.cnpj === aberta)
  const torrada = msg && <div role="status" className="fixed bottom-14 left-1/2 -translate-x-1/2 px-4 py-2 rounded-[10px] text-sm font-semibold text-white z-[60]" style={{ background: TINTA }}>{msg}</div>
  if (daVez) return <>
    <LeadDaVez key={daVez.p.item.cnpj} p={daVez.p} feitos={rodada.feitos} buscando={buscando} horarioOk={fila?.horario_ok ?? true} aviso={setMsg}
      onFeito={() => void proximo({ ...rodada, feitos: rodada.feitos + 1 })} onPular={() => void pular()} onParar={() => { setDaVez(null); void ler() }} />
    {torrada}
  </>
  if (fim) return <><FimDaRodada motivo={fim} feitos={rodada.feitos} max={fila?.reservas_max ?? 30} onVoltar={() => { setLista(fim === 'limite'); setFim(null) }} />{torrada}</>
  const ordem = todos ? [] : ordemDoDia({ minhas, livres }, new Set(rodada.pulados), agora)
  // o que já está no cartão grande não se repete embaixo
  const outrosRetornos = retornos.filter((x) => todos || x.i.cnpj !== ordem[0]?.item.cnpj)
  return (
    <div className="flex flex-col gap-2.5">
      {erro && <div role="alert" className="rounded-[10px] px-4 py-3 text-sm" style={{ background: '#fdecec', color: '#8a1c1c' }}>{erro}</div>}
      {fila && !fila.horario_ok && <div role="status" className="rounded-[10px] px-4 py-2 text-[13px] font-semibold" style={{ background: '#fbefd6', color: '#8a5f14' }}>Fora do horário de ligar (segunda a sexta, 7h às 21h). Dá para preparar a lista e mandar WhatsApp ou e-mail.</div>}
      <div className="flex gap-2 flex-wrap items-center">
        <h1 className="text-[20px] font-bold mr-auto w-full sm:w-auto" style={{ fontFamily: 'Archivo, sans-serif' }}>Meu dia{emTeste && <span className="text-[11px] font-semibold rounded-full px-2 py-0.5 ml-2 align-middle" style={{ background: '#fbefd6', color: '#8a5f14', fontFamily: 'IBM Plex Sans, sans-serif' }}>em teste: só o Pedro vê</span>}</h1>
        <select value={uf} onChange={(e) => setUf(e.target.value)} className={`${campo} w-0 flex-1 sm:flex-none sm:w-auto rounded-full`} style={{ borderColor: LINHA }} aria-label="Estado">
          <option value="">Estado: todos</option>
          {UFS.map((u) => <option key={u} value={u}>{u}</option>)}
        </select>
        <input value={cidade} onChange={(e) => setCidade(e.target.value)} className={`${campo} w-0 flex-1 sm:flex-none sm:w-[150px] rounded-full`} style={{ borderColor: LINHA }} placeholder="Cidade: todas" aria-label="Cidade" />
        <select value={segmento} onChange={(e) => setSegmento(e.target.value)} className={`${campo} w-0 flex-1 sm:flex-none sm:w-auto rounded-full`} style={{ borderColor: LINHA }} aria-label="Segmento">
          <option value="">Segmento: todos</option>
          {SEGMENTOS_RADAR.map((x) => <option key={x.slug} value={x.base}>{x.label}</option>)}
        </select>
      </div>
      {fila && (todos
        ? <div className="bg-white rounded-[14px] border p-4 flex items-center gap-3 flex-wrap text-[14px]" style={{ borderColor: LINHA }}>Você está vendo a fila de todos.<button type="button" onClick={() => setTodos(false)} className="rounded-[10px] px-4 py-2 text-[13px] font-semibold text-white" style={{ background: AC }}>Voltar para a minha</button></div>
        : <ProximoLead ordem={ordem} feitos={rodada.feitos} buscando={buscando} onComecar={() => void proximo(rodada)} onAbrir={setAberta} />)}
      {outrosRetornos.length > 0 && (
        <section className="bg-white rounded-[14px] border overflow-hidden" style={{ borderColor: LINHA }} aria-label="Ligar de novo">
          <h3 className="px-4 pt-3 pb-2 text-[14px] font-bold">Ligar de novo <span className="font-normal" style={{ color: MUDO }}>· você marcou "Ligar depois"</span></h3>
          {outrosRetornos.map(({ i, r }) => (
            <button key={i.cnpj} type="button" onClick={() => setAberta(i.cnpj)} className="w-full text-left flex items-center gap-3 px-4 py-2.5 border-t hover:bg-[#f7f8fa]" style={{ borderColor: LINHA }}>
              <span className="flex-1 min-w-0"><b className="block text-[14px] font-semibold truncate">{i.empresa}</b>
                <small className="block text-[13px] truncate" style={{ color: MUDO }}>{i.ultima_anotacao || formatarTelefone(i.telefone ?? i.whatsapp)}</small></span>
              <SeloRetorno r={r} />
              <span aria-hidden style={{ color: '#b4bac6' }}>›</span>
            </button>
          ))}
        </section>
      )}
      <div className="flex items-center gap-3 flex-wrap">
        <button type="button" aria-expanded={lista || todos} onClick={() => setLista((x) => !x)} disabled={todos} className="rounded-[10px] px-3.5 py-2 text-[13px] font-semibold border bg-white" style={{ borderColor: LINHA }}>{lista || todos ? 'Esconder a lista' : 'Escolher na lista'}</button>
        {fila && <span className="text-[13px]" style={{ color: MUDO }}>{fila.reservas_abertas} de {fila.reservas_max} empresas abertas com você</span>}
        {gestor && <label className="text-[13px] flex items-center gap-1.5"><input type="checkbox" checked={todos} onChange={(e) => setTodos(e.target.checked)} />Ver a fila de todos</label>}
      </div>

      {(lista || todos) && <div className="bg-white rounded-[14px] border overflow-hidden" style={{ borderColor: LINHA }}>
        {linhas.length === 0 && <div className="p-4 text-sm" style={{ color: MUDO }}>Nenhuma empresa com esses filtros.</div>}
        {linhas.map(({ i, minha }, k) => {
          const retorno = minha ? textoRetorno(i, agora) : null
          return (
            <button key={i.cnpj} type="button" onClick={() => setAberta(i.cnpj)} className="w-full text-left flex items-center gap-4 px-4 py-3 transition-colors hover:bg-[#f7f8fa]" style={{ borderTop: k ? `1px solid ${LINHA}` : undefined }}>
              <span className="w-[38px] flex-shrink-0 text-[17px] font-bold tabular-nums" aria-label={`Nota ${notaTxt(i.nota)} de 10`} style={{ color: (i.nota ?? 0) >= 85 ? AC_TEXTO : TINTA, fontFamily: 'Archivo, sans-serif' }}>{notaTxt(i.nota)}</span>
              <span className="flex-1 min-w-0">
                <b className="block text-[14px] font-semibold truncate">{i.empresa}</b>
                <small className="block text-[13px] truncate" style={{ color: MUDO }}>{[i.municipio && `${i.municipio} ${i.uf ?? ''}`.trim(), i.segmento].filter(Boolean).join(' · ')}</small>
              </span>
              <span className="hidden md:block flex-1 min-w-0 text-[13px] truncate" style={{ color: MUDO }}>{i.ultima_anotacao ?? ''}</span>
              <span className="flex gap-1.5 flex-shrink-0 items-center">
                {retorno && <SeloRetorno r={retorno} />}
                {minha
                  ? <span className={`text-[12px] font-semibold rounded-full px-2.5 py-0.5 ${retorno ? 'hidden md:inline' : ''}`} style={{ background: 'var(--ac-suave)', color: AC_TEXTO }}>{i.responsavel_nome && todos ? i.responsavel_nome : 'Sua'}</span>
                  : <span className="text-[12px] px-2.5" style={{ color: MUDO }}>Livre</span>}
                <span aria-hidden style={{ color: '#b4bac6' }}>›</span>
              </span>
            </button>
          )
        })}
      </div>}
      {sel && <Ficha i={sel.i} minha={sel.minha} onFechar={() => setAberta(null)} onPegar={() => void pegarEmpresa(sel.i)} onFeito={() => { setAberta(null); void ler() }} aviso={setMsg} podeEditar={!todos || !sel.i.responsavel_nome} />}
      {torrada}
    </div>
  )
}

function Ficha({ i, minha, onFechar, onPegar, onFeito, aviso, podeEditar }: { i: ItemTrab; minha: boolean; onFechar: () => void; onPegar: () => void; onFeito: () => void; aviso: (m: string) => void; podeEditar: boolean }) {
  const [ocupado, setOcupado] = useState(false)
  const [escrever, setEscrever] = useState(0)
  const [abriuZap, setAbriuZap] = useState(false) // o WhatsApp abre fora: na volta a ficha pergunta se mandou
  const [conversa, setConversa] = useState<Conversa>({ mensagens: [], sugestao: null })
  const tel = i.telefone ?? i.whatsapp
  const ligar = linkLigar(tel), zap = linkWhatsapp(i.whatsapp ?? i.telefone, MSG_WA)
  const site = i.site ? (/^https?:\/\//.test(i.site) ? i.site : `https://${i.site}`) : null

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
          {tel && <div>📞 {formatarTelefone(tel)}</div>}
          {i.whatsapp && <div>💬 {formatarTelefone(i.whatsapp)}</div>}
          {i.email && <div>✉️ {i.email}</div>}
          {site && <div>🌐 <a href={site} target="_blank" rel="noopener noreferrer" className="underline">{i.site}</a></div>}
          {!tel && !i.email && !site && <div style={{ color: MUDO }}>{minha ? 'Sem contato cadastrado.' : 'Pegue a empresa para ver os contatos.'}</div>}
          {minha && i.ultima_anotacao && <div className="mt-1 text-[13px]"><b>Última anotação:</b> {i.ultima_anotacao}</div>}
        </div>
        {!minha ? (
          <button type="button" onClick={onPegar} className={`${btn} w-full text-white mt-2.5`} style={{ background: AC }}>Pegar esta empresa</button>
        ) : (<>
          <div className="min-w-0 lg:col-start-1 lg:row-start-1 lg:row-span-2"><ConversaSugestao i={i} podeEditar={podeEditar} escrever={escrever} aviso={aviso} onConversa={setConversa} /></div>
          <div className="min-w-0 lg:col-start-2 lg:row-start-2">
          <div className="grid grid-cols-3 gap-1.5 mb-3">
            {ligar ? <a href={ligar} className={`${btn} text-white`} style={{ background: AC }}>Ligar</a> : <span className={`${btn} opacity-50 text-white`} style={{ background: AC }}>Ligar</span>}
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
            <ResultadoLigacao i={i} mensagens={conversa.mensagens} aviso={aviso} onFeito={onFeito} />
            <button type="button" disabled={ocupado} onClick={() => void rodar(() => liberar(i.cnpj), 'Devolvida para a fila.')} className="text-[12px] underline mt-2.5" style={{ color: MUDO }}>Devolver para a fila</button>
          </>) : <p className="text-[12px]" style={{ color: MUDO }}>Reserva de outra pessoa: só leitura.</p>}
          </div>
        </>)}
        </div>
      </div>
    </div>
  )
}
