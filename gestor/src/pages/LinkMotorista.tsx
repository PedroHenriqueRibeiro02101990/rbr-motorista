import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '@rbr/shared/supabaseClient'

// Link do motorista (/v/<código>): página pública da viagem, sem senha e sem app.
// Vai no WhatsApp assim que ele é alocado, antes de carregar. Um botão grande por tela, sem digitar nada:
// cheguei para carregar → foto carregado → (espera os documentos) → cheguei no cliente → foto do baú vazio → foto do canhoto.
// Cada toque muda o status da viagem no TMS. Fixos embaixo: "Documentos" e "Deu problema". Nunca mostra valor de frete.
// Tudo passa pela função link-motorista; a página nunca lê o banco direto.

type Viagem = {
  operacao: string
  motorista: string
  carga: string | null
  peso_kg: number | null
  coleta: string | null
  coleta_prevista: string | null
  entrega: string | null
  placa: string | null
}
type Passos = {
  cheguei_em: string | null
  carregado_em?: string | null
  estou_aqui_em: string | null
  chegou_cliente_em?: string | null
  descarregado_em?: string | null
  canhoto_em: string | null
}
type Passo = 'cheguei' | 'carregado' | 'esperar' | 'estrada' | 'vazio' | 'canhoto' | 'pronto'
type Foto = 'carregado' | 'descarregado' | 'canhoto'
type Toque = 'cheguei' | 'carregado' | 'estou_aqui' | 'chegou_cliente' | 'descarregado'
type Doc = { tipo: string; rotulo: string; url: string }
type Resp = {
  ok: boolean
  mensagem?: string
  erro?: string
  motivo?: string
  viagem?: Viagem
  passos?: Passos
  passo_atual?: Passo
  documentos?: Doc[]
  aviso?: string
}
type Local = { lat: number; lng: number; prec: number } | null

async function chamar(corpo: Record<string, unknown>): Promise<Resp> {
  const { data, error } = await supabase.functions.invoke<Resp>('link-motorista', { body: corpo })
  if (!error && data) return data
  const ctx = (error as { context?: Response } | null)?.context
  if (ctx && typeof ctx.json === 'function') {
    try {
      return (await ctx.json()) as Resp
    } catch {
      /* cai na mensagem padrão */
    }
  }
  return { ok: false, mensagem: 'Sem internet agora. Tente de novo em instantes.' }
}

// Pede a localização sem travar: se o motorista negar ou demorar, segue sem ela.
function pegarLocal(timeoutMs = 8000): Promise<Local> {
  return new Promise((resolve) => {
    if (!('geolocation' in navigator)) return resolve(null)
    let feito = false
    const fim = (v: Local) => {
      if (!feito) {
        feito = true
        resolve(v)
      }
    }
    setTimeout(() => fim(null), timeoutMs)
    navigator.geolocation.getCurrentPosition(
      (p) => fim({ lat: p.coords.latitude, lng: p.coords.longitude, prec: p.coords.accuracy }),
      () => fim(null),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60000 },
    )
  })
}

// Reduz a foto (lado maior 1600 px, JPEG 0,8) para subir rápido no 3G/4G.
async function reduzirFoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((ok, erro) => {
      const i = new Image()
      i.onload = () => ok(i)
      i.onerror = erro
      i.src = url
    })
    const max = 1600
    const escala = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.naturalWidth * escala)
    canvas.height = Math.round(img.naturalHeight * escala)
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', 0.8)
  } catch {
    // Formato que o navegador não desenha (ex.: HEIC em alguns aparelhos): manda o original.
    return await new Promise<string>((ok, erro) => {
      const r = new FileReader()
      r.onload = () => ok(String(r.result))
      r.onerror = erro
      r.readAsDataURL(file)
    })
  } finally {
    URL.revokeObjectURL(url)
  }
}

const hora = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }) : '')
function quando(iso: string | null) {
  if (!iso) return ''
  const d = new Date(iso)
  const dia = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' })
  const hoje = new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' })
  return `${dia === hoje ? 'hoje' : dia}, ${hora(iso)}`
}
function peso(kg: number | null) {
  if (!kg) return null
  const n = Number(kg)
  return n >= 1000 ? `${(n / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} t` : `${n.toLocaleString('pt-BR')} kg`
}

