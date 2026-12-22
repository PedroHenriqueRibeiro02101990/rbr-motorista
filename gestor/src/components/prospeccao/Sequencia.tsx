import { useRef, useState } from 'react'
import { atalhosRetorno, canalSugerido, formatarTelefone, linkLigar, linkWhatsapp, type Conversa, type ItemTrab, type PassoDia } from '../../lib/prospeccaoTrab'
import { registrar } from '../../lib/prospeccaoTrabDb'
import { AC, AC_TEXTO, LINHA, MSG_WA, MUDO, TINTA, campo, notaTxt } from './estilo'
import { CartaoContato, ConversaSugestao, ResultadoLigacao, useContato } from './pecas'

// Prospecção em sequência (pedido do Pedro, 22/12): a pessoa clica em Começar e o sistema entrega um lead por vez, já na melhor ordem.
// A ordem é a de ordemDoDia (lib/prospeccaoTrab.ts); reservar e registrar continuam sendo decisão do banco.

const TITULO = { fontFamily: 'Archivo, sans-serif' }
const local = (i: ItemTrab) => [i.municipio && `${i.municipio} ${i.uf ?? ''}`.trim(), i.segmento].filter(Boolean).join(' · ')

function Nota({ n, tamanho = 64 }: { n: number | null; tamanho?: number }) {
  return (
    <span className="rounded-full grid place-items-center flex-shrink-0" style={{ width: tamanho, height: tamanho, background: `conic-gradient(var(--ac) ${(n ?? 0) * 3.6}deg, #eceef2 0)` }} aria-label={`Nota ${notaTxt(n)} de 10`}>
      <span className="rounded-full bg-white grid place-items-center font-bold" style={{ width: tamanho - 8, height: tamanho - 8, fontSize: tamanho * 0.29, color: TINTA, ...TITULO }}>{notaTxt(n)}</span>
    </span>
  )
}
function Motivo({ p }: { p: PassoDia }) {
  const retorno = p.tipo === 'retorno' || p.tipo === 'pendente'
  return <span className="inline-block text-[12px] font-semibold rounded-full px-2.5 py-1" style={retorno ? { background: '#fbe9e9', color: '#9a2a2a' } : { background: 'var(--ac-suave)', color: AC_TEXTO }}>{p.motivo}</span>
}

