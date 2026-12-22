import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { SEGMENTOS_RADAR } from '../lib/radar'
import { CIDADES_SP } from '../lib/cidadesSp'
import { formatarTelefone, ordemDoDia, textoRetorno, type Acesso, type FilaTrab, type ItemTrab, type PassoDia } from '../lib/prospeccaoTrab'
import { lerFila, liberar, pegar } from '../lib/prospeccaoTrabDb'
import { AC_TEXTO, LINHA, MUDO, TINTA, campo } from '../components/prospeccao/estilo'
import { SeloRetorno } from '../components/prospeccao/pecas'
import { FimDaRodada, LeadDaVez, ProximoLead } from '../components/prospeccao/Sequencia'
import { useAoVivo } from '../lib/aoVivo'
import Ficha from '../components/prospeccao/Ficha'
import Radar from '../components/prospeccao/Radar'
import Minhas from '../components/prospeccao/Minhas'

// Prospecção · Meu dia: a pessoa clica em Começar e o sistema entrega um lead por vez (components/prospeccao/Sequencia.tsx).
// Radar = escolher nas 66 mil quem trabalhar. Minhas empresas = em que pé está cada uma. O banco decide tudo (papel, reserva, não contatar, horário).
// O Controle (só gestor) fica na engrenagem de Configurações: tela única /controle (Prospecção · Controle).

const ABAS = [{ id: 'dia', nome: 'Meu dia' }, { id: 'radar', nome: 'Radar' }, { id: 'minhas', nome: 'Minhas empresas' }] as const
type AbaId = (typeof ABAS)[number]['id']

export default function ProspeccaoTrabalho({ acesso }: { acesso: Acesso }) {
  const gestor = acesso.papel === 'gestor'
  const [params, setParams] = useSearchParams()
  const [comecar, setComecar] = useState(false) // "Pegar e começar" no Radar: o Meu dia já abre trabalhando
  const pedida = params.get('aba')
  // o link de uma empresa (Quadro, Início, Conversas) abre a ficha em Minhas empresas
  const aba: AbaId = ABAS.find((a) => a.id === pedida)?.id ?? (params.get('empresa') ? 'minhas' : 'dia')
  const ir = (a: AbaId, jaComeca = false) => { setComecar(jaComeca); setParams(a === 'dia' ? {} : { aba: a }); window.scrollTo({ top: 0 }) }
  if (gestor && pedida === 'controle') return <Navigate to="/controle" replace />
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-x-5 gap-y-2 flex-wrap">
        <h1 className="text-[20px] font-bold" style={{ fontFamily: 'Archivo, sans-serif' }}>Prospecção{acesso.em_teste && <span className="text-[11px] font-semibold rounded-full px-2 py-0.5 ml-2 align-middle" style={{ background: '#fbefd6', color: '#8a5f14', fontFamily: 'IBM Plex Sans, sans-serif' }}>em teste: só o Pedro vê</span>}</h1>
        <nav className="inline-flex rounded-[12px] p-1 w-full sm:w-auto" style={{ background: '#eceef2' }} aria-label="Partes da Prospecção">
          {ABAS.map((a) => <button key={a.id} type="button" aria-current={aba === a.id ? 'page' : undefined} onClick={() => ir(a.id)} className="flex-1 sm:flex-none rounded-[9px] px-3 sm:px-5 py-2 text-[14px] font-semibold whitespace-nowrap"
            style={aba === a.id ? { background: '#fff', color: AC_TEXTO, boxShadow: '0 1px 3px rgba(31,36,48,.14)' } : { color: MUDO }}>{a.nome}</button>)}
        </nav>
      </div>
      {aba === 'radar' ? <Radar onPegou={(jaComeca) => ir(jaComeca ? 'dia' : 'minhas', jaComeca)} />
        : aba === 'minhas' ? <Minhas gestor={gestor} empresa={params.get('empresa')} onRadar={() => ir('radar')} />
        : <Trabalho comecar={comecar} onRadar={() => ir('radar')} onMinhas={() => ir('minhas')} />}
    </div>
  )
}