const MOTIVOS: { k: string; t: string }[] = [
  { k: 'atraso', t: 'Vou atrasar' },
  { k: 'carga_nao_liberada', t: 'A carga não foi liberada' },
  { k: 'veiculo', t: 'Problema no veículo' },
  { k: 'outro', t: 'Outro problema' },
]

const I = {
  pin: (
    <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z" />
      <circle cx="12" cy="10" r="2.6" />
    </svg>
  ),
  truck: (
    <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M1 6h13v10H1zM14 10h4l4 4v2h-8" />
      <circle cx="6" cy="18" r="2" />
      <circle cx="18" cy="18" r="2" />
    </svg>
  ),
  cam: (
    <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
      <circle cx="12" cy="13" r="3.5" />
    </svg>
  ),
  ok: (s = 20) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  ),
  doc: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 3H6v18h12V7z" />
      <path d="M14 3v4h4M9 13h6M9 17h6" />
    </svg>
  ),
  alerta: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3l10 18H2z" />
      <path d="M12 10v5M12 18h.01" />
    </svg>
  ),
  info: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v6M12 7.5h.01" />
    </svg>
  ),
}

const CSS = `
.lm{--navy:#1f2430;--gold:#D4A72C;--bg:#F6F7F9;--card:#fff;--ink:#1f2430;--mut:#5b6472;--line:#E6E8EC;--ok:#12814A;--red:#C42B1C;color-scheme:light;background:var(--bg);color:var(--ink);font:16px/1.5 Archivo,system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;min-height:100dvh}
.lm *{box-sizing:border-box;min-width:0}
.lm .app{max-width:440px;margin:0 auto;min-height:100dvh;display:flex;flex-direction:column}
.lm .top{background:#fff;border-bottom:1px solid var(--line);padding:calc(env(safe-area-inset-top,0px) + 18px) 18px 22px}
.lm .brand{display:flex;align-items:center;justify-content:space-between;gap:12px}
.lm .logo{line-height:.9}
.lm .logo b{display:block;font-size:26px;font-weight:800;color:var(--gold);letter-spacing:-.01em}
.lm .logo span{display:block;font-size:10px;font-weight:600;letter-spacing:.32em;color:var(--navy);margin-top:2px}
.lm .carga{text-align:right;font-size:13px;color:var(--mut)}
.lm .carga strong{display:block;color:var(--navy);font-size:17px}
.lm .hi{margin:12px 0 2px;font-size:15px;color:var(--mut)}
.lm .route{display:grid;grid-template-columns:auto 1fr;column-gap:12px;margin-top:10px}
.lm .dot{width:12px;height:12px;border-radius:50%;border:3px solid var(--ac);margin-top:6px}
.lm .dot.f{background:var(--ac)}
.lm .bar{width:3px;background:repeating-linear-gradient(var(--ac) 0 5px,transparent 5px 9px);margin:2px auto;min-height:18px}
.lm .route p{margin:0;font-size:17px;font-weight:700;line-height:1.25}
.lm .route small{display:block;font-weight:400;font-size:13px;color:var(--mut);margin-top:2px}
.lm .facts{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px;font-size:13px;color:var(--mut)}
.lm .facts span{background:var(--bg);border-radius:999px;padding:4px 10px}
.lm .facts b{color:var(--ink);font-weight:600}
.lm main{flex:1;padding:14px 16px 12px;display:flex;flex-direction:column;gap:14px}
.lm .steps{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}
.lm .soft{appearance:none;border:0;background:transparent;width:100%;margin-top:8px;min-height:48px;color:var(--mut);font:600 15px/1.3 inherit;font-family:inherit;text-decoration:underline;cursor:pointer}
.lm .card.wait{border-color:#f0d9a8;background:#fffaf0}
.lm .st{font-size:12.5px;line-height:1.25;color:var(--mut);padding-top:9px;border-top:4px solid var(--line)}
.lm .st.done{border-color:var(--ok);color:var(--ink)}
.lm .st.now{border-color:var(--ac);color:var(--ink);font-weight:700}
.lm .st i{font-style:normal;display:block;font-size:12px;color:var(--ok);font-weight:600}
.lm .card{background:var(--card);border:1px solid var(--line);box-shadow:0 1px 2px rgba(31,36,48,.04),0 8px 24px rgba(31,36,48,.06);border-radius:20px;padding:18px 16px}
.lm .card h1{margin:0;font-size:24px;line-height:1.1;letter-spacing:-.02em;font-weight:800}
.lm .card p{margin:8px 0 0;color:var(--mut);font-size:15.5px}
.lm .big{appearance:none;border:0;width:100%;margin-top:16px;min-height:88px;border-radius:16px;background:var(--ac);color:#fff;font-weight:800;font-size:22px;line-height:1.15;font-family:inherit;display:flex;align-items:center;justify-content:center;gap:14px;padding:16px;cursor:pointer;-webkit-tap-highlight-color:transparent}
.lm .big:active{transform:scale(.98)}
.lm .big:disabled{opacity:.6}
.lm .note{display:flex;gap:10px;align-items:flex-start;font-size:14px;color:var(--mut);margin-top:14px}
.lm .note svg{flex:none;margin-top:2px}
.lm .okmsg{display:flex;gap:10px;align-items:center;background:#E3F1E9;color:var(--ok);border-radius:12px;padding:12px 14px;font-weight:600;font-size:15px}
.lm .errmsg{display:flex;gap:10px;align-items:center;background:#FDF1EF;color:var(--red);border-radius:12px;padding:12px 14px;font-weight:600;font-size:15px}
.lm .thumb{margin-top:14px;border-radius:12px;overflow:hidden;border:1px solid var(--line)}
.lm .thumb img{display:block;width:100%;max-height:260px;object-fit:cover}
.lm .fixed{position:sticky;bottom:0;background:rgba(255,255,255,.94);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);padding:10px 16px calc(12px + env(safe-area-inset-bottom,0px));display:grid;grid-template-columns:1fr 1fr;gap:10px;border-top:1px solid var(--line)}
.lm .sec{appearance:none;min-height:58px;border-radius:14px;font-weight:700;font-size:15.5px;line-height:1.2;font-family:inherit;display:flex;align-items:center;justify-content:center;gap:8px;cursor:pointer;padding:8px}
.lm .sec.doc{background:var(--card);color:var(--navy);border:1.5px solid var(--line)}
.lm .sec.prob{background:#FDF1EF;color:var(--red);border:1.5px solid #F6D5D0}
.lm .sheet{position:fixed;inset:0;background:rgba(5,15,28,.55);display:flex;align-items:flex-end;justify-content:center;z-index:50}
.lm .sheet>div{background:var(--card);width:100%;max-width:440px;border-radius:20px 20px 0 0;padding:20px 18px calc(20px + env(safe-area-inset-bottom,0px));max-height:90dvh;overflow:auto}
.lm .sheet h2{margin:0 0 4px;font-size:21px}
.lm .sheet p{margin:0 0 14px;color:var(--mut);font-size:14.5px}
.lm .row{display:flex;align-items:center;gap:12px;width:100%;appearance:none;background:transparent;border:1px solid var(--line);border-radius:12px;padding:14px;margin-top:8px;color:var(--ink);font-weight:600;font-size:16px;font-family:inherit;text-align:left;cursor:pointer;min-height:56px;text-decoration:none}
.lm .row small{display:block;font-weight:400;color:var(--mut);font-size:13px}
.lm .row .r{margin-left:auto;color:var(--mut);font-size:13px;white-space:nowrap}
.lm textarea{width:100%;margin-top:10px;border:1px solid var(--line);border-radius:12px;padding:12px;font-size:16px;font-family:inherit;min-height:84px}
.lm .close{appearance:none;width:100%;margin-top:14px;min-height:48px;border-radius:12px;border:0;background:var(--bg);color:var(--ink);font-weight:600;font-size:15px;font-family:inherit;cursor:pointer}
.lm .end{text-align:center;padding:28px 18px}
.lm .seal{width:84px;height:84px;border-radius:50%;background:#E3F1E9;color:var(--ok);display:grid;place-items:center;margin:0 auto 14px}
.lm .centro{flex:1;display:grid;place-items:center;padding:40px 20px;text-align:center;color:var(--mut)}
.lm input[type=file]{display:none}
`

