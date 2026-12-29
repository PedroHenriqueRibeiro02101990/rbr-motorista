import { useEffect, useRef, useState } from 'react'
import { supabase } from '@rbr/shared/supabaseClient'
import { DOCUMENTOS, faltamObrigatorios, type TipoConvite } from '../../../supabase/functions/convite-cadastro/regras.ts'

// Cadastro do motorista pelo link (/c/<código>): sem senha e sem app. Fotografa os documentos, assina com o dedo e autoriza.
// Tudo passa pela função convite-cadastro; a página nunca lê o banco. Pode parar e voltar: o que já subiu fica guardado.
type Resp = { ok: boolean; motivo?: string; mensagem?: string; nome?: string; enviados?: string[]; termo?: string }

async function chamar(corpo: Record<string, unknown>): Promise<Resp> {
  const { data, error } = await supabase.functions.invoke<Resp>('convite-cadastro', { body: corpo })
  if (!error && data) return data
  const ctx = (error as { context?: Response } | null)?.context
  try {
    if (ctx) return (await ctx.json()) as Resp
  } catch { /* cai na mensagem padrão */ }
  return { ok: false, mensagem: 'Sem internet agora. Tente de novo em instantes.' }
}

const comoTexto = (f: Blob) => new Promise<string>((ok, erro) => {
  const r = new FileReader()
  r.onload = () => ok(String(r.result))
  r.onerror = erro
  r.readAsDataURL(f)
})
/** Foto de documento: lado maior 2200 px, que mantém a letra miúda legível e sobe no 4G. PDF vai como está. */
async function preparar(f: File): Promise<string> {
  if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) return comoTexto(f)
  const url = URL.createObjectURL(f)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const e = Math.min(1, 2200 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas')
    c.width = Math.round(img.naturalWidth * e)
    c.height = Math.round(img.naturalHeight * e)
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    return c.toDataURL('image/jpeg', 0.85)
  } catch {
    return comoTexto(f)
  } finally {
    URL.revokeObjectURL(url)
  }
}
const cpfBonito = (v: string) => v.replace(/\D/g, '').slice(0, 11).replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3}\.\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, (m, a, b, i) => (i === 8 ? `${a}-${b}` : m))

const CSS = `
.cm{--ink:#1f2430;--mut:#5b6472;--line:#e3e6eb;--ok:#12814a;--red:#b42318;color-scheme:light;background:#f6f7f9;color:var(--ink);font:17px/1.45 "IBM Plex Sans",system-ui,-apple-system,Roboto,sans-serif;min-height:100dvh}
.cm *{box-sizing:border-box}
.cm .app{max-width:460px;margin:0 auto;padding:calc(env(safe-area-inset-top,0px) + 20px) 18px calc(env(safe-area-inset-bottom,0px) + 40px)}
.cm .logo{font:800 22px/1 Archivo,sans-serif;letter-spacing:-.01em}
.cm h1{font:800 27px/1.15 Archivo,sans-serif;margin:22px 0 6px;letter-spacing:-.01em}
.cm p{margin:0;color:var(--mut)}
.cm .lista{margin-top:20px;background:#fff;border:1px solid var(--line);border-radius:20px;overflow:hidden}
.cm .doc{display:flex;align-items:center;gap:14px;padding:16px;border-top:1px solid var(--line);cursor:pointer;min-height:84px}
.cm .doc:first-child{border-top:0}
.cm .doc b{display:block;font-size:17px}
.cm .doc small{display:block;font-size:14px;color:var(--mut);line-height:1.35;margin-top:2px}
.cm .doc .tx{flex:1;min-width:0}
.cm .ic{flex:none;width:44px;height:44px;border-radius:14px;display:grid;place-items:center;background:var(--ac-suave);color:var(--ac-texto)}
.cm .feito .ic{background:#e3f4ea;color:var(--ok)}
.cm .acao{flex:none;font-size:15px;font-weight:600;color:var(--ac-texto)}
.cm input[type=file]{position:absolute;opacity:0;width:1px;height:1px}
.cm .doc:focus-within{outline:3px solid var(--ac);outline-offset:-3px}
.cm .cartao{margin-top:20px;background:#fff;border:1px solid var(--line);border-radius:20px;padding:18px 16px}
.cm label.campo{display:block;font-size:15px;font-weight:600;margin-top:14px}
.cm label.campo:first-child{margin-top:0}
.cm .campo input{display:block;width:100%;min-height:54px;margin-top:6px;border:1.5px solid var(--line);border-radius:14px;padding:0 14px;font:inherit;font-weight:400;font-size:17px;background:#fff}
.cm .aceite{display:flex;gap:12px;align-items:flex-start;margin-top:18px;font-size:15px;line-height:1.45;cursor:pointer}
.cm .aceite input{flex:none;width:28px;height:28px;margin:0;accent-color:var(--ac)}
.cm canvas{display:block;width:100%;height:170px;border:1.5px dashed #aab1bd;border-radius:14px;background:#fff;touch-action:none;margin-top:8px}
.cm .big{width:100%;margin-top:18px;min-height:66px;border:0;border-radius:18px;background:var(--ac);color:#fff;font:700 20px/1.2 Archivo,sans-serif;cursor:pointer}
.cm .big:disabled{opacity:.55}
.cm .leve{appearance:none;border:0;background:none;color:var(--ac-texto);font:600 15px/1.3 inherit;font-family:inherit;min-height:44px;padding:0;cursor:pointer}
.cm .erro{margin-top:14px;background:#fdf1ef;color:var(--red);border-radius:14px;padding:13px 15px;font-weight:600;font-size:16px}
.cm .fim{text-align:center;padding:70px 10px}
.cm .selo{width:84px;height:84px;border-radius:50%;display:grid;place-items:center;margin:0 auto 18px;background:#e3f4ea;color:var(--ok)}
`
const Certo = ({ t = 22 }: { t?: number }) => <svg width={t} height={t} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12.5l4.500 4.500L19 7.500" /></svg>
const Camera = () => <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.500" /></svg>