// A rodada (quantos feitos, quais pulados) vale para esta aba do navegador: recarregar não perde, fechar a aba zera.
type Rodada = { feitos: number; pulados: string[] }
const CHAVE_RODADA = 'rbr-prospeccao-rodada'
function lerRodada(): Rodada { try { const r = JSON.parse(sessionStorage.getItem(CHAVE_RODADA) ?? ''); return { feitos: Number(r.feitos) || 0, pulados: Array.isArray(r.pulados) ? r.pulados : [] } } catch { return { feitos: 0, pulados: [] } } }
function gravarRodada(r: Rodada) { try { sessionStorage.setItem(CHAVE_RODADA, JSON.stringify(r)) } catch { /* sem armazenamento: só não lembra */ } }

// Falou e não disse como foi: esta empresa volta primeiro, mesmo depois de parar ou recarregar.
const CHAVE_PENDENTE = 'rbr-prospeccao-pendente'
const lerPendente = () => { try { return sessionStorage.getItem(CHAVE_PENDENTE) } catch { return null } }
const gravarPendente = (cnpj: string | null) => { try { if (cnpj) sessionStorage.setItem(CHAVE_PENDENTE, cnpj); else sessionStorage.removeItem(CHAVE_PENDENTE) } catch { /* sem armazenamento: só não lembra */ } }

