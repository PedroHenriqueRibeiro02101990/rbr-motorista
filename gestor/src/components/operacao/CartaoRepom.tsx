import { useState } from 'react'
import { formatMoney } from '@rbr/shared/format'
import { nomeConfirmacaoValido, ROTULO_ESTADO, type EntradasManuais, type Falta, type RegistroRepom } from '../../lib/repomEmissao'
import { Modal } from './CartaoCiot'

// Cartão da emissão pela Repom: CIOT (conta 9520) e vale-pedágio (conta 9501). Só apresenta; quem chama as funções é EmitirRepom.
// /demo-repom usa este mesmo cartão com dados de mentira. A trava de verdade fica no servidor (REPOM_API_LIBERADA no Vault).

export type PreviaRepom = { valor: number; motorista: string; placa: string; carreta: string | null; rota: string; eixos: number }
export type PropsBloco = {
  tipo: 'ciot' | 'vpo'
  registro: RegistroRepom | null
  faltas: Falta[]
  valor: number | null
  ocupado: string | null
  erro: string | null
  info: string | null
  maximo?: number
  onPrevia: () => Promise<{ previa: PreviaRepom; hash: string } | null>
  onEmitir: (nome: string, hash: string) => Promise<boolean>
  onConsultar: () => void
  onCancelar: (nome: string) => Promise<boolean>
}
export type PropsCartaoRepom = {
  desligada: boolean
  ambiente: string | null
  manual: EntradasManuais
  onManual: (m: EntradasManuais) => void
  ciot: PropsBloco
  vpo: PropsBloco
}

const borda = { borderColor: 'var(--rbr-border)' }
const botaoBase = 'text-xs font-bold px-3.5 py-2 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed'
const COR_ESTADO: Record<RegistroRepom['estado'], { cor: string; fundo: string }> = {
  pendente: { cor: '#8A5A00', fundo: '#FDF1DC' },
  enviado: { cor: '#8A5A00', fundo: '#FDF1DC' },
  emitido: { cor: 'var(--rbr-positive)', fundo: '#E8F5EC' },
  erro: { cor: 'var(--rbr-danger)', fundo: '#FBE9E9' },
  cancelado: { cor: 'var(--rbr-muted)', fundo: 'var(--rbr-muted-bg)' },
}