export default function LinkMotorista({ codigo }: { codigo: string }) {
  const [dados, setDados] = useState<Resp | null>(null)
  const [fatal, setFatal] = useState<string | null>(null)
  const [passos, setPassos] = useState<Passos>({ cheguei_em: null, estou_aqui_em: null, canhoto_em: null })
  const [passo, setPasso] = useState<Passo>('cheguei')
  const [docs, setDocs] = useState<Doc[]>([])
  const [pendente, setPendente] = useState<{ etapa: Foto; b64: string } | null>(null) // foto que não subiu: reenvia sem tirar de novo
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [okMsg, setOkMsg] = useState<string | null>(null)
  const [foto, setFoto] = useState<string | null>(null)
  const [fechado, setFechado] = useState(false)
  const [sheet, setSheet] = useState<'docs' | 'prob' | 'outro' | null>(null)
  const [textoOutro, setTextoOutro] = useState('')
  const inputFoto = useRef<HTMLInputElement>(null)

  // A resposta da função manda no passo; a página nunca adivinha.
  const aplicar = useCallback((r: Resp) => {
    if (r.passos) setPassos(r.passos)
    if (r.passo_atual) setPasso(r.passo_atual)
    if (r.documentos) setDocs(r.documentos)
  }, [])

  useEffect(() => {
    document.title = 'Sua viagem · RBR Cargo'
    let vivo = true
    void chamar({ acao: 'ver', codigo }).then(async (r) => {
      if (!vivo) return
      if (!r.ok || !r.viagem) {
        setFatal(r.mensagem ?? r.erro ?? 'Este link não é válido.')
        return
      }
      setDados(r)
      aplicar(r)
      // Hora de abertura já foi contada no "ver". Agora tenta mandar onde ele está (se ele deixar).
      const loc = await pegarLocal()
      if (vivo && loc) void chamar({ acao: 'local', codigo, ...loc })
    })
    return () => {
      vivo = false
    }
  }, [codigo, aplicar])

  // Esperando os documentos: a página pergunta sozinha e libera quando saírem. Voltou para a página, pergunta também.
  useEffect(() => {
    if (!dados || passo === 'pronto') return
    const ver = () => { if (document.visibilityState === 'visible') void chamar({ acao: 'estado', codigo }).then((r) => { if (r.ok) aplicar(r) }) }
    const t = passo === 'esperar' ? setInterval(ver, 60_000) : undefined
    document.addEventListener('visibilitychange', ver)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', ver) }
  }, [dados, passo, codigo, aplicar])

  const marcar = useCallback(
    async (toque: Toque) => {
      if (enviando) return
      setEnviando(true)
      setErro(null)
      setOkMsg(null)
      const loc = await pegarLocal(6000)
      const r = await chamar({ acao: 'marcar', codigo, passo: toque, ...(loc ?? {}) })
      setEnviando(false)
      if (r.ok && r.passos) {
        aplicar(r)
        setPendente(null)
        if (toque === 'estou_aqui') setOkMsg(`Posição enviada às ${hora(r.passos.estou_aqui_em)}.`)
        window.scrollTo(0, 0)
      } else setErro(r.mensagem ?? r.erro ?? 'Não consegui enviar. Tente de novo.')
    },
    [codigo, enviando, aplicar],
  )

  async function enviarFoto(etapa: Foto, b64: string) {
    setEnviando(true)
    setErro(null)
    setOkMsg(null)
    const loc = await pegarLocal(5000)
    const r = await chamar({ acao: etapa === 'canhoto' ? 'canhoto' : 'foto', etapa, codigo, foto: b64, ...(loc ?? {}) })
    setEnviando(false)
    if (r.ok) {
      setPendente(null)
      aplicar(r)
      if (r.aviso) setOkMsg(r.aviso)
      else setFoto(b64)
      window.scrollTo(0, 0)
    } else {
      setPendente({ etapa, b64 })
      setErro(r.mensagem ?? r.erro ?? 'A foto não subiu. Ela está guardada aqui: toque para enviar de novo.')
    }
  }

  async function lerFoto(etapa: Foto, file: File) {
    setEnviando(true)
    try {
      await enviarFoto(etapa, await reduzirFoto(file))
    } catch {
      setErro('Não consegui ler a foto. Tire de novo.')
    } finally {
      setEnviando(false)
      if (inputFoto.current) inputFoto.current.value = ''
    }
  }

  // O canhoto já está na RBR. Aqui é só para quem também quer mandar a foto na conversa do WhatsApp.
  async function mandarNoWhatsApp() {
    const texto = `Canhoto da carga ${dados?.viagem?.operacao ?? ''}. Entrega feita.`
    try {
      if (foto && navigator.canShare) {
        const arq = new File([await (await fetch(foto)).blob()], 'canhoto.jpg', { type: 'image/jpeg' })
        if (navigator.canShare({ files: [arq] })) return await navigator.share({ files: [arq], text: texto })
      }
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank')
  }

  async function avisar(motivo: string, texto = '') {
    if (enviando) return
    setEnviando(true)
    const loc = await pegarLocal(4000)
    const r = await chamar({ acao: 'problema', codigo, motivo, texto, ...(loc ?? {}) })
    setEnviando(false)
    if (r.ok) {
      setSheet(null)
      setTextoOutro('')
      setOkMsg(`Aviso enviado às ${hora(new Date().toISOString())}: ${MOTIVOS.find((m) => m.k === motivo)?.t}. A RBR já foi avisada.`)
      window.scrollTo(0, 0)
    } else setErro(r.mensagem ?? r.erro ?? 'Não consegui enviar o aviso.')
  }

  if (fatal || !dados?.viagem) {
    return (
      <div className="lm">
        <style>{CSS}</style>
        <div className="app">
          <header className="top">
            <div className="logo">
              <b>RBR</b>
              <span>CARGO</span>
            </div>
          </header>
          <div className="centro">{fatal ?? 'Abrindo sua viagem…'}</div>
        </div>
      </div>
    )
  }

  const v = dados.viagem
  const etapa = { cheguei: 0, carregado: 0, esperar: 1, estrada: 1, vazio: 2, canhoto: 3, pronto: 4 }[passo]
  const nomes = ['Coleta', 'Estrada', 'Entrega', 'Canhoto']
  const horas = [passos.carregado_em, passos.chegou_cliente_em, passos.descarregado_em, passos.canhoto_em]
  const fotoDoPasso: Foto = passo === 'carregado' ? 'carregado' : passo === 'vazio' ? 'descarregado' : 'canhoto'
  const guardada = pendente?.etapa === fotoDoPasso ? pendente : null
  const botaoFoto = (texto: string) => (
    <>
      <button type="button" className="big" disabled={enviando} onClick={() => (guardada ? void enviarFoto(guardada.etapa, guardada.b64) : inputFoto.current?.click())}>
        {I.cam}
        <span>{enviando ? 'Enviando a foto…' : guardada ? 'Enviar a foto de novo' : texto}</span>
      </button>
      {guardada && !enviando && <button type="button" className="soft" onClick={() => { setPendente(null); setErro(null) }}>Tirar outra foto</button>}
      <input ref={inputFoto} type="file" accept="image/*" capture="environment" onChange={(e) => { const f = e.target.files?.[0]; if (f) void lerFoto(fotoDoPasso, f) }} />
    </>
  )
  const pesoTxt = peso(v.peso_kg)

  return (
    <div className="lm">
      <style>{CSS}</style>
      <div className="app">
        <header className="top">
          <div className="brand">
            <div className="logo">
              <b>RBR</b>
              <span>CARGO</span>
            </div>
            <div className="carga">
              Sua carga<strong>{v.operacao}</strong>
            </div>
          </div>
          <p className="hi">{v.motorista ? `Olá, ${v.motorista}. ` : 'Olá! '}Esta é a sua viagem.</p>
          <div className="route">
            <div className="dot" />
            <p>
              Coleta · {v.coleta ?? '—'}
              {v.coleta_prevista && <small>{quando(v.coleta_prevista)}</small>}
            </p>
            <div className="bar" />
            <div />
            <div className="dot f" />
            <p>Entrega · {v.entrega ?? '—'}</p>
          </div>
          <div className="facts">
            {v.placa && (
              <span>
                Placa <b>{v.placa}</b>
              </span>
            )}
            {(v.carga || pesoTxt) && (
              <span>
                <b>{[v.carga, pesoTxt].filter(Boolean).join(' · ')}</b>
              </span>
            )}
          </div>
        </header>

        <main>
          <div className="steps">
            {nomes.map((n, k) => (
              <div key={n} className={`st ${k < etapa ? 'done' : k === etapa ? 'now' : ''}`}>
                {k < etapa && <i>✓ {hora(horas[k] ?? null)}</i>}
                {n}
              </div>
            ))}
          </div>

          {okMsg && passo !== 'pronto' && (
            <div className="okmsg" role="status">
              {I.ok()}
              <span>{okMsg}</span>
            </div>
          )}
          {erro && (
            <div className="errmsg" role="alert">
              {I.alerta}
              <span>{erro}</span>
            </div>
          )}

          {passo === 'cheguei' && (
            <section className="card">
              <h1>Chegou para carregar?</h1>
              <p>Toque quando estiver na portaria{v.coleta ? `, em ${v.coleta}` : ''}.</p>
              <button type="button" className="big" disabled={enviando} onClick={() => void marcar('cheguei')}>
                {I.pin}
                <span>{enviando ? 'Enviando…' : 'Cheguei para carregar'}</span>
              </button>
              <div className="note">
                {I.info}
                <span>Vai junto a sua localização deste momento. Não fica rastreando depois.</span>
              </div>
            </section>
          )}

          {passo === 'carregado' && (
            <section className="card">
              <h1>Terminou de carregar?</h1>
              <p>Tire uma foto da carga dentro do caminhão.</p>
              {botaoFoto('Foto carregado')}
              <button type="button" className="soft" disabled={enviando} onClick={() => void marcar('carregado')}>Já carreguei, mas aqui não pode tirar foto</button>
            </section>
          )}

          {passo === 'esperar' && (
            <section className="card wait">
              <h1>Espere aí. Os documentos estão saindo.</h1>
              <p>Ainda não pode sair com a carga. A RBR já sabe que você carregou. Esta tela muda sozinha quando estiver tudo certo.</p>
            </section>
          )}

          {passo === 'estrada' && (
            <section className="card">
              <h1>Pode seguir. Boa viagem!</h1>
              <p>Quando chegar para entregar{v.entrega ? `, em ${v.entrega}` : ''}, toque aqui.</p>
              <button type="button" className="big" disabled={enviando} onClick={() => void marcar('chegou_cliente')}>
                {I.pin}
                <span>{enviando ? 'Enviando…' : 'Cheguei no cliente'}</span>
              </button>
              <button type="button" className="row" style={{ justifyContent: 'center', marginTop: 12 }} disabled={enviando} onClick={() => void marcar('estou_aqui')}>
                {I.truck}
                Parei na estrada: avisar onde estou
              </button>
            </section>
          )}

          {passo === 'vazio' && (
            <section className="card">
              <h1>Terminou de descarregar?</h1>
              <p>Tire uma foto do caminhão vazio.</p>
              {botaoFoto('Foto vazio')}
              <button type="button" className="soft" disabled={enviando} onClick={() => void marcar('descarregado')}>Já descarreguei, mas aqui não pode tirar foto</button>
            </section>
          )}

          {passo === 'canhoto' && (
            <section className="card">
              <h1>Falta só o canhoto.</h1>
              <p>Foto do canhoto assinado, inteiro e com boa luz. É ela que fecha a viagem.</p>
              {botaoFoto('Foto do canhoto')}
            </section>
          )}

          {passo === 'pronto' && (
            <section className="card end">
              <div className="seal">{I.ok(44)}</div>
              <h1>Viagem concluída</h1>
              <p>
                Recebemos o canhoto{passos.canhoto_em ? ` às ${hora(passos.canhoto_em)}` : ''}. Obrigado{v.motorista ? `, ${v.motorista}` : ''}. O saldo segue para pagamento e este link
                deixa de funcionar quando a carga for fechada.
              </p>
              {foto && (
                <div className="thumb">
                  <img alt="Foto do canhoto enviada" src={foto} />
                </div>
              )}
              <button type="button" className="row" style={{ justifyContent: 'center', marginTop: 14 }} onClick={() => void mandarNoWhatsApp()}>
                Mandar também no WhatsApp
              </button>
              {fechado ? (
                <div className="okmsg" style={{ marginTop: 16, justifyContent: 'center' }}>
                  {I.ok()}
                  <span>Pronto. Pode fechar esta página.</span>
                </div>
              ) : (
                <button
                  type="button"
                  className="big"
                  onClick={() => {
                    setFechado(true)
                    try {
                      window.close()
                    } catch {
                      /* navegador não deixa fechar: fica a mensagem */
                    }
                  }}
                >
                  {I.ok(30)}
                  <span>Tudo certo! Fechar página</span>
                </button>
              )}
            </section>
          )}
        </main>

        <div className="fixed">
          <button type="button" className="sec doc" onClick={() => setSheet('docs')}>
            {I.doc}
            Documentos{docs.length ? ` (${docs.length})` : ''}
          </button>
          <button type="button" className="sec prob" onClick={() => { setErro(null); setSheet('prob') }}>
            {I.alerta}
            Deu problema
          </button>
        </div>
      </div>

      {sheet && (
        <div className="sheet" role="dialog" aria-modal="true" onClick={(e) => e.target === e.currentTarget && setSheet(null)}>
          <div>
            {sheet === 'docs' && (
              <>
                <h2>Documentos da viagem</h2>
                <p>Mostre na fiscalização ou baixe para ter sem internet.</p>
                {docs.length === 0 ? (
                  <p>Os documentos ainda não saíram. Assim que forem emitidos, aparecem aqui.</p>
                ) : (
                  docs.map((d) => (
                    <a key={d.tipo} className="row" href={d.url} target="_blank" rel="noreferrer">
                      {I.doc}
                      <span>{d.rotulo}</span>
                      <span className="r">Baixar</span>
                    </a>
                  ))
                )}
              </>
            )}
            {sheet === 'prob' && (
              <>
                <h2>O que aconteceu?</h2>
                <p>Escolha uma opção. A RBR recebe o aviso na hora e liga para você se precisar.</p>
                {MOTIVOS.map((m) => (
                  <button key={m.k} type="button" className="row" disabled={enviando} onClick={() => (m.k === 'outro' ? setSheet('outro') : void avisar(m.k))}>
                    {m.t}
                    <span className="r">›</span>
                  </button>
                ))}
              </>
            )}
            {sheet === 'outro' && (
              <>
                <h2>Conte o que aconteceu</h2>
                <p>Uma frase basta.</p>
                <textarea value={textoOutro} maxLength={500} onChange={(e) => setTextoOutro(e.target.value)} placeholder="Ex.: pneu furou no km 120" />
                <button type="button" className="big" style={{ minHeight: 60, fontSize: 18 }} disabled={enviando || textoOutro.trim().length < 3} onClick={() => void avisar('outro', textoOutro)}>
                  {enviando ? 'Enviando…' : 'Enviar aviso'}
                </button>
              </>
            )}
            {erro && sheet !== 'docs' && (
              <div className="errmsg" role="alert" style={{ marginTop: 12 }}>
                <span>{erro}</span>
              </div>
            )}
            <button type="button" className="close" onClick={() => setSheet(null)}>
              Fechar
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
