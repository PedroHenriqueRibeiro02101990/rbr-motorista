import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { SEGMENTOS_RADAR } from '../lib/radar'
import {
  RESULTADOS_LIGACAO, amanhaNove, formatarTelefone, linkEmail, linkLigar, linkWhatsapp, rascunhoModelo, resumoConversa, retornoVencido, rotuloStatus,
  type Acesso, type Conversa, type FilaTrab, type ItemTrab, type Resultado,
} from '../lib/prospeccaoTrab'
import { dispensarSugestao, lerConversa, lerFila, lerResumo, liberar, pedirSugestao, pegar, registrar, virarLead, type Resumo } from '../lib/prospeccaoTrabDb'

// Prospecção · Meu dia (protótipo aprovado de 19/12): fila do dia pela nota, ficha com ligar / WhatsApp / e-mail, resultado e anotação,
// reserva por pessoa. O banco decide tudo (papel, reserva, não contatar, horário); a tela só mostra.
// O Controle (só gestor) saiu da página: fica na engrenagem de Configurações.
const MSG_WA = 'Olá, tudo bem? Aqui é da RBR Cargo, transportadora de carga fechada (truck e carreta). Posso falar com quem cuida do transporte de cargas da empresa?'
const UFS = ['AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO']
const NAVY = '#1E2761', OURO = '#B8863B', LINHA = '#e3e6f0', MUDO = '#6b7090'
const cartao = 'bg-white rounded-[14px] border p-3'
const campo = 'border rounded-[10px] px-2.5 py-2 text-[14px] bg-white'
const iniciais = (n: string) => n.split(/\s+/).filter((p) => p.length > 2).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || n.slice(0, 2).toUpperCase()
const notaTxt = (n: number | null) => (n == null ? '—' : (n / 10).toFixed(1).replace('.', ','))

