import { useRef, useState, type ReactNode } from 'react'
import { CSS } from '../operacao/FiscalV3Painel'
import { Modal } from '../operacao/CartaoCiot'
import { nomeConfirmacaoValido } from '../../lib/repomEmissao'

// Peças das telas novas da Repom (pagamento, saldo, cadastro). Mesmo visual leve do Fiscal (.fv3); só acrescenta o que elas precisam.
const EXTRA = `
.rp .etapas{display:grid;gap:10px}
.rp .etapa{display:grid;grid-template-columns:34px minmax(0,1fr);gap:12px;border:1px solid var(--line);border-radius:14px;padding:14px 16px;background:#fff}
.rp .etapa .n{width:30px;height:30px;border-radius:99px;display:grid;place-items:center;font-weight:700;background:var(--soft);color:var(--mut)}
.rp .etapa.feito .n{background:var(--okbg);color:var(--ok)}.rp .etapa.agora{border-color:var(--navy);box-shadow:0 0 0 3px var(--ac-suave)}.rp .etapa.erro .n{background:var(--badbg);color:var(--bad)}.rp .etapa.cancelado .n{background:var(--warnbg);color:var(--warn)}.rp .etapa.sem{opacity:.6}
.rp .etapa h3{margin:0;font-size:15px;text-transform:none;letter-spacing:0;color:var(--fg)}
.rp .linha{display:flex;gap:10px;justify-content:space-between;align-items:center;flex-wrap:wrap}
.rp input,.rp select{font:inherit;border:1px solid var(--line);border-radius:9px;padding:8px 10px;background:#fff;color:var(--fg);min-width:0}
.rp label{display:grid;gap:4px;font-size:12.5px;color:var(--mut)}
.rp .campos{display:flex;gap:12px;flex-wrap:wrap;align-items:end}
.rp .hist{font-size:12.5px;color:var(--mut);display:grid;gap:4px;margin:0;padding:0;list-style:none}
.rp .faixa{border-radius:12px;padding:10px 14px;font-size:13.5px}
.rp .faixa.w{background:#fff6e5;color:#7a5200}.rp .faixa.g{background:var(--okbg);color:var(--ok)}.rp .faixa.r{background:var(--badbg);color:var(--bad)}
.rp .conta{display:grid;gap:6px;border:1px solid var(--line);border-radius:14px;padding:14px 16px;background:#fff;align-content:start}
.rp .grande{font-size:26px;font-weight:700;color:var(--fg)}
.rp .cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px}
.rp .valor{font-weight:700;white-space:nowrap}
.rp .muted{color:var(--mut);font-size:12.5px}
`
export function Pagina({ children }: { children: ReactNode }) {
  return <div className="fv3 rp"><style>{CSS + EXTRA}</style>{children}</div>
}

export const brl = (n: number | null | undefined) => (n == null ? '—' : n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }))
export const quando = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }) : '')

export type EventoRepom = { quando: string; quem: string; texto: string }
export function Historico({ eventos }: { eventos: EventoRepom[] }) {
  if (!eventos.length) return <div className="muted">Nada feito ainda nesta carga.</div>
  return <ul className="hist">{eventos.map((e, i) => <li key={i}><b style={{ color: 'var(--fg)' }}>{e.texto}</b> · {e.quem} · {quando(e.quando)}</li>)}</ul>
}

export function Faixa({ tom, children }: { tom: 'w' | 'g' | 'r'; children: ReactNode }) {
  return <div className={`faixa ${tom}`} role={tom === 'r' ? 'alert' : 'status'}>{children}</div>
}

/**
 * Confirmação de toda ação que gera documento ou mexe com dinheiro: mostra o que vai acontecer, pede o nome e não deixa clicar duas vezes.
 * O erro volta DENTRO do modal (atrás dele ninguém veria por que não andou).
 */
/** Aviso "Precisa de R$ X na conta antes de confirmar": a pessoa marca "Já coloquei o saldo" para liberar o botão. Não é erro: o saldo da Repom fica quase zero de propósito. */
export function AvisoDeSaldo({ aviso, marcado, onMarcar }: { aviso: { titulo: string; texto: string; confirmar: string }; marcado: boolean; onMarcar: (v: boolean) => void }) {
  return (
    <div className="rounded-lg px-3 py-2 text-xs flex flex-col gap-1.5" style={{ background: '#FDF1DC', color: '#8A5A00' }} role="note" data-aviso="saldo">
      <b>{aviso.titulo}</b>
      <span>{aviso.texto}</span>
      <label className="flex gap-2 items-center font-bold"><input type="checkbox" checked={marcado} onChange={(e) => onMarcar(e.target.checked)} /> {aviso.confirmar}</label>
    </div>
  )
}

export function ConfirmaComNome({ titulo, linhas, aviso, saldo, botao, perigo, ocupado, erro, onConfirmar, onFechar }: {
  titulo: string; linhas: [string, string][]; aviso?: string; saldo?: { titulo: string; texto: string; confirmar: string } | null; botao: string; perigo?: boolean; ocupado: boolean; erro: string | null
  onConfirmar: (nome: string) => Promise<unknown> | void; onFechar: () => void
}) {
  const [nome, setNome] = useState('')
  const [saldoOk, setSaldoOk] = useState(false)
  const trava = useRef(false)
  async function ir() {
    if (trava.current || ocupado || !nomeConfirmacaoValido(nome) || (saldo && !saldoOk)) return
    trava.current = true
    try { await onConfirmar(nome.trim()) } finally { trava.current = false }
  }
  return (
    <Modal titulo={titulo} onFechar={onFechar}>
      <dl className="kv" style={{ gridTemplateColumns: '110px 1fr' }}>{linhas.map(([k, v]) => <><dt key={`k${k}`}>{k}</dt><dd key={`v${k}`}>{v}</dd></>)}</dl>
      {aviso && <div className="text-[11px]" style={{ color: '#8A5A00' }}>{aviso}</div>}
      {saldo && <AvisoDeSaldo aviso={saldo} marcado={saldoOk} onMarcar={setSaldoOk} />}
      {erro && <div className="rounded-lg px-3 py-2 text-xs" style={{ background: '#FBE9E9', color: 'var(--rbr-danger)' }} role="alert">{erro}</div>}
      <input aria-label="Seu nome para confirmar" className="border rounded-lg px-3 py-2 text-sm" placeholder="Digite seu nome para confirmar" value={nome} onChange={(e) => setNome(e.target.value)} />
      <div className="flex gap-2 justify-end">
        <button type="button" className="btn sm" onClick={onFechar}>Voltar</button>
        <button type="button" className={`btn sm ${perigo ? 'red' : 'p'}`} disabled={ocupado || !nomeConfirmacaoValido(nome) || (!!saldo && !saldoOk)} onClick={() => void ir()}>{ocupado ? 'Enviando…' : botao}</button>
      </div>
    </Modal>
  )
}