function Bloco({ b, desligada }: { b: PropsBloco; desligada: boolean }) {
  const [previa, setPrevia] = useState<{ previa: PreviaRepom; hash: string } | null>(null)
  const [nome, setNome] = useState('')
  const [cancelando, setCancelando] = useState(false)
  const titulo = b.tipo === 'ciot' ? 'CIOT (Repom, conta 9520)' : 'Vale-pedágio (Repom, conta 9501)'
  const rotuloEmitir = b.tipo === 'ciot' ? 'Conferir e emitir CIOT' : 'Conferir e emitir vale-pedágio'
  const r = b.registro
  const emitido = r?.estado === 'emitido'
  const aguardando = r?.estado === 'enviado'
  const pode = b.faltas.length === 0 && !emitido && !aguardando && !b.ocupado
  const identificador = b.tipo === 'ciot' ? r?.ciot : r?.idvpo

  async function abrirPrevia() {
    const p = await b.onPrevia()
    if (p) setPrevia(p)
  }
  async function confirmar() {
    if (!previa) return
    const ok = await b.onEmitir(nome.trim(), previa.hash)
    if (ok) setPrevia(null)
  }

  return (
    <div className="rounded-lg border p-3 flex flex-col gap-2.5" style={borda} data-bloco={b.tipo}>
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="text-sm font-bold text-[color:var(--rbr-navy-dark)]">{titulo}</div>
        {r && <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full" style={{ background: COR_ESTADO[r.estado].fundo, color: COR_ESTADO[r.estado].cor }}>{ROTULO_ESTADO[r.estado]}{r.emTeste ? ' · teste' : ''}</span>}
      </div>

      {emitido && (
        <div className="text-xs flex flex-col gap-0.5">
          <span>{b.tipo === 'ciot' ? 'CIOT' : 'IDVPO'} <b>{identificador ?? '—'}</b>{r?.valor != null ? ` · ${formatMoney(r.valor)}` : ''}</span>
          {r?.confirmado_por && <span className="text-[color:var(--rbr-muted)]">Confirmado por {r.confirmado_por}</span>}
        </div>
      )}
      {r?.estado === 'erro' && r.erro && <div className="text-xs rounded-lg px-3 py-2" style={{ background: '#FBE9E9', color: 'var(--rbr-danger)' }}>{r.erro}</div>}
      {aguardando && <div className="text-xs">A Repom recebeu o pedido e ainda está processando. Use “Consultar”: nada é reenviado sozinho.</div>}

      {!emitido && !aguardando && (
        <div className="flex flex-col gap-1">
          <div className="text-[11px] font-bold uppercase tracking-wide text-[color:var(--rbr-muted)]">Conferência antes de emitir</div>
          {b.faltas.length === 0 ? (
            <div className="text-xs" style={{ color: 'var(--rbr-positive)' }}>✓ Dados completos{b.valor != null ? ` · ${formatMoney(b.valor)}` : ''}{b.maximo ? ` (teto da fase de teste ${formatMoney(b.maximo)})` : ''}</div>
          ) : (
            <ul className="text-xs list-none p-0 m-0 flex flex-col gap-0.5">
              {b.faltas.map((f) => <li key={f.id} style={{ color: '#8A5A00' }}>✗ Falta: {f.texto}{f.onde === 'manual' ? ' (preencha abaixo)' : ''}</li>)}
            </ul>
          )}
        </div>
      )}

      {b.erro && <div className="text-xs rounded-lg px-3 py-2" style={{ background: desligada ? '#FDF1DC' : '#FBE9E9', color: desligada ? '#8A5A00' : 'var(--rbr-danger)' }} role="alert">{b.erro}</div>}
      {b.info && <div className="text-xs" role="status" style={{ color: 'var(--rbr-positive)' }}>{b.info}</div>}

      <div className="flex gap-2 flex-wrap">
        {!emitido && !aguardando && <button type="button" className={botaoBase} style={{ background: 'var(--rbr-navy)', color: '#fff' }} disabled={!pode} onClick={() => void abrirPrevia()}>{b.ocupado === 'previa' ? 'Conferindo…' : b.faltas.length ? `Faltam ${b.faltas.length} ${b.faltas.length === 1 ? 'item' : 'itens'}` : rotuloEmitir}</button>}
        {(r || aguardando) && <button type="button" className={`${botaoBase} border bg-white`} style={borda} disabled={!!b.ocupado} onClick={b.onConsultar}>{b.ocupado === 'consultar' ? 'Consultando…' : 'Consultar na Repom'}</button>}
        {emitido && <button type="button" className={`${botaoBase} border bg-white`} style={{ ...borda, color: 'var(--rbr-danger)' }} disabled={!!b.ocupado} onClick={() => { setNome(''); setCancelando(true) }}>Cancelar</button>}
      </div>

      {previa && (
        <Modal titulo={`Confirmar emissão · ${b.tipo === 'ciot' ? 'CIOT' : 'vale-pedágio'}`} onFechar={() => setPrevia(null)}>
          <dl className="text-xs grid grid-cols-[110px_1fr] gap-x-2 gap-y-1 m-0">
            <dt className="text-[color:var(--rbr-muted)]">Valor</dt><dd className="m-0 font-bold">{formatMoney(previa.previa.valor)}</dd>
            <dt className="text-[color:var(--rbr-muted)]">Motorista</dt><dd className="m-0">{previa.previa.motorista || '—'}</dd>
            <dt className="text-[color:var(--rbr-muted)]">Placa(s)</dt><dd className="m-0">{previa.previa.placa}{previa.previa.carreta ? ` + ${previa.previa.carreta}` : ''}</dd>
            <dt className="text-[color:var(--rbr-muted)]">Rota</dt><dd className="m-0">{previa.previa.rota || '—'}</dd>
          </dl>
          <div className="text-[11px]" style={{ color: '#8A5A00' }}>Isto gera um documento real na Repom e movimenta saldo. Digite seu nome para confirmar.</div>
          <input aria-label="Seu nome para confirmar" className="border rounded-lg px-3 py-2 text-sm" style={borda} placeholder="Seu nome completo" value={nome} onChange={(e) => setNome(e.target.value)} />
          <div className="flex gap-2 justify-end">
            <button type="button" className={`${botaoBase} border bg-white`} style={borda} onClick={() => setPrevia(null)}>Voltar</button>
            <button type="button" className={botaoBase} style={{ background: 'var(--rbr-navy)', color: '#fff' }} disabled={!nomeConfirmacaoValido(nome) || !!b.ocupado} onClick={() => void confirmar()}>{b.ocupado === 'emitir' ? 'Emitindo…' : 'Confirmar e emitir'}</button>
          </div>
        </Modal>
      )}
      {cancelando && (
        <Modal titulo={`Cancelar ${b.tipo === 'ciot' ? 'CIOT' : 'vale-pedágio'}`} onFechar={() => setCancelando(false)}>
          <div className="text-xs">Digite seu nome para registrar quem cancelou.</div>
          <input aria-label="Seu nome para cancelar" className="border rounded-lg px-3 py-2 text-sm" style={borda} value={nome} onChange={(e) => setNome(e.target.value)} />
          <div className="flex gap-2 justify-end">
            <button type="button" className={`${botaoBase} border bg-white`} style={borda} onClick={() => setCancelando(false)}>Voltar</button>
            <button type="button" className={botaoBase} style={{ background: 'var(--rbr-danger)', color: '#fff' }} disabled={!nomeConfirmacaoValido(nome) || !!b.ocupado} onClick={async () => { if (await b.onCancelar(nome.trim())) setCancelando(false) }}>Cancelar na Repom</button>
          </div>
        </Modal>
      )}
    </div>
  )
}

const CAMPOS: { k: keyof EntradasManuais; rotulo: string; dica?: string }[] = [
  { k: 'roteiro', rotulo: 'Roteiro do frete (9520)' },
  { k: 'percurso', rotulo: 'Percurso do frete (9520)' },
  { k: 'filial', rotulo: 'Filial na Repom' },
  { k: 'tipoCargaAntt', rotulo: 'Tipo de carga ANTT (1-8)' },
  { k: 'serieCte', rotulo: 'Série do CT-e' },
  { k: 'valeRoteiro', rotulo: 'Roteiro do vale (9501)' },
  { k: 'valePercurso', rotulo: 'Percurso do vale (9501)' },
]

export default function CartaoRepom(p: PropsCartaoRepom) {
  return (
    <div className="rounded-xl border p-3.5 flex flex-col gap-3" style={borda} data-cartao="repom">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="text-sm font-bold text-[color:var(--rbr-navy-dark)]">Emitir pela Repom</div>
        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full" style={p.desligada ? { background: '#FDF1DC', color: '#8A5A00' } : { background: '#E8F5EC', color: 'var(--rbr-positive)' }}>{p.desligada ? 'Integração desligada' : `Integração ligada${p.ambiente ? ` · ${p.ambiente}` : ''}`}</span>
      </div>
      {p.desligada && <div className="text-xs rounded-lg px-3 py-2" style={{ background: '#FDF1DC', color: '#8A5A00' }} role="status">Trava de segurança ativa: os botões fazem só a conferência e o servidor recusa a emissão. Para emitir de verdade, o Pedro libera a integração.</div>}
      <details className="text-xs" open>
        <summary className="cursor-pointer font-semibold">Dados da Repom que o sistema ainda não guarda</summary>
        <div className="grid gap-2 mt-2 sm:grid-cols-3">
          {CAMPOS.map((c) => (
            <label key={c.k} className="flex flex-col gap-0.5 text-[11px] text-[color:var(--rbr-muted)]">
              {c.rotulo}
              <input className="border rounded-lg px-2 py-1.5 text-xs text-[color:var(--rbr-navy-dark)]" style={borda} inputMode="numeric" value={p.manual[c.k] ?? ''} onChange={(e) => p.onManual({ ...p.manual, [c.k]: e.target.value })} />
            </label>
          ))}
        </div>
      </details>
      <div className="grid gap-3 md:grid-cols-2">
        <Bloco b={p.ciot} desligada={p.desligada} />
        <Bloco b={p.vpo} desligada={p.desligada} />
      </div>
    </div>
  )
}
