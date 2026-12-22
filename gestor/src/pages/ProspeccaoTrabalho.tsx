import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { SEGMENTOS_RADAR } from '../lib/radar'
import {
  RESULTADOS_LIGACAO, amanhaNove, atalhosRetorno, formatarTelefone, linkEmail, linkLigar, linkWhatsapp, rascunhoModelo, paraCampo, resumoConversa, textoRetorno, rotuloStatus, travaEnvio,
  type Acesso, type Conversa, type EstadoEnvio, type FilaTrab, type ItemTrab, type Resultado,
} from '../lib/prospeccaoTrab'
import { dispensarSugestao, enviarEmailFicha, lerConversa, lerEnvio, lerFila, liberar, pedirSugestao, pegar, registrar, virarLead } from '../lib/prospeccaoTrabDb'

// Prospecção · Meu dia (protótipo aprovado de 19/12): fila do dia pela nota, ficha com ligar / WhatsApp / e-mail, resultado e anotação,
// reserva por pessoa. O banco decide tudo (papel, reserva, não contatar, horário); a tela só mostra.
// O Controle (só gestor) fica na engrenagem de Configurações: tela única /controle (Prospecção · Controle).
const MSG_WA = 'Olá, tudo bem? Aqui é da RBR Cargo, transportadora de carga fechada (truck e carreta). Posso falar com quem cuida do transporte de cargas da empresa?'
const UFS = ['AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO']
const AC = 'var(--ac)', AC_TEXTO = 'var(--ac-texto)', TINTA = 'var(--tinta)', LINHA = 'var(--linha)', MUDO = 'var(--mudo)'
const cartao = 'bg-white rounded-[14px] border p-3'
const campo = 'border rounded-[10px] px-2.5 py-2 text-[14px] bg-white'
const notaTxt = (n: number | null) => (n == null ? '—' : (n / 10).toFixed(1).replace('.', ','))