export default function ProspeccaoTrabalho({ acesso }: { acesso: Acesso }) {
  const gestor = acesso.papel === 'gestor'
  const [params] = useSearchParams()
  if (gestor && params.get('aba') === 'controle') {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <Link to="/configuracoes" className="text-[13px] font-semibold" style={{ color: NAVY }}>← Configurações</Link>
          <h1 className="text-[18px] font-bold" style={{ color: NAVY }}>Controle da Prospecção</h1>
        </div>
        <Controle />
      </div>
    )
  }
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
  const [aberta, setAberta] = useState<string | null>(null)

  const ler = useCallback(async () => {
    try { setFila(await lerFila({ uf, cidade, segmento, todos })); setErro('') }
    catch (e) { setErro(e instanceof Error ? e.message : 'Não consegui ler a fila.') }
  }, [uf, cidade, segmento, todos])
  useEffect(() => { void ler() }, [ler])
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
  const sel = linhas.find((l) => l.i.cnpj === aberta)
  return (
    <div className="flex flex-col gap-2.5">
      {erro && <div role="alert" className="rounded-[10px] px-4 py-3 text-sm" style={{ background: '#fdecec', color: '#8a1c1c' }}>{erro}</div>}
      {fila && !fila.horario_ok && <div role="status" className="rounded-[10px] px-4 py-2 text-[13px] font-semibold" style={{ background: '#fbefd6', color: '#8a5f14' }}>Fora do horário de ligar (segunda a sexta, 7h às 21h). Dá para preparar a lista e mandar WhatsApp ou e-mail.</div>}
      <div className="rounded-[20px] p-4 md:p-5 text-white relative overflow-hidden" style={{ background: 'linear-gradient(135deg,#12173D 0%,#1E2761 65%,#2b3680 100%)', boxShadow: '0 10px 28px rgba(18,23,61,.22)' }}>
        <span aria-hidden className="absolute -right-10 -top-12 w-44 h-44 rounded-full" style={{ background: 'radial-gradient(circle,rgba(211,165,90,.4),transparent 70%)' }} />
        <div className="flex items-center gap-2 flex-wrap relative">
          <h2 className="text-[22px] md:text-[26px] font-extrabold" style={{ fontFamily: 'Archivo, sans-serif' }}>Meu dia</h2>
          {emTeste && <span className="text-[11px] font-semibold rounded-full px-2 py-0.5" style={{ background: '#fbefd6', color: '#8a5f14' }}>em teste: só o Pedro vê</span>}
        </div>
        <p className="text-[13px] mt-0.5 relative" style={{ color: '#c9cff0' }}>As melhores empresas primeiro. Quem pega uma empresa fica com ela reservada.</p>
        {fila && (
          <div className="grid grid-cols-3 gap-2 mt-3 relative">
            {([['Reservadas por você', `${fila.reservas_abertas} de ${fila.reservas_max}`], ['Retornos vencidos', String(minhas.filter((m) => retornoVencido(m, agora)).length)], ['Livres na fila', String(livres.length)]] as const).map(([t, v]) => (
              <div key={t} className="rounded-[12px] px-3 py-2" style={{ background: 'rgba(255,255,255,.08)', border: '1px solid rgba(255,255,255,.12)' }}>
                <div className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: '#aab2dd' }}>{t}</div>
                <div className="text-[18px] font-extrabold" style={{ color: '#D3A55A', fontFamily: 'Archivo, sans-serif' }}>{v}</div>
              </div>
            ))}
          </div>
        )}
        {fila && <div className="h-1.5 rounded-full mt-3 relative" style={{ background: 'rgba(255,255,255,.15)' }}><div className="h-full rounded-full" style={{ width: `${Math.min(100, (fila.reservas_abertas / Math.max(1, fila.reservas_max)) * 100)}%`, background: 'linear-gradient(90deg,#B8863B,#D3A55A)' }} /></div>}
      </div>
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

      <div className="flex flex-col gap-2">
        {linhas.length === 0 && <div className={`${cartao} py-4 text-sm`} style={{ borderColor: LINHA, color: MUDO }}>Nenhuma empresa com esses filtros.</div>}
        {linhas.map(({ i, minha }, k) => (
          <button key={i.cnpj} type="button" onClick={() => setAberta(i.cnpj)} className="w-full text-left flex items-center gap-3 p-3 bg-white rounded-[16px] border transition-shadow hover:shadow-[0_8px_20px_rgba(18,23,61,.14)]" style={{ borderColor: minha ? '#D3A55A' : LINHA, borderLeftWidth: 4, borderLeftColor: minha ? OURO : NAVY, boxShadow: '0 1px 3px rgba(18,23,61,.08)' }} data-k={k}>
            <span className="w-[38px] h-[38px] rounded-full grid place-items-center flex-shrink-0 text-[14px] font-extrabold" style={{ background: NAVY, color: '#D3A55A', fontFamily: 'Archivo, sans-serif' }}>{iniciais(i.empresa)}</span>
            <span className="flex-1 min-w-0">
              <b className="block text-[14px] truncate">{i.empresa}</b>
              <small className="block truncate" style={{ color: MUDO }}>{[i.municipio && `${i.municipio} ${i.uf ?? ''}`.trim(), i.segmento].filter(Boolean).join(' · ')}</small>
              {minha && <span className="inline-block text-[11px] font-semibold rounded-full px-2 py-0.5 mt-0.5" style={{ background: '#fbefd6', color: '#8a5f14' }}>🔒 {i.responsavel_nome && todos ? `reservada para ${i.responsavel_nome}` : 'reservada para você'}</span>}
              {minha && retornoVencido(i, agora) && <span className="inline-block text-[11px] font-semibold rounded-full px-2 py-0.5 mt-0.5 ml-1" style={{ background: '#fbe3e3', color: '#9a2a2a' }}>retorno vencido</span>}
            </span>
            <span className="relative w-[46px] h-[46px] rounded-full grid place-items-center flex-shrink-0" aria-label={`Nota ${notaTxt(i.nota)} de 10`} style={{ background: `conic-gradient(${OURO} ${(i.nota ?? 0) * 3.6}deg, #e8eaf3 0)` }}>
              <span className="w-[36px] h-[36px] rounded-full bg-white grid place-items-center text-[14px] font-extrabold" style={{ color: NAVY, fontFamily: 'Archivo, sans-serif' }}>{notaTxt(i.nota)}</span>
            </span>
          </button>
        ))}
      </div>
      {sel && <Ficha i={sel.i} minha={sel.minha} onFechar={() => setAberta(null)} onPegar={() => void pegarEmpresa(sel.i)} onFeito={() => { setAberta(null); void ler() }} aviso={setMsg} podeEditar={!todos || !sel.i.responsavel_nome} />}
      {msg && <div role="status" className="fixed bottom-6 left-1/2 -translate-x-1/2 px-4 py-2 rounded-[10px] text-sm font-semibold text-white z-[60]" style={{ background: NAVY }}>{msg}</div>}
    </div>
  )
}