function Assinatura({ onMudou }: { onMudou: (png: string | null) => void }) {
  const tela = useRef<HTMLCanvasElement>(null)
  const ponto = useRef<{ x: number; y: number } | null>(null)
  const andou = useRef(0)
  useEffect(() => {
    const c = tela.current!, r = window.devicePixelRatio || 1
    c.width = c.clientWidth * r
    c.height = c.clientHeight * r
    const g = c.getContext('2d')!
    g.scale(r, r)
    Object.assign(g, { lineWidth: 2.6, lineCap: 'round', lineJoin: 'round', strokeStyle: '#1f2430' })
  }, [])
  const onde = (e: React.PointerEvent) => { const b = tela.current!.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top } }
  const limpar = () => { const c = tela.current!; c.getContext('2d')!.clearRect(0, 0, c.width, c.height); andou.current = 0; onMudou(null) }
  return (
    <div style={{ marginTop: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 15, fontWeight: 600 }}>Assine com o dedo<button type="button" className="leve" onClick={limpar}>Apagar</button></div>
      <canvas
        ref={tela}
        aria-label="Quadro para assinar"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); ponto.current = onde(e) }}
        onPointerMove={(e) => {
          if (!ponto.current) return
          const p = onde(e), g = tela.current!.getContext('2d')!
          g.beginPath()
          g.moveTo(ponto.current.x, ponto.current.y)
          g.lineTo(p.x, p.y)
          g.stroke()
          andou.current += Math.hypot(p.x - ponto.current.x, p.y - ponto.current.y)
          ponto.current = p
        }}
        onPointerUp={() => { ponto.current = null; onMudou(andou.current > 60 ? tela.current!.toDataURL('image/png') : null) }}
        onPointerCancel={() => { ponto.current = null }}
      />
    </div>
  )
}