/** Antes de começar: o próximo lead, o botão grande e quem vem depois. */
export function ProximoLead({ ordem, feitos, buscando, onComecar, onAbrir }: { ordem: PassoDia[]; feitos: number; buscando: boolean; onComecar: () => void; onAbrir: (cnpj: string) => void }) {
  const [p, ...resto] = ordem
  if (!p) return (
    <section className="bg-white rounded-[18px] border p-6 text-center" style={{ borderColor: LINHA }}>
      <h2 className="text-[20px] font-bold" style={TITULO}>Nenhum lead para agora</h2>
      <p className="text-[14px] mt-1" style={{ color: MUDO }}>Mude o estado, a cidade ou o segmento para o sistema buscar outros.</p>
    </section>
  )
  return (
    <section className="bg-white rounded-[18px] border overflow-hidden lg:grid lg:grid-cols-[minmax(0,1fr)_340px]" style={{ borderColor: LINHA, boxShadow: '0 6px 20px rgba(31,36,48,.06)' }} aria-label="Próximo lead">
      <div className="p-5 md:p-7 flex flex-col items-start gap-5">
        <div className="flex items-center gap-4 min-w-0 w-full">
          <Nota n={p.item.nota} tamanho={76} />
          <div className="min-w-0">
            <div className="text-[13px] mb-0.5" style={{ color: MUDO }}>{feitos ? 'Seu próximo lead' : 'Seu primeiro lead'}</div>
            <h2 className="text-[24px] md:text-[28px] font-bold leading-tight" style={TITULO}>{p.item.empresa}</h2>
            <div className="text-[14px] mt-0.5" style={{ color: MUDO }}>{local(p.item)}</div>
          </div>
        </div>
        <Motivo p={p} />
        <div className="flex items-center gap-4 flex-wrap">
          <button type="button" disabled={buscando} onClick={onComecar} className="rounded-[14px] px-9 py-4 text-[18px] font-bold text-white disabled:opacity-60" style={{ background: AC, ...TITULO }}>{buscando ? 'Buscando…' : feitos ? 'Continuar' : 'Começar'}</button>
          <span className="text-[13px] max-w-[260px]" style={{ color: MUDO }}>{feitos ? `${feitos} ${feitos === 1 ? 'lead feito' : 'leads feitos'} nesta rodada.` : 'Você fala, marca como foi e o próximo lead abre sozinho.'}</span>
        </div>
      </div>
      {resto.length > 0 && (
        <div className="p-5 border-t lg:border-t-0 lg:border-l" style={{ borderColor: LINHA, background: '#fafbfc' }}>
          <b className="text-[13px]">Depois vêm</b>
          <ol className="mt-2 relative">
            <span aria-hidden className="absolute left-[15px] top-4 bottom-4 w-px" style={{ background: LINHA }} />
            {resto.slice(0, 4).map((x) => (
              <li key={x.item.cnpj}>
                <button type="button" onClick={() => onAbrir(x.item.cnpj)} className="relative w-full text-left flex items-center gap-3 py-2">
                  <span className="w-[31px] h-[31px] rounded-full border bg-white grid place-items-center text-[11px] font-bold flex-shrink-0" style={{ borderColor: x.tipo === 'retorno' ? '#e3b1b1' : LINHA }}>{notaTxt(x.item.nota)}</span>
                  <span className="min-w-0"><b className="block text-[13px] font-semibold truncate">{x.item.empresa}</b>
                    <small className="block text-[12px] truncate" style={{ color: x.tipo === 'retorno' ? '#9a2a2a' : MUDO }}>{x.tipo === 'retorno' ? x.motivo : local(x.item)}</small></span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  )
}

type Canal = 'ligacao' | 'whatsapp' | 'email'
const CANAIS: { v: Canal; t: string }[] = [{ v: 'ligacao', t: 'Ligar' }, { v: 'whatsapp', t: 'WhatsApp' }, { v: 'email', t: 'E-mail' }]

function Passo({ n, t, lado, alvo, children }: { n: number; t: string; lado?: React.ReactNode; alvo?: React.Ref<HTMLElement>; children: React.ReactNode }) {
  return (
    <section ref={alvo} className="bg-white rounded-[16px] border p-4 md:p-5 scroll-mb-16" style={{ borderColor: LINHA }}>
      <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
      <h3 className="flex items-center gap-2.5 text-[16px] font-bold" style={TITULO}>
        <span className="w-6 h-6 rounded-full grid place-items-center text-[12px]" style={{ background: 'var(--ac-suave)', color: AC_TEXTO }}>{n}</span>{t}
      </h3>{lado}
      </div>
      {children}
    </section>
  )
}

/** Trabalhando: um lead na tela inteira. 1) fale, 2) diga como foi; o próximo abre sozinho. Use `key` com o CNPJ para zerar a cada lead. */
export function LeadDaVez({ p, feitos, buscando, horarioOk, aviso, onFalou, onFeito, onPular, onParar }: { p: PassoDia; feitos: number; buscando: boolean; horarioOk: boolean; aviso: (m: string) => void; onFalou: (falou: boolean) => void; onFeito: () => void; onPular: () => void; onParar: () => void }) {
  const { item: i, contato, setContato } = useContato(p.item)
  // clicou em Ligar ou abriu o WhatsApp: sem o resultado não segue para o próximo
  const [falou, setFalou] = useState(p.tipo === 'pendente')
  const [soEmail, setSoEmail] = useState(false) // já anotou "não atendeu" e escolheu mandar o e-mail
  const passo2 = useRef<HTMLElement>(null)
  const marcar = (v: boolean) => { setFalou(v); onFalou(v); if (v) setTimeout(() => passo2.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }), 60) }
  const melhor = canalSugerido(i, horarioOk)
  const [canal, setCanal] = useState<Canal>(melhor)
  const [conversa, setConversa] = useState<Conversa>({ mensagens: [], sugestao: null })
  const [mandou, setMandou] = useState<'whatsapp' | 'email' | null>(null)
  const [abriuZap, setAbriuZap] = useState(false)
  const [textoZap, setTextoZap] = useState(MSG_WA)
  const [ocupado, setOcupado] = useState(false)
  const tel = i.telefone ?? i.whatsapp
  const ligar = linkLigar(tel), zap = linkWhatsapp(i.whatsapp ?? i.telefone, textoZap)
  const btn = 'rounded-[12px] px-5 py-3 text-[15px] font-semibold text-center disabled:opacity-50'
  const travado = ocupado || buscando

  async function gravar(fn: () => Promise<void>, ok: string, depois: () => void) {
    setOcupado(true)
    try { await fn(); aviso(ok); depois() } catch (e) { aviso(e instanceof Error ? e.message : 'Não deu certo.') } finally { setOcupado(false) }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-[14px] font-semibold" role="status">Lead {feitos + 1} <span className="font-normal" style={{ color: MUDO }}>· {feitos} {feitos === 1 ? 'feito' : 'feitos'} nesta rodada</span></span>
        <span className="ml-auto flex gap-2">
          {soEmail && !mandou ? <button type="button" disabled={travado} onClick={onFeito} className="rounded-[10px] px-3.5 py-2 text-[13px] font-semibold border bg-white disabled:opacity-50" style={{ borderColor: LINHA }}>Abrir o próximo sem e-mail</button>
            : !mandou && !falou && <button type="button" disabled={travado} onClick={onPular} className="rounded-[10px] px-3.5 py-2 text-[13px] font-semibold border bg-white disabled:opacity-50" style={{ borderColor: LINHA }}>Pular este</button>}
          <button type="button" onClick={onParar} className="rounded-[10px] px-3.5 py-2 text-[13px] font-semibold border bg-white" style={{ borderColor: LINHA }}>Parar</button>
        </span>
      </div>

      <header className="bg-white rounded-[16px] border px-4 py-3 md:px-5 flex items-center gap-x-4 gap-y-2 flex-wrap" style={{ borderColor: LINHA }}>
        <Nota n={i.nota} />
        <div className="min-w-0 flex-1 basis-[200px]">
          <h2 className="text-[22px] md:text-[26px] font-bold leading-tight" style={TITULO}>{i.empresa}</h2>
          <div className="text-[14px]" style={{ color: MUDO }}>{[local(i), i.porte && `porte ${i.porte.toLowerCase()}`, i.veiculo].filter(Boolean).join(' · ')}</div>
        </div>
        <Motivo p={p} />
      </header>

      <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="flex flex-col gap-3 min-w-0">
          {mandou ? (
            <Passo n={2} t={mandou === 'email' ? 'E-mail enviado. Quando voltar nesta empresa?' : 'WhatsApp anotado. Quando voltar nesta empresa?'}>
              <div className="flex gap-2 flex-wrap">
                {atalhosRetorno(new Date()).slice(2).map((a) => <button key={a.rotulo} type="button" disabled={travado} className={`${btn} text-white`} style={{ background: AC }}
                  onClick={() => void gravar(() => registrar(i.cnpj, 'nota', 'ligar_depois', mandou === 'email' ? 'Cobrar resposta do e-mail' : 'Cobrar resposta do WhatsApp', a.quando), 'Retorno marcado.', onFeito)}>{a.rotulo}</button>)}
                <button type="button" disabled={travado} onClick={onFeito} className={`${btn} border bg-white`} style={{ borderColor: LINHA }}>Não marcar</button>
              </div>
              <p className="text-[13px] mt-2.5" style={{ color: MUDO }}>No dia, ela volta sozinha para o começo da sua fila. Ao escolher, o próximo lead abre.</p>
            </Passo>
          ) : (<>
            <Passo n={1} t={soEmail ? 'Mande o e-mail' : 'Fale com a empresa'} lado={soEmail ? undefined :
              <div className="inline-flex rounded-[12px] p-1 max-w-full" style={{ background: '#f0f2f5' }} role="group" aria-label="Como falar">
                {CANAIS.map(({ v, t }) => <button key={v} type="button" aria-pressed={canal === v} onClick={() => setCanal(v)} className="rounded-[9px] px-4 md:px-5 py-2 text-[14px] font-semibold" style={canal === v ? { background: '#fff', color: AC_TEXTO, boxShadow: '0 1px 3px rgba(31,36,48,.14)' } : { color: MUDO }}>{t}</button>)}
              </div>
            }>
              {canal === 'ligacao' && (<>
                {!horarioOk && <p className="text-[13px] mb-2 font-semibold" style={{ color: '#8a5f14' }}>Fora do horário de ligar. Prefira WhatsApp ou e-mail.</p>}
                <div className="flex items-center gap-4 flex-wrap">
                  <span className="text-[26px] md:text-[32px] font-bold tabular-nums" style={TITULO}>{formatarTelefone(tel) || 'Sem telefone'}</span>
                  {ligar && <a href={ligar} onClick={() => marcar(true)} className={`${btn} text-white`} style={{ background: AC }}>Ligar</a>}
                </div>
                <div className="rounded-[12px] p-3.5 mt-4 text-[14px]" style={{ background: '#f7f8fa' }}>
                  <b className="block mb-1">O que dizer</b>
                  {p.tipo === 'retorno'
                    ? <p>"Oi, aqui é da RBR Cargo. Ficamos de falar de novo."{i.ultima_anotacao ? <> Da última vez: <b>{i.ultima_anotacao}</b></> : null}</p>
                    : <p>"Oi, aqui é da RBR Cargo, transportadora de carga fechada. Quem cuida do transporte de cargas aí?"</p>}
                  <p className="mt-1.5" style={{ color: MUDO }}>Pergunte: o que transportam e para onde, quantas cargas por mês e se podemos cotar a próxima.</p>
                </div>
              </>)}
              {canal === 'whatsapp' && (<>
                <textarea value={textoZap} onChange={(e) => setTextoZap(e.target.value)} rows={4} aria-label="Mensagem do WhatsApp" className={`${campo} w-full`} style={{ borderColor: LINHA }} />
                <div className="flex gap-2 flex-wrap items-center mt-2.5">
                  {zap ? <a href={zap} target="_blank" rel="noopener noreferrer" onClick={() => { setAbriuZap(true); marcar(true) }} className={abriuZap ? `${btn} border bg-white` : `${btn} text-white`} style={abriuZap ? { borderColor: LINHA } : { background: AC }}>{abriuZap ? 'Abrir de novo' : 'Abrir no WhatsApp'}</a> : <span className="text-[14px]" style={{ color: MUDO }}>Sem número de WhatsApp.</span>}
                  {abriuZap && <button type="button" disabled={travado} onClick={() => void gravar(() => registrar(i.cnpj, 'whatsapp', 'enviado', textoZap.slice(0, 1000)), 'WhatsApp anotado no histórico.', () => { marcar(false); setMandou('whatsapp') })} className={`${btn} text-white`} style={{ background: AC }}>Já mandei</button>}
                </div>
              </>)}
              {/* fica montado para não perder o texto ao trocar de canal */}
              <div hidden={canal !== 'email'}><ConversaSugestao i={i} podeEditar parte="email" aviso={aviso} onEnviado={(c) => { marcar(false); setMandou(c) }} /></div>
            </Passo>
            {!soEmail && (canal === 'ligacao' || falou) && <Passo n={2} t="Como foi?" alvo={passo2}>
            {falou && <p role="status" className="rounded-[10px] px-3 py-2 mb-3 text-[13px]" style={{ background: '#fbefd6', color: '#6b480d' }}><b>Diga como foi este contato para seguir.</b> <button type="button" onClick={() => { marcar(false); setAbriuZap(false) }} className="underline">Não cheguei a falar</button></p>}
              <ResultadoLigacao i={i} contato={contato} mensagens={conversa.mensagens} aviso={aviso} onFeito={onFeito} onContato={(c) => { setContato(c); marcar(false); if (!c.telefone) setCanal('email') }} onEmail={() => { marcar(false); setSoEmail(true); setCanal('email') }} canal={canal === 'whatsapp' ? 'whatsapp' : 'ligacao'} titulo="" rotulo="Salvar e abrir o próximo" />
            </Passo>}
          </>)}
        </div>
        <aside className="bg-white rounded-[16px] border p-4 flex flex-col gap-3 min-w-0" style={{ borderColor: LINHA }}>
          <CartaoContato i={i} contato={contato} podeEditar onSalvo={setContato} aviso={aviso} />
          {i.ultima_anotacao && <div className="text-[14px]"><b className="block text-[13px]">Última anotação</b>{i.ultima_anotacao}</div>}
          <div><b className="block text-[13px] mb-1.5">Histórico</b>
            <ConversaSugestao key={mandou ?? 'antes'} i={i} podeEditar={false} parte="conversa" aviso={aviso} onConversa={setConversa} /></div>
        </aside>
      </div>
    </div>
  )
}

/** A rodada parou sozinha: acabou a fila ou a pessoa chegou no limite de empresas abertas. */
export function FimDaRodada({ motivo, feitos, max, onVoltar }: { motivo: 'vazio' | 'limite'; feitos: number; max: number; onVoltar: () => void }) {
  return (
    <section className="bg-white rounded-[18px] border p-7 text-center" style={{ borderColor: LINHA }}>
      <h2 className="text-[22px] font-bold" style={TITULO}>{motivo === 'limite' ? `Você chegou a ${max} empresas abertas` : 'Você terminou a fila'}</h2>
      <p className="text-[14px] mt-1.5 mx-auto max-w-[460px]" style={{ color: MUDO }}>{motivo === 'limite' ? 'Para receber leads novos, conclua ou devolva alguma empresa da sua lista.' : 'Para receber mais leads, mude o estado, a cidade ou o segmento.'}{feitos ? ` Nesta rodada você fez ${feitos}.` : ''}</p>
      <button type="button" onClick={onVoltar} className="rounded-[12px] px-6 py-3 mt-4 text-[15px] font-semibold text-white" style={{ background: AC }}>{motivo === 'limite' ? 'Ver minha lista' : 'Voltar ao Meu dia'}</button>
    </section>
  )
}