type Escolha = Resultado | 'virou_lead'
const ROTULO_RES: Record<string, string> = { atendeu: 'Atendeu', sem_resposta: 'Não atendeu', ligar_depois: 'Ligar depois', sem_interesse: 'Sem interesse', telefone_errado: 'Telefone errado', nao_contatar: 'Não contatar', virou_lead: 'Virou lead' }

function Ficha({ i, minha, onFechar, onPegar, onFeito, aviso, podeEditar }: { i: ItemTrab; minha: boolean; onFechar: () => void; onPegar: () => void; onFeito: () => void; aviso: (m: string) => void; podeEditar: boolean }) {
  const nav = useNavigate()
  const [resultado, setResultado] = useState<Escolha>('atendeu')
  const [nota, setNota] = useState('')
  const [quando, setQuando] = useState('')
  const [contato, setContato] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [conversa, setConversa] = useState<Conversa>({ mensagens: [], sugestao: null })
  const tel = i.telefone ?? i.whatsapp
  const ligar = linkLigar(tel), zap = linkWhatsapp(i.whatsapp ?? i.telefone, MSG_WA), mail = linkEmail(i.email, 'Transporte de cargas - RBR Cargo')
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
    await rodar(() => registrar(i.cnpj, 'ligacao', r, nota, r === 'ligar_depois' ? (quando ? new Date(quando) : amanhaNove(new Date())) : undefined), 'Ligação registrada.')
  }
  const toque = (canal: 'whatsapp' | 'email') => () => rodar(() => registrar(i.cnpj, canal, 'enviado', nota, undefined), canal === 'whatsapp' ? 'WhatsApp registrado.' : 'E-mail registrado.')
  const btn = 'rounded-[10px] px-3 py-2.5 text-[13px] font-semibold text-center'

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center" style={{ background: 'rgba(18,23,61,.6)' }} onClick={(e) => { if (e.target === e.currentTarget) onFechar() }}>
      <div className="bg-white w-full max-w-[560px] max-h-[90vh] overflow-auto rounded-t-[18px] md:rounded-[18px] p-4" role="dialog" aria-label={i.empresa}>
        <div className="-mx-4 -mt-4 mb-3 px-4 pt-4 pb-3 rounded-t-[18px] text-white relative overflow-hidden" style={{ background: 'linear-gradient(135deg,#12173D 0%,#1E2761 70%,#2b3680 100%)' }}>
          <span aria-hidden className="absolute -right-8 -top-10 w-36 h-36 rounded-full" style={{ background: 'radial-gradient(circle,rgba(211,165,90,.4),transparent 70%)' }} />
          <button type="button" onClick={onFechar} aria-label="Fechar" className="absolute right-3 top-3 w-8 h-8 rounded-full text-white" style={{ background: 'rgba(255,255,255,.14)' }}>✕</button>
          <div className="flex items-center gap-3 relative pr-10">
            <span className="w-[52px] h-[52px] rounded-full grid place-items-center flex-shrink-0" style={{ background: `conic-gradient(#D3A55A ${(i.nota ?? 0) * 3.6}deg, rgba(255,255,255,.18) 0)` }} aria-label={`Nota ${notaTxt(i.nota)} de 10`}>
              <span className="w-[42px] h-[42px] rounded-full grid place-items-center text-[15px] font-extrabold" style={{ background: '#12173D', color: '#D3A55A', fontFamily: 'Archivo, sans-serif' }}>{notaTxt(i.nota)}</span>
            </span>
            <div className="min-w-0">
              <h2 className="text-[19px] font-extrabold leading-tight" style={{ fontFamily: 'Archivo, sans-serif' }}>{i.empresa}</h2>
              <small style={{ color: '#c9cff0' }}>{[i.municipio && `${i.municipio} ${i.uf ?? ''}`.trim(), i.segmento].filter(Boolean).join(' · ')}{minha ? ` · ${rotuloStatus(i.status)}` : ''}</small>
            </div>
          </div>
        </div>
        <div className={`${cartao} my-2.5 text-[14px] flex flex-col gap-0.5`} style={{ borderColor: LINHA }}>
          {tel && <div>📞 {formatarTelefone(tel)}</div>}
          {i.whatsapp && <div>💬 {formatarTelefone(i.whatsapp)}</div>}
          {i.email && <div>✉️ {i.email}</div>}
          {site && <div>🌐 <a href={site} target="_blank" rel="noopener noreferrer" className="underline">{i.site}</a></div>}
          {!tel && !i.email && !site && <div style={{ color: MUDO }}>{minha ? 'Sem contato cadastrado.' : 'Pegue a empresa para ver os contatos.'}</div>}
          {minha && i.ultima_anotacao && <div className="mt-1 text-[13px]"><b>Última anotação:</b> {i.ultima_anotacao}</div>}
        </div>
        {!minha ? (
          <button type="button" onClick={onPegar} className={`${btn} w-full text-white`} style={{ background: OURO }}>Pegar esta empresa</button>
        ) : (<>
          <ConversaSugestao i={i} podeEditar={podeEditar} aviso={aviso} onConversa={setConversa} />
          <div className="grid grid-cols-3 gap-1.5 my-2.5">
            {ligar ? <a href={ligar} className={`${btn} text-white`} style={{ background: NAVY }}>Ligar</a> : <span className={`${btn} opacity-50 text-white`} style={{ background: NAVY }}>Ligar</span>}
            {zap ? <a href={zap} target="_blank" rel="noopener noreferrer" className={`${btn} text-white`} style={{ background: OURO }}>WhatsApp</a> : <span className={`${btn} opacity-50 text-white`} style={{ background: OURO }}>WhatsApp</span>}
            {mail ? <a href={mail} className={`${btn} border`} style={{ borderColor: NAVY, color: NAVY }}>E-mail</a> : <span className={`${btn} border opacity-50`} style={{ borderColor: NAVY, color: NAVY }}>E-mail</span>}
          </div>
          {podeEditar ? (<>
            <b className="text-[13px]">Resultado</b>
            <div className="flex gap-1.5 flex-wrap my-1.5">
              {([...RESULTADOS_LIGACAO.map((r) => r.valor), 'virou_lead'] as Escolha[]).map((v) => (
                <button key={v} type="button" aria-pressed={resultado === v} onClick={() => setResultado(v)} className="rounded-full px-3.5 py-2 text-[13px] font-semibold border" style={resultado === v ? { background: NAVY, color: '#fff', borderColor: NAVY } : { background: '#fff', color: NAVY, borderColor: NAVY }}>{ROTULO_RES[v]}</button>
              ))}
            </div>
            {resultado === 'ligar_depois' && <label className="text-[12px] font-semibold flex flex-col gap-1 mb-1.5">Quando
              <input type="datetime-local" value={quando} onChange={(e) => setQuando(e.target.value)} className={campo} style={{ borderColor: LINHA }} /></label>}
            {resultado === 'virou_lead' && <label className="text-[12px] font-semibold flex flex-col gap-1 mb-1.5">Nome de quem conversou
              <input value={contato} onChange={(e) => setContato(e.target.value)} className={campo} style={{ borderColor: LINHA }} /><span className="font-normal" style={{ color: MUDO }}>Só vira lead depois de uma conversa. Em seguida abre a cotação.</span></label>}
            {resultado === 'nao_contatar' && <p className="text-[12px] mb-1.5" style={{ color: MUDO }}>A empresa e os telefones dela saem da fila para sempre (LGPD).</p>}
            <textarea value={nota} onChange={(e) => setNota(e.target.value)} maxLength={1000} rows={3} placeholder="Anotação" className={`${campo} w-full`} style={{ borderColor: LINHA }} />
            <div className="flex gap-2 flex-wrap items-center mt-2.5">
              <button type="button" disabled={ocupado} onClick={() => void salvar()} className={`${btn} text-white disabled:opacity-50`} style={{ background: OURO }}>Salvar</button>
              <button type="button" disabled={ocupado} onClick={() => void toque('whatsapp')()} className={`${btn} border`} style={{ borderColor: LINHA, color: NAVY }}>Mandei WhatsApp</button>
              <button type="button" disabled={ocupado} onClick={() => void toque('email')()} className={`${btn} border`} style={{ borderColor: LINHA, color: NAVY }}>Mandei e-mail</button>
              <button type="button" disabled={ocupado} onClick={() => void rodar(() => liberar(i.cnpj), 'Devolvida para a fila.')} className="text-[12px] underline ml-auto" style={{ color: MUDO }}>Devolver para a fila</button>
            </div>
          </>) : <p className="text-[12px]" style={{ color: MUDO }}>Reserva de outra pessoa: só leitura.</p>}
        </>)}
      </div>
    </div>
  )
}

