import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { SEGMENTOS_RADAR } from '../lib/radar'
import {
  RESULTADOS_LIGACAO, amanhaNove, formatarTelefone, linkEmail, linkLigar, linkWhatsapp, retornoVencido, rotuloStatus,
  type Acesso, type FilaTrab, type ItemTrab, type Resultado,
} from '../lib/prospeccaoTrab'
import { lerFila, lerResumo, liberar, pegar, registrar, virarLead, type Resumo } from '../lib/prospeccaoTrabDb'

// Prospecção (trabalho do comercial): fila do dia pela nota, ligar / WhatsApp / e-mail, resultado e anotação, reserva por pessoa.
// O banco decide tudo (papel, reserva, não contatar, horário); a tela só mostra. Controle (só gestor) fica na outra aba.
const MSG_WA = 'Olá, tudo bem? Aqui é da RBR Cargo, transportadora de carga fechada (truck e carreta). Posso falar com quem cuida do transporte de cargas da empresa?'

export default function ProspeccaoTrabalho({ acesso }: { acesso: Acesso }) {
  const gestor = acesso.papel === 'gestor'
  const [aba, setAba] = useState<'trabalho' | 'controle'>('trabalho')
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2 flex-wrap">
        <h1 className="text-xl font-bold text-[color:var(--rbr-navy)] mr-2">Prospecção</h1>
        {acesso.em_teste && <span className="text-xs font-bold px-2 py-1 rounded-full" style={{ background: '#fff4d6', color: '#7a5a00' }}>Em teste: só o Pedro vê</span>}
        {gestor && (
          <span className="ml-auto flex gap-1.5">
            {(['trabalho', 'controle'] as const).map((a) => (
              <button key={a} type="button" onClick={() => setAba(a)} className="px-3 py-1.5 rounded-[10px] text-sm font-semibold"
                style={{ background: aba === a ? '#1c2559' : '#eef0fa', color: aba === a ? '#fff' : '#1c2559' }}>{a === 'trabalho' ? 'Trabalho' : 'Controle'}</button>
            ))}
          </span>
        )}
      </div>
      {aba === 'trabalho' ? <Trabalho gestor={gestor} /> : <Controle />}
    </div>
  )
}

function Trabalho({ gestor }: { gestor: boolean }) {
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
      else { setMsg('Empresa reservada para você.'); setAberta(i.cnpj) }
    } catch (e) { setMsg(e instanceof Error ? e.message : 'Não deu certo.') }
    void ler()
  }

  const agora = new Date()
  if (!fila && !erro) return <div className="text-sm text-[color:var(--rbr-muted)]">Carregando…</div>
  return (
    <div className="flex flex-col gap-4">
      {erro && <div role="alert" className="rounded-[10px] px-4 py-3 text-sm" style={{ background: '#fdecec', color: '#8a1c1c' }}>{erro}</div>}
      {fila && !fila.horario_ok && <div role="status" className="rounded-[10px] px-4 py-2 text-[13px] font-semibold" style={{ background: '#fff4d6', color: '#7a5a00' }}>Fora do horário de ligar (segunda a sexta, 9h às 18h). Dá para preparar a lista e mandar WhatsApp ou e-mail no horário comercial.</div>}
      <div className="flex gap-2 flex-wrap items-end">
        <label className="text-xs font-semibold flex flex-col gap-1">Estado
          <input value={uf} maxLength={2} onChange={(e) => setUf(e.target.value.toUpperCase())} className="border rounded-[8px] px-2 py-1.5 w-16 text-sm" placeholder="SP" /></label>
        <label className="text-xs font-semibold flex flex-col gap-1">Cidade
          <input value={cidade} onChange={(e) => setCidade(e.target.value)} className="border rounded-[8px] px-2 py-1.5 w-40 text-sm" placeholder="Campinas" /></label>
        <label className="text-xs font-semibold flex flex-col gap-1">Segmento
          <select value={segmento} onChange={(e) => setSegmento(e.target.value)} className="border rounded-[8px] px-2 py-1.5 text-sm">
            <option value="">Todos</option>
            {SEGMENTOS_RADAR.map((s) => <option key={s.slug} value={s.base}>{s.label}</option>)}
          </select></label>
        {gestor && <label className="text-sm flex items-center gap-1.5 pb-1.5"><input type="checkbox" checked={todos} onChange={(e) => setTodos(e.target.checked)} />Ver a fila de todos</label>}
        {fila && <span className="ml-auto text-xs text-[color:var(--rbr-muted)] pb-2">Reservadas por você: {fila.reservas_abertas} de {fila.reservas_max}</span>}
      </div>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-bold text-[color:var(--rbr-navy)]">{todos ? 'Reservadas (todos)' : 'Minha fila'} ({fila?.minhas.length ?? 0})</h2>
        {fila?.minhas.length === 0 && <div className="text-sm text-[color:var(--rbr-muted)]">Nada reservado. Pegue empresas na lista abaixo.</div>}
        {fila?.minhas.map((i) => (
          <Cartao key={i.cnpj} i={i} agora={agora} aberto={aberta === i.cnpj} onAbrir={() => setAberta(aberta === i.cnpj ? null : i.cnpj)} onFeito={() => { setAberta(null); void ler() }} aviso={setMsg} podeEditar={!todos || !i.responsavel_nome} />
        ))}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-bold text-[color:var(--rbr-navy)]">Sugeridas para hoje (maior nota primeiro)</h2>
        {fila?.livres.length === 0 && <div className="text-sm text-[color:var(--rbr-muted)]">Nenhuma empresa livre com esses filtros.</div>}
        {fila?.livres.map((i) => (
          <div key={i.cnpj} className="rounded-[12px] border bg-white px-4 py-3 flex items-center gap-3 flex-wrap" style={{ borderColor: '#e1e5f2' }}>
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-sm truncate">{i.empresa}</div>
              <div className="text-xs text-[color:var(--rbr-muted)]">{[i.municipio && `${i.municipio}/${i.uf ?? ''}`, i.segmento, i.porte].filter(Boolean).join(' · ')}</div>
            </div>
            <span className="text-xs font-bold px-2 py-1 rounded-full" style={{ background: '#eef0fa', color: '#1c2559' }}>Nota {i.nota ?? '—'}</span>
            <button type="button" onClick={() => void pegarEmpresa(i)} className="px-3 py-1.5 rounded-[10px] text-sm font-bold text-white" style={{ background: '#1c2559' }}>Pegar</button>
          </div>
        ))}
      </section>
      {msg && <div role="status" className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 px-4 py-2 rounded-[10px] text-sm font-semibold text-white" style={{ background: '#1c2559' }}>{msg}</div>}
    </div>
  )
}