function Trabalho({ comecar, onRadar, onMinhas }: { comecar: boolean; onRadar: () => void; onMinhas: () => void }) {
  const [fila, setFila] = useState<FilaTrab | null>(null)
  const [erro, setErro] = useState('')
  const [msg, setMsg] = useState('')
  const [cidade, setCidade] = useState('')
  const [segmento, setSegmento] = useState('')
  const [aberta, setAberta] = useState<string | null>(null)

  const [rodada, setRodada] = useState(lerRodada)
  const [daVez, setDaVez] = useState<{ p: PassoDia; pegouAgora: boolean } | null>(null)
  const [fim, setFim] = useState<'vazio' | 'limite' | null>(null)
  const [buscando, setBuscando] = useState(false)

  const ler = useCallback(async () => {
    try { setFila(await lerFila({ cidade, segmento })); setErro('') }
    catch (e) { setErro(e instanceof Error ? e.message : 'Não consegui ler a fila.') }
  }, [cidade, segmento])
  useEffect(() => { void ler() }, [ler])
  useAoVivo(() => { if (!buscando) void ler() })
  // vindo do Radar com "Pegar e começar"
  const comecou = useRef(false)
  useEffect(() => { if (comecar && !comecou.current) { comecou.current = true; void proximo(lerRodada()) } }) // eslint-disable-line react-hooks/exhaustive-deps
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
      let f = await lerFila({ cidade, segmento, limite })
      const fora = new Set(r.pulados)
      let achou: { p: PassoDia; pegouAgora: boolean } | null = null
      let parou: 'vazio' | 'limite' = 'vazio'
      for (let k = 0; k < 10 && !achou; k++) {
        const p = ordemDoDia(f, fora, new Date(), lerPendente())[0]
        if (!p) break
        if (p.minha) { achou = { p, pegouAgora: false }; break }
        const g = await pegar(p.item.cnpj)
        if (g.ok) {
          f = await lerFila({ cidade, segmento, limite })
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
  if ((!fila && !erro) || (comecar && !comecou.current)) return <div className="text-sm" style={{ color: MUDO }}>Carregando…</div>
  const minhas = fila?.minhas ?? []
  const livres = fila?.livres ?? []
  const linhas = [...minhas.map((i) => ({ i, minha: true })), ...livres.map((i) => ({ i, minha: false }))].sort((a, b) => (b.i.nota ?? -1) - (a.i.nota ?? -1))
  const retornos = minhas.flatMap((i) => { const r = textoRetorno(i, agora); return r ? [{ i, r }] : [] }).sort((a, b) => Date.parse(a.i.retornar_em!) - Date.parse(b.i.retornar_em!))
  const sel = linhas.find((l) => l.i.cnpj === aberta)
  const torrada = msg && <div role="status" className="fixed bottom-14 left-1/2 -translate-x-1/2 px-4 py-2 rounded-[10px] text-sm font-semibold text-white z-[60]" style={{ background: TINTA }}>{msg}</div>
  if (daVez) return <>
    <LeadDaVez key={daVez.p.item.cnpj} p={daVez.p} feitos={rodada.feitos} buscando={buscando} horarioOk={fila?.horario_ok ?? true} aviso={setMsg}
      onFalou={(v) => gravarPendente(v ? daVez.p.item.cnpj : null)}
      onFeito={() => { gravarPendente(null); void proximo({ ...rodada, feitos: rodada.feitos + 1 }) }} onPular={() => void pular()} onParar={() => { setDaVez(null); void ler() }} />
    {torrada}
  </>
  if (fim) return <><FimDaRodada motivo={fim} feitos={rodada.feitos} max={fila?.reservas_max ?? 30} onVoltar={() => { setFim(null); if (fim === 'limite') onMinhas() }} />{torrada}</>
  const ordem = ordemDoDia({ minhas, livres }, new Set(rodada.pulados), agora, lerPendente())
  // o que já está no cartão grande não se repete embaixo
  const outrosRetornos = retornos.filter((x) => x.i.cnpj !== ordem[0]?.item.cnpj)
  return (
    <div className="flex flex-col gap-2.5">
      {erro && <div role="alert" className="rounded-[10px] px-4 py-3 text-sm" style={{ background: '#fdecec', color: '#8a1c1c' }}>{erro}</div>}
      {fila && !fila.horario_ok && <div role="status" className="rounded-[10px] px-4 py-2 text-[13px] font-semibold" style={{ background: '#fbefd6', color: '#8a5f14' }}>Fora do horário de ligar (segunda a sexta, 7h às 21h). Dá para preparar a lista e mandar WhatsApp ou e-mail.</div>}
      {fila && <ProximoLead ordem={ordem} feitos={rodada.feitos} buscando={buscando} onComecar={() => void proximo(rodada)} onAbrir={setAberta} />}
      <div className="flex gap-2 flex-wrap items-center text-[13px]">
        <span className="font-semibold">Quando a sua lista acabar, trazer empresas de</span>
        <input value={cidade} onChange={(e) => setCidade(e.target.value)} list="cidades-prospeccao" className={`${campo} w-0 flex-1 sm:flex-none sm:w-[170px]`} style={{ borderColor: LINHA }} placeholder="Qualquer cidade" aria-label="Cidade" />
        <datalist id="cidades-prospeccao">{Object.values(CIDADES_SP).map(([nome]) => <option key={nome} value={nome} />)}</datalist>
        <select value={segmento} onChange={(e) => setSegmento(e.target.value)} className={`${campo} w-0 flex-1 sm:flex-none sm:w-auto`} style={{ borderColor: LINHA }} aria-label="Segmento">
          <option value="">Qualquer segmento</option>
          {SEGMENTOS_RADAR.map((x) => <option key={x.slug} value={x.slug}>{x.label}</option>)}
        </select>
        <button type="button" onClick={onRadar} className="rounded-[10px] px-3.5 py-2 font-semibold border bg-white w-full sm:w-auto sm:ml-auto" style={{ borderColor: LINHA, color: AC_TEXTO }}>Escolher no Radar</button>
        {fila && <button type="button" onClick={onMinhas} className="underline" style={{ color: MUDO }}>{fila.reservas_abertas} de {fila.reservas_max} empresas abertas com você</button>}
      </div>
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
      {sel && <Ficha i={sel.i} minha={sel.minha} onFechar={() => setAberta(null)} onPegar={() => void pegarEmpresa(sel.i)} onFeito={() => { setAberta(null); void ler() }} aviso={setMsg} podeEditar />}
      {torrada}
    </div>
  )
}