export default function ProspeccaoTrabalho({ acesso }: { acesso: Acesso }) {
  const gestor = acesso.papel === 'gestor'
  const [params] = useSearchParams()
  if (gestor && params.get('aba') === 'controle') return <Navigate to="/controle" replace />
  return <Trabalho gestor={gestor} emTeste={acesso.em_teste} />
}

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

  const agora = new Date()
  if (!fila && !erro) return <div className="text-sm" style={{ color: MUDO }}>Carregando…</div>
  const minhas = fila?.minhas ?? []
  const livres = fila?.livres ?? []
  const linhas = [...minhas.map((i) => ({ i, minha: true })), ...livres.map((i) => ({ i, minha: false }))].sort((a, b) => (b.i.nota ?? -1) - (a.i.nota ?? -1))
  const retornos = minhas.flatMap((i) => { const r = textoRetorno(i, agora); return r ? [{ i, r }] : [] }).sort((a, b) => Date.parse(a.i.retornar_em!) - Date.parse(b.i.retornar_em!))
  const sel = linhas.find((l) => l.i.cnpj === aberta)
  return (
    <div className="flex flex-col gap-2.5">
      {erro && <div role="alert" className="rounded-[10px] px-4 py-3 text-sm" style={{ background: '#fdecec', color: '#8a1c1c' }}>{erro}</div>}
      {fila && !fila.horario_ok && <div role="status" className="rounded-[10px] px-4 py-2 text-[13px] font-semibold" style={{ background: '#fbefd6', color: '#8a5f14' }}>Fora do horário de ligar (segunda a sexta, 7h às 21h). Dá para preparar a lista e mandar WhatsApp ou e-mail.</div>}
      <div className="rounded-[14px] p-4 bg-white border" style={{ borderColor: LINHA }}>
        <div className="flex items-center gap-2 flex-wrap">
          <h2 className="text-[20px] font-bold" style={{ fontFamily: 'Archivo, sans-serif' }}>Meu dia</h2>
          {emTeste && <span className="text-[11px] font-semibold rounded-full px-2 py-0.5" style={{ background: '#fbefd6', color: '#8a5f14' }}>em teste: só o Pedro vê</span>}
        </div>
        <p className="text-[13px] mt-0.5" style={{ color: MUDO }}>As melhores empresas primeiro. Quem pega uma empresa fica com ela reservada.</p>
        {fila && (
          <div className="grid grid-cols-3 gap-3 mt-3">
            {([['Reservadas por você', `${fila.reservas_abertas} de ${fila.reservas_max}`], ['Para ligar de novo hoje', String(retornos.filter((x) => x.r.tom !== 'futuro').length)], ['Livres na fila', String(livres.length)]] as const).map(([t, v]) => (
              <div key={t}>
                <div className="text-[12px]" style={{ color: MUDO }}>{t}</div>
                <div className="text-[18px] font-bold" style={{ color: TINTA, fontFamily: 'Archivo, sans-serif' }}>{v}</div>
              </div>
            ))}
          </div>
        )}
        {fila && <div className="h-1 rounded-full mt-3" style={{ background: '#eceef2' }}><div className="h-full rounded-full" style={{ width: `${Math.min(100, (fila.reservas_abertas / Math.max(1, fila.reservas_max)) * 100)}%`, background: AC }} /></div>}
      </div>
      {retornos.length > 0 && (
        <section className="bg-white rounded-[14px] border overflow-hidden" style={{ borderColor: LINHA }} aria-label="Ligar de novo">
          <h3 className="px-4 pt-3 pb-2 text-[14px] font-bold">Ligar de novo <span className="font-normal" style={{ color: MUDO }}>· você marcou "Ligar depois"</span></h3>
          {retornos.map(({ i, r }) => (
            <button key={i.cnpj} type="button" onClick={() => setAberta(i.cnpj)} className="w-full text-left flex items-center gap-3 px-4 py-2.5 border-t hover:bg-[#f7f8fa]" style={{ borderColor: LINHA }}>
              <span className="flex-1 min-w-0"><b className="block text-[14px] font-semibold truncate">{i.empresa}</b>
                <small className="block text-[13px] truncate" style={{ color: MUDO }}>{i.ultima_anotacao || formatarTelefone(i.telefone ?? i.whatsapp)}</small></span>
              <SeloRetorno r={r} />
              <span aria-hidden style={{ color: '#b4bac6' }}>›</span>
            </button>
          ))}
        </section>
      )}
      <div className="flex gap-2 flex-wrap items-center">
        <select value={uf} onChange={(e) => setUf(e.target.value)} className={`${campo} rounded-full`} style={{ borderColor: LINHA }} aria-label="Estado">
          <option value="">Estado: todos</option>
          {UFS.map((u) => <option key={u} value={u}>{u}</option>)}
        </select>
        <input value={cidade} onChange={(e) => setCidade(e.target.value)} className={`${campo} w-[150px] rounded-full`} style={{ borderColor: LINHA }} placeholder="Cidade: todas" aria-label="Cidade" />
        <select value={segmento} onChange={(e) => setSegmento(e.target.value)} className={`${campo} rounded-full`} style={{ borderColor: LINHA }} aria-label="Segmento">
          <option value="">Segmento: todos</option>
          {SEGMENTOS_RADAR.map((x) => <option key={x.slug} value={x.base}>{x.label}</option>)}
        </select>
        {gestor && <label className="text-[13px] flex items-center gap-1.5"><input type="checkbox" checked={todos} onChange={(e) => setTodos(e.target.checked)} />Ver a fila de todos</label>}
      </div>

      <div className="bg-white rounded-[14px] border overflow-hidden" style={{ borderColor: LINHA }}>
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
      </div>
      {sel && <Ficha i={sel.i} minha={sel.minha} onFechar={() => setAberta(null)} onPegar={() => void pegarEmpresa(sel.i)} onFeito={() => { setAberta(null); void ler() }} aviso={setMsg} podeEditar={!todos || !sel.i.responsavel_nome} />}
      {msg && <div role="status" className="fixed bottom-6 left-1/2 -translate-x-1/2 px-4 py-2 rounded-[10px] text-sm font-semibold text-white z-[60]" style={{ background: TINTA }}>{msg}</div>}
    </div>
  )
}

function SeloRetorno({ r }: { r: NonNullable<ReturnType<typeof textoRetorno>> }) {
  const cor = r.tom === 'vencido' ? { background: '#fbe9e9', color: '#9a2a2a' } : r.tom === 'hoje' ? { background: 'var(--ac-suave)', color: AC_TEXTO } : { background: '#f0f2f5', color: MUDO }
  return <span className="text-[12px] font-semibold rounded-full px-2.5 py-0.5 whitespace-nowrap flex-shrink-0" style={cor}>{r.texto}</span>
}

type Escolha = Resultado | 'virou_lead'
const ROTULO_RES: Record<string, string> = { atendeu: 'Atendeu', sem_resposta: 'Não atendeu', ligar_depois: 'Ligar depois', sem_interesse: 'Sem interesse', telefone_errado: 'Telefone errado', nao_contatar: 'Não contatar', virou_lead: 'Virou lead' }