function Cartao({ i, agora, aberto, onAbrir, onFeito, aviso, podeEditar }: { i: ItemTrab; agora: Date; aberto: boolean; onAbrir: () => void; onFeito: () => void; aviso: (m: string) => void; podeEditar: boolean }) {
  const nav = useNavigate()
  const [resultado, setResultado] = useState<Resultado>('atendeu')
  const [nota, setNota] = useState('')
  const [quando, setQuando] = useState('')
  const [contato, setContato] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const tel = i.telefone ?? i.whatsapp
  const venc = retornoVencido(i, agora)
  const ligar = linkLigar(tel), zap = linkWhatsapp(i.whatsapp ?? i.telefone, MSG_WA), mail = linkEmail(i.email, 'Transporte de cargas - RBR Cargo')

  async function rodar(fn: () => Promise<void>, ok: string) {
    setOcupado(true)
    try { await fn(); aviso(ok); onFeito() } catch (e) { aviso(e instanceof Error ? e.message : 'Não deu certo.') } finally { setOcupado(false) }
  }
  const salvar = () => rodar(() => registrar(i.cnpj, 'ligacao', resultado, nota, resultado === 'ligar_depois' ? (quando ? new Date(quando) : amanhaNove(new Date())) : undefined), 'Ligação registrada.')
  const toque = (canal: 'whatsapp' | 'email') => () => rodar(() => registrar(i.cnpj, canal, 'enviado', nota, undefined), canal === 'whatsapp' ? 'WhatsApp registrado.' : 'E-mail registrado.')
  async function lead() {
    setOcupado(true)
    try { await virarLead(i.cnpj, contato, nota); aviso('Virou lead. Agora é só fazer a cotação.'); nav('/cotacao?nova=1') } catch (e) { aviso(e instanceof Error ? e.message : 'Não deu certo.') } finally { setOcupado(false) }
  }

  return (
    <div className="rounded-[12px] border bg-white" style={{ borderColor: venc ? '#d9534f' : '#e1e5f2' }}>
      <button type="button" onClick={onAbrir} className="w-full text-left px-4 py-3 flex items-center gap-3 flex-wrap">
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-sm truncate">{i.empresa}</div>
          <div className="text-xs text-[color:var(--rbr-muted)]">{[i.municipio && `${i.municipio}/${i.uf ?? ''}`, i.segmento, tel && formatarTelefone(tel), i.responsavel_nome && `com ${i.responsavel_nome}`].filter(Boolean).join(' · ')}</div>
        </div>
        {venc && <span className="text-xs font-bold px-2 py-1 rounded-full" style={{ background: '#fdecec', color: '#8a1c1c' }}>Retorno vencido</span>}
        <span className="text-xs font-bold px-2 py-1 rounded-full" style={{ background: '#eef0fa', color: '#1c2559' }}>{rotuloStatus(i.status)} · Nota {i.nota ?? '—'}</span>
      </button>
      {aberto && (
        <div className="px-4 pb-4 flex flex-col gap-3 border-t" style={{ borderColor: '#eef0fa' }}>
          {i.ultima_anotacao && <p className="text-sm pt-3"><b>Última anotação:</b> {i.ultima_anotacao}</p>}
          <div className="flex gap-2 flex-wrap pt-2">
            {ligar ? <a href={ligar} className="px-3 py-2 rounded-[10px] text-sm font-bold text-white" style={{ background: '#1c2559' }}>Ligar</a> : <span className="text-xs text-[color:var(--rbr-muted)] self-center">Sem telefone válido</span>}
            {zap && <a href={zap} target="_blank" rel="noopener noreferrer" className="px-3 py-2 rounded-[10px] text-sm font-bold" style={{ background: '#e4f6e9', color: '#14532d' }}>WhatsApp</a>}
            {mail && <a href={mail} className="px-3 py-2 rounded-[10px] text-sm font-bold" style={{ background: '#eef0fa', color: '#1c2559' }}>E-mail</a>}
            <Link to="/cotacao?nova=1" className="px-3 py-2 rounded-[10px] text-sm font-bold" style={{ background: '#fff4d6', color: '#7a5a00' }}>+ Nova cotação</Link>
            {i.site && <a href={/^https?:\/\//.test(i.site) ? i.site : `https://${i.site}`} target="_blank" rel="noopener noreferrer" className="px-3 py-2 rounded-[10px] text-sm font-semibold underline text-[color:var(--rbr-navy)]">Site</a>}
          </div>
          {podeEditar ? (<>
            <textarea value={nota} onChange={(e) => setNota(e.target.value)} maxLength={1000} rows={2} placeholder="Anotação (o que foi falado, quem atende, melhor horário)" className="border rounded-[8px] px-3 py-2 text-sm w-full" />
            <div className="flex gap-2 flex-wrap items-end">
              <label className="text-xs font-semibold flex flex-col gap-1">Resultado da ligação
                <select value={resultado} onChange={(e) => setResultado(e.target.value as Resultado)} className="border rounded-[8px] px-2 py-1.5 text-sm">
                  {RESULTADOS_LIGACAO.map((r) => <option key={r.valor} value={r.valor}>{r.rotulo}</option>)}
                </select></label>
              {resultado === 'ligar_depois' && <label className="text-xs font-semibold flex flex-col gap-1">Quando
                <input type="datetime-local" value={quando} onChange={(e) => setQuando(e.target.value)} className="border rounded-[8px] px-2 py-1.5 text-sm" /></label>}
              <button type="button" disabled={ocupado} onClick={() => void salvar()} className="px-3 py-2 rounded-[10px] text-sm font-bold text-white disabled:opacity-50" style={{ background: '#1c2559' }}>Registrar ligação</button>
              <button type="button" disabled={ocupado} onClick={() => void toque('whatsapp')()} className="px-3 py-2 rounded-[10px] text-sm font-semibold" style={{ background: '#eef0fa', color: '#1c2559' }}>Mandei WhatsApp</button>
              <button type="button" disabled={ocupado} onClick={() => void toque('email')()} className="px-3 py-2 rounded-[10px] text-sm font-semibold" style={{ background: '#eef0fa', color: '#1c2559' }}>Mandei e-mail</button>
            </div>
            {resultado === 'nao_contatar' && <p className="text-xs text-[color:var(--rbr-muted)]">A empresa e os telefones dela saem da fila para sempre (LGPD).</p>}
            {i.status === 'atendeu' && (
              <div className="flex gap-2 flex-wrap items-end rounded-[10px] p-3" style={{ background: '#f4f9f4' }}>
                <label className="text-xs font-semibold flex flex-col gap-1">Nome de quem conversou
                  <input value={contato} onChange={(e) => setContato(e.target.value)} className="border rounded-[8px] px-2 py-1.5 text-sm" /></label>
                <button type="button" disabled={ocupado} onClick={() => void lead()} className="px-3 py-2 rounded-[10px] text-sm font-bold text-white disabled:opacity-50" style={{ background: '#14532d' }}>Virou lead → cotação</button>
              </div>
            )}
            <button type="button" disabled={ocupado} onClick={() => void rodar(() => liberar(i.cnpj), 'Devolvida para a fila.')} className="self-start text-xs underline text-[color:var(--rbr-muted)]">Devolver para a fila geral</button>
          </>) : <p className="text-xs text-[color:var(--rbr-muted)]">Reserva de outra pessoa: só leitura.</p>}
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