const fmtQuando = (iso: string) => { const d = new Date(iso); return `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` }

/** Conversa da empresa + quadro "Sugestão do agente" (igual ao aprovado na Caixa de e-mail do Radar). Sem IA ligada mostra um modelo, marcado como modelo. */
function ConversaSugestao({ i, podeEditar, aviso, onConversa }: { i: ItemTrab; podeEditar: boolean; aviso: (m: string) => void; onConversa: (c: Conversa) => void }) {
  const [c, setC] = useState<Conversa | null>(null)
  const [edit, setEdit] = useState<{ assunto: string; corpo: string } | null>(null)
  const [dispensou, setDispensou] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const carregar = useCallback(() => { void lerConversa(i.cnpj).then((x) => { setC(x); onConversa(x) }) }, [i.cnpj, onConversa])
  useEffect(() => { carregar() }, [carregar])
  if (!c) return <div className="text-[12px] my-2" style={{ color: MUDO }}>Carregando a conversa…</div>

  const modelo = rascunhoModelo(c.mensagens)
  const s = c.sugestao
  const ia = s?.status === 'ok' && s.texto ? s : null
  const fila = s && (s.status === 'pendente' || s.status === 'lendo')
  const texto = ia ? ia.texto! : modelo.corpo
  const porque = ia ? (ia.motivo ?? 'Sugestão da IA.') : modelo.motivo
  const tipo = c.mensagens.some((m) => m.direcao === 'eles') ? 'resposta' : 'primeiro_contato'
  const btn = 'rounded-[10px] px-3 py-2 text-[13px] font-semibold'
  const mail = edit ? linkEmail(i.email, edit.assunto, edit.corpo) : null
  const zap = edit ? linkWhatsapp(i.whatsapp ?? i.telefone, edit.corpo) : null

  async function outra() {
    setOcupado(true)
    try { await pedirSugestao(i.cnpj, tipo); aviso('Pedido feito. A IA responde quando o Agente do PC estiver ligado.'); carregar() } catch (e) { aviso(e instanceof Error ? e.message : 'Não deu certo.') } finally { setOcupado(false) }
  }
  async function dispensar() {
    setDispensou(true)
    if (ia) { try { await dispensarSugestao(ia.id) } catch { /* só esconde */ } }
  }
  async function registrarEnvio(canal: 'email' | 'whatsapp') {
    if (!edit) return
    setOcupado(true)
    try { await registrar(i.cnpj, canal, 'enviado', edit.corpo.slice(0, 1000)); aviso(canal === 'email' ? 'E-mail registrado.' : 'WhatsApp registrado.'); setEdit(null); carregar() } catch (e) { aviso(e instanceof Error ? e.message : 'Não deu certo.') } finally { setOcupado(false) }
  }

  return (
    <div className="my-2.5 flex flex-col gap-2">
      {c.mensagens.length > 0 && (
        <div className="flex flex-col gap-1.5" aria-label="Conversa">
          {c.mensagens.slice(0, 4).reverse().map((m, k) => (
            <div key={k} className="rounded-[12px] border px-3 py-2 text-[13px]" style={m.direcao === 'nos' ? { background: '#F5F6FA', borderColor: LINHA, marginRight: 24 } : { background: '#fff', borderColor: LINHA, marginLeft: 24 }}>
              <div className="flex justify-between gap-2 text-[11px] font-semibold" style={{ color: MUDO }}><span>{m.direcao === 'nos' ? 'RBR' : (m.de ?? i.empresa).replace(/<.*>/, '').trim()} · {m.canal === 'email' ? 'e-mail' : m.canal === 'ligacao' ? 'ligação' : m.canal}</span><span>{fmtQuando(m.quando)}</span></div>
              <div className="whitespace-pre-wrap mt-0.5">{m.texto}</div>
            </div>
          ))}
        </div>
      )}
      {podeEditar && !dispensou && !edit && (
        <div className="rounded-[14px] border p-3" style={{ borderColor: '#D3A55A', background: 'linear-gradient(180deg,#f8efdc,#fffaf1)' }}>
          <div className="flex items-start gap-2.5">
            <span className="w-8 h-8 rounded-full flex-shrink-0 grid place-items-center text-white text-[14px]" style={{ background: `conic-gradient(${OURO},${NAVY},${OURO})` }} aria-hidden>✦</span>
            <div className="min-w-0">
              <b className="block text-[14px]" style={{ color: NAVY }}>Sugestão do agente{ia ? '' : ' · modelo'}</b>
              <small className="block" style={{ color: MUDO }}>{porque}</small>
            </div>
          </div>
          <pre className="whitespace-pre-wrap text-[13px] my-2" style={{ fontFamily: 'inherit' }}>{texto}</pre>
          {!ia && <p className="text-[11px] mb-2" style={{ color: MUDO }}>{fila ? 'Pedido na fila: a IA escreve quando o Agente do PC estiver ligado.' : 'A IA ainda não está ligada: este é o texto-modelo.'}</p>}
          <div className="flex gap-1.5 flex-wrap">
            <button type="button" onClick={() => setEdit({ assunto: modelo.assunto, corpo: texto })} className={`${btn} text-white`} style={{ background: NAVY }}>Usar e editar</button>
            <button type="button" disabled={ocupado || !!fila} onClick={() => void outra()} className={`${btn} border disabled:opacity-50`} style={{ borderColor: LINHA, color: NAVY }}>{fila ? 'Na fila…' : 'Outra versão'}</button>
            <button type="button" onClick={() => void dispensar()} className="text-[12px] underline px-2" style={{ color: MUDO }}>Dispensar</button>
          </div>
        </div>
      )}
      {edit && (
        <div className="rounded-[14px] border p-3 flex flex-col gap-2" style={{ borderColor: LINHA }}>
          <input value={edit.assunto} onChange={(e) => setEdit({ ...edit, assunto: e.target.value })} aria-label="Assunto" className={`${campo} w-full`} style={{ borderColor: LINHA }} />
          <textarea value={edit.corpo} onChange={(e) => setEdit({ ...edit, corpo: e.target.value })} rows={7} aria-label="Texto" className={`${campo} w-full`} style={{ borderColor: LINHA }} />
          <div className="flex gap-1.5 flex-wrap">
            {mail ? <a href={mail} className={`${btn} text-white`} style={{ background: NAVY }}>Abrir no e-mail</a> : <span className={`${btn} text-white opacity-50`} style={{ background: NAVY }}>Sem e-mail</span>}
            {zap ? <a href={zap} target="_blank" rel="noopener noreferrer" className={`${btn} text-white`} style={{ background: OURO }}>Abrir no WhatsApp</a> : <span className={`${btn} text-white opacity-50`} style={{ background: OURO }}>Sem WhatsApp</span>}
            <button type="button" onClick={() => void navigator.clipboard?.writeText(edit.corpo).then(() => aviso('Texto copiado.'), () => aviso('Não consegui copiar.'))} className={`${btn} border`} style={{ borderColor: LINHA, color: NAVY }}>Copiar</button>
          </div>
          <div className="flex gap-1.5 flex-wrap items-center text-[12px]" style={{ color: MUDO }}>
            Depois de mandar:
            <button type="button" disabled={ocupado} onClick={() => void registrarEnvio('email')} className="underline font-semibold" style={{ color: NAVY }}>registrar e-mail</button>
            <button type="button" disabled={ocupado} onClick={() => void registrarEnvio('whatsapp')} className="underline font-semibold" style={{ color: NAVY }}>registrar WhatsApp</button>
            <button type="button" onClick={() => setEdit(null)} className="underline ml-auto">Voltar</button>
          </div>
        </div>
      )}
    </div>
  )
}