function Ficha({ i, minha, onFechar, onPegar, onFeito, aviso, podeEditar }: { i: ItemTrab; minha: boolean; onFechar: () => void; onPegar: () => void; onFeito: () => void; aviso: (m: string) => void; podeEditar: boolean }) {
  const nav = useNavigate()
  const [resultado, setResultado] = useState<Escolha>('atendeu')
  const [nota, setNota] = useState('')
  const [quando, setQuando] = useState(() => paraCampo(amanhaNove(new Date())))
  const [contato, setContato] = useState('')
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
  async function salvar() {
    if (resultado === 'virou_lead') {
      setOcupado(true)
      try { await virarLead(i.cnpj, contato, nota); aviso('Virou lead. Agora é só fazer a cotação.')
        const obs = [`Lead da Prospecção: ${i.empresa} (CNPJ ${i.cnpj})`, contato && `Contato: ${contato}`, tel && `Telefone: ${formatarTelefone(tel)}`, i.email && `E-mail: ${i.email}`, (nota || resumoConversa(conversa.mensagens)) && `Conversa: ${[nota, resumoConversa(conversa.mensagens)].filter(Boolean).join(' | ')}`].filter(Boolean).join('. ')
        nav(`/cotacao?nova=1&obs=${encodeURIComponent(obs)}`) } catch (e) { aviso(e instanceof Error ? e.message : 'Não deu certo.') } finally { setOcupado(false) }
      return
    }
    const r = resultado
    const volta = r === 'ligar_depois' ? (quando ? new Date(quando) : amanhaNove(new Date())) : undefined
    if (volta && volta.getTime() <= Date.now()) return aviso('Escolha um dia e hora que ainda não passaram.')
    await rodar(() => registrar(i.cnpj, 'ligacao', r, nota, volta), volta ? `Retorno marcado. ${textoRetorno({ status: 'ligar_depois', retornar_em: volta.toISOString() }, new Date())!.texto}.` : 'Ligação registrada.')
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
              <button type="button" disabled={ocupado} onClick={() => void rodar(() => registrar(i.cnpj, 'whatsapp', 'enviado', nota, undefined), 'WhatsApp anotado no histórico.')} className={`${btn} text-white disabled:opacity-50`} style={{ background: AC }}>Sim, anotar</button>
              <button type="button" onClick={() => setAbriuZap(false)} className={`${btn} border bg-white`} style={{ borderColor: LINHA, color: TINTA }}>Não</button>
            </div>
          )}
          {podeEditar ? (<>
            <b className="text-[13px]">Resultado da ligação</b>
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
            <textarea value={nota} onChange={(e) => setNota(e.target.value)} maxLength={1000} rows={3} placeholder="Anotação" className={`${campo} w-full`} style={{ borderColor: LINHA }} />
            <div className="flex gap-2 flex-wrap items-center mt-2.5">
              <button type="button" disabled={ocupado} onClick={() => void salvar()} className={`${btn} text-white disabled:opacity-50`} style={{ background: AC }}>Salvar</button>
              <button type="button" disabled={ocupado} onClick={() => void rodar(() => liberar(i.cnpj), 'Devolvida para a fila.')} className="text-[12px] underline ml-auto" style={{ color: MUDO }}>Devolver para a fila</button>
            </div>
          </>) : <p className="text-[12px]" style={{ color: MUDO }}>Reserva de outra pessoa: só leitura.</p>}
          </div>
        </>)}
        </div>
      </div>
    </div>
  )
}

const fmtQuando = (iso: string) => { const d = new Date(iso); return `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` }

/** Conversa da empresa + quadro "Sugestão do agente" (igual ao aprovado na Caixa de e-mail do Radar). Sem IA ligada mostra um modelo, marcado como modelo. */
function ConversaSugestao({ i, podeEditar, escrever, aviso, onConversa }: { i: ItemTrab; podeEditar: boolean; escrever: number; aviso: (m: string) => void; onConversa: (c: Conversa) => void }) {
  const [c, setC] = useState<Conversa | null>(null)
  // null = ninguém mexeu ainda: a caixa mostra a sugestão do momento (e troca sozinha quando a IA devolve outra)
  const [mexido, setMexido] = useState<{ para: string; assunto: string; corpo: string } | null>(null)
  const caixa = useRef<HTMLDivElement>(null)
  const [envio, setEnvio] = useState<EstadoEnvio | null>(null)
  const [erroEnvio, setErroEnvio] = useState('')
  const [dispensou, setDispensou] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const carregar = useCallback(() => { void lerConversa(i.cnpj).then((x) => { setC(x); onConversa(x) }) }, [i.cnpj, onConversa])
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
  const edit = podeEditar && !dispensou ? mexido ?? { para: i.email ?? '', assunto: modelo.assunto, corpo: texto } : null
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
      setEdit(null); setDispensou(true); carregar()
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
    try { await registrar(i.cnpj, canal, 'enviado', edit.corpo.slice(0, 1000)); aviso(canal === 'email' ? 'E-mail registrado.' : 'WhatsApp registrado.'); setEdit(null); setDispensou(true); carregar() } catch (e) { aviso(e instanceof Error ? e.message : 'Não deu certo.') } finally { setOcupado(false) }
  }

  return (
    <div className="flex flex-col gap-2">
      {c.mensagens.length > 0 && (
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
          <div className="sticky -bottom-4 bg-white flex gap-2 items-center flex-wrap py-2.5 border-t" style={{ borderColor: LINHA }}>
            <button type="button" disabled={ocupado || !!trava} onClick={() => void enviar()} className={`${btn} px-5 text-white disabled:opacity-50`} style={{ background: AC }}>{ocupado ? 'Enviando…' : 'Enviar e-mail'}</button>
            <button type="button" onClick={() => void dispensar()} className="text-[12px] underline px-2" style={{ color: MUDO }}>Dispensar</button>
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