export default function CadastroMotorista({ codigo }: { codigo: string }) {
  const [dados, setDados] = useState<Resp | null>(null)
  const [enviados, setEnviados] = useState<string[]>([])
  const [subindo, setSubindo] = useState<TipoConvite | null>(null)
  const [passo, setPasso] = useState<'documentos' | 'assinar' | 'pronto'>('documentos')
  const [form, setForm] = useState({ nome: '', cpf: '', pix: '' })
  const [aceito, setAceito] = useState(false)
  const [assinatura, setAssinatura] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    document.title = 'Seu cadastro · RBR Cargo'
    let vivo = true
    void chamar({ acao: 'ver', codigo }).then((r) => { if (vivo) { setDados(r); setEnviados(r.enviados ?? []) } })
    return () => { vivo = false }
  }, [codigo])

  async function mandar(tipo: TipoConvite, f?: File) {
    if (!f || subindo) return
    setErro(null)
    if (f.size > 8 * 1024 * 1024 && f.type === 'application/pdf') return setErro('Esse PDF passa de 8 MB. Tire uma foto do documento.')
    setSubindo(tipo)
    const r = await chamar({ acao: 'arquivo', codigo, tipo, arquivo: await preparar(f) })
    setSubindo(null)
    if (r.ok) setEnviados(r.enviados ?? [])
    else setErro(r.mensagem ?? 'Não subiu. Tente de novo.')
  }
  async function concluir() {
    setErro(null)
    if (!assinatura) return setErro('Assine com o dedo no quadro branco.')
    setEnviando(true)
    const r = await chamar({ acao: 'concluir', codigo, ...form, aceito, assinatura })
    setEnviando(false)
    if (r.ok) { setPasso('pronto'); window.scrollTo(0, 0) }
    else setErro(r.mensagem ?? 'Não consegui enviar. Tente de novo.')
  }

  const faltam = faltamObrigatorios(enviados)
  return (
    <div className="cm">
      <style>{CSS}</style>
      <div className="app">
        <div className="logo">RBR Cargo</div>
        {!dados ? <p style={{ marginTop: 40 }}>Abrindo o seu cadastro…</p>
          : passo === 'pronto' || dados.motivo === 'concluido' ? (
            <div className="fim">
              <div className="selo"><Certo t={44} /></div>
              <h1>Recebemos tudo</h1>
              <p>A RBR vai conferir e chama você no WhatsApp. Pode fechar esta página.</p>
            </div>
          ) : !dados.ok ? <div className="fim"><h1>Não deu para abrir</h1><p>{dados.mensagem}</p></div>
            : passo === 'documentos' ? (
              <>
                <h1>{dados.nome ? `${dados.nome}, vamos` : 'Vamos'} fazer o seu cadastro</h1>
                <p>Toque em cada documento e tire a foto. Pode ser PDF também.</p>
                <div className="lista">
                  {DOCUMENTOS.map((d) => {
                    const ok = enviados.includes(d.tipo), este = subindo === d.tipo
                    return (
                      <label key={d.tipo} className={`doc ${ok ? 'feito' : ''}`}>
                        <span className="ic">{ok ? <Certo /> : <Camera />}</span>
                        <span className="tx"><b>{d.rotulo}</b><small aria-live="polite">{este ? 'Enviando…' : ok ? 'Recebido' : `${d.dica}${d.obrigatorio ? '' : ' Se não tiver agora, pode pular.'}`}</small></span>
                        <span className="acao">{este ? '' : ok ? 'Trocar' : 'Enviar'}</span>
                        <input type="file" accept="image/*,application/pdf" disabled={!!subindo} onChange={(e) => { void mandar(d.tipo, e.target.files?.[0]); e.target.value = '' }} />
                      </label>
                    )
                  })}
                </div>
                {erro && <div className="erro" role="alert">{erro}</div>}
                <button type="button" className="big" disabled={!!subindo || faltam.length > 0} onClick={() => { setErro(null); setPasso('assinar'); window.scrollTo(0, 0) }}>{faltam.length ? `Falta: ${faltam.join(' e ')}` : 'Continuar'}</button>
              </>
            ) : (
              <>
                <h1>Agora é só assinar</h1>
                <p>Confira seus dados e autorize o cadastro.</p>
                <div className="cartao">
                  <label className="campo">Nome completo<input value={form.nome} autoComplete="name" onChange={(e) => setForm((f) => ({ ...f, nome: e.target.value }))} /></label>
                  <label className="campo">CPF<input value={form.cpf} inputMode="numeric" placeholder="000.000.000-00" onChange={(e) => setForm((f) => ({ ...f, cpf: cpfBonito(e.target.value) }))} /></label>
                  <label className="campo">Pix para receber (se quiser já deixar)<input value={form.pix} onChange={(e) => setForm((f) => ({ ...f, pix: e.target.value }))} /></label>
                  <Assinatura onMudou={setAssinatura} />
                  <label className="aceite"><input type="checkbox" checked={aceito} onChange={(e) => setAceito(e.target.checked)} /><span>{dados.termo}</span></label>
                </div>
                {erro && <div className="erro" role="alert">{erro}</div>}
                <button type="button" className="big" disabled={enviando} onClick={() => void concluir()}>{enviando ? 'Enviando…' : 'Autorizar e enviar'}</button>
                <button type="button" className="leve" style={{ width: '100%', marginTop: 8 }} onClick={() => { setErro(null); setAssinatura(null); setPasso('documentos') }}>Voltar aos documentos</button>
              </>
            )}
      </div>
    </div>
  )
}