function Controle() {
  const [dias, setDias] = useState(7)
  const [r, setR] = useState<Resumo | null>(null)
  const [erro, setErro] = useState('')
  useEffect(() => { let vivo = true; lerResumo(dias).then((x) => vivo && (setR(x), setErro('')), (e) => vivo && setErro(e instanceof Error ? e.message : 'Falha ao ler.')); return () => { vivo = false } }, [dias])
  const funil = r?.funil ?? {}
  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-2 flex-wrap text-sm">
        <Link to="/radar" className="px-3 py-1.5 rounded-[10px] font-semibold" style={{ background: '#eef0fa', color: '#1c2559' }}>Radar (robôs, e-mail, respostas, saúde do envio)</Link>
        <Link to="/central" className="px-3 py-1.5 rounded-[10px] font-semibold" style={{ background: '#eef0fa', color: '#1c2559' }}>Robôs</Link>
        <Link to="/fila-sdr" className="px-3 py-1.5 rounded-[10px] font-semibold" style={{ background: '#eef0fa', color: '#1c2559' }}>Para ligar (respostas quentes)</Link>
      </div>
      {erro && <div role="alert" className="rounded-[10px] px-4 py-3 text-sm" style={{ background: '#fdecec', color: '#8a1c1c' }}>{erro}</div>}
      {r && (<>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          {([['Livres agora', r.base.livres_agora], ['Na base', r.base.total], ['Não contatar', r.base.nao_contatar], ['Viraram lead', funil.virou_lead ?? 0]] as const).map(([t, v]) => (
            <div key={t} className="rounded-[12px] border bg-white px-4 py-3" style={{ borderColor: '#e1e5f2' }}><div className="text-xs text-[color:var(--rbr-muted)]">{t}</div><div className="text-xl font-bold text-[color:var(--rbr-navy)]">{Number(v).toLocaleString('pt-BR')}</div></div>
          ))}
        </div>
        <div className="flex items-center gap-2 text-sm">Últimos <select value={dias} onChange={(e) => setDias(Number(e.target.value))} className="border rounded-[8px] px-2 py-1"><option value={1}>1 dia</option><option value={7}>7 dias</option><option value={30}>30 dias</option></select></div>
        <div className="overflow-x-auto rounded-[12px] border bg-white" style={{ borderColor: '#e1e5f2' }}>
          <table className="w-full text-sm"><thead><tr className="text-left text-xs text-[color:var(--rbr-muted)]"><th className="p-3">Quem</th><th>Ligações</th><th>WhatsApp</th><th>E-mails</th><th>Conversas</th><th>Sem interesse</th><th>Reservadas</th><th>Leads</th></tr></thead>
            <tbody>{r.por_pessoa.length === 0 && <tr><td className="p-3 text-[color:var(--rbr-muted)]" colSpan={8}>Ninguém registrou contato nesse período.</td></tr>}
              {r.por_pessoa.map((p) => <tr key={p.pessoa_id} className="border-t" style={{ borderColor: '#eef0fa' }}><td className="p-3 font-semibold">{p.nome}</td><td>{p.ligacoes}</td><td>{p.whatsapp}</td><td>{p.emails}</td><td>{p.atendeu}</td><td>{p.sem_interesse}</td><td>{p.reservas_abertas}</td><td>{p.leads}</td></tr>)}</tbody></table>
        </div>
      </>)}
    </div>
  )
}
