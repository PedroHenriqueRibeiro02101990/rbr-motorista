import { useMemo, useState, type ReactNode } from 'react'
import { formatMoney } from '@rbr/shared/format'
import { linhasCiotRepom, linhasValeRepom, nomeConfirmacaoValido, ROTULO_ESTADO, type Falta, type RegistroRepom, type ResolvidoRepom } from '../../lib/repomEmissao'
import type { DadosDemo } from '../../lib/modoDemonstracao'
import { FaixaFixa, Modal } from './CartaoCiot'
import { Cabecalho, ESTILO_CAIXA, TabelaDados } from './PartesDemo'

// Tela da emissão pela Repom, no mesmo desenho da aba Fiscal da demonstração da efrete: esteira com Vale-pedágio e CIOT,
// fluxo em 4 passos, tabela "o que enviamos e de onde vem" à esquerda e "Ações / Resultado" à direita.
// Só apresenta; quem chama as funções é EmitirRepom. /demo-repom usa esta mesma tela com dados de mentira.
// A trava de verdade fica no servidor (REPOM_API_LIBERADA no Vault).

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
  onTag?: () => Promise<string | null>
}
export type PropsPainelRepom = {
  dados: DadosDemo
  desligada: boolean
  ambiente: string | null
  demo?: boolean
  /** só um dos dois documentos, sem esteira e sem cabeçalho: a aba Fiscal já tem os dela */
  so?: 'vpo' | 'ciot'
  resolvido: ResolvidoRepom
  extra?: { tipoCarga?: string | null; cte?: string | null }
  ciot: PropsBloco
  vpo: PropsBloco
  pagamentos?: ReactNode
}

const borda = { borderColor: 'var(--rbr-border, #e5e7eb)' }
const botao = 'text-xs font-bold px-3.5 py-2 rounded-lg border disabled:opacity-50 disabled:cursor-not-allowed bg-white'
const botaoCheio = { background: 'var(--rbr-navy)', color: '#fff', borderColor: 'var(--rbr-navy)' }
const tituloSecao = 'text-[13px] font-extrabold uppercase tracking-wide text-[color:var(--tinta)] m-0'

function estadoCaixa(r: RegistroRepom | null): 'a_emitir' | 'processando' | 'emitido' | 'cancelado' {
  if (!r) return 'a_emitir'
  return r.estado === 'emitido' ? 'emitido' : r.estado === 'cancelado' ? 'cancelado' : r.estado === 'enviado' ? 'processando' : 'a_emitir'
}
const TEXTO_CAIXA = { a_emitir: 'A emitir', processando: 'Processando na Repom', emitido: 'Emitido', cancelado: 'Cancelado' } as const

function Acoes({ b, desligada, dados }: { b: PropsBloco; desligada: boolean; dados: DadosDemo }) {
  const [previa, setPrevia] = useState<{ previa: PreviaRepom; hash: string } | null>(null)
  const [confirmando, setConfirmando] = useState(false)
  const [cancelando, setCancelando] = useState(false)
  const [nome, setNome] = useState('')
  const [tag, setTag] = useState<string | null>(null)
  const r = b.registro
  const emitido = r?.estado === 'emitido'
  const aguardando = r?.estado === 'enviado'
  const vpo = b.tipo === 'vpo'
  const livre = !b.ocupado
  const semFalta = b.faltas.length === 0
  const adi = dados.frete.adiantamento
  const selo = r ? ROTULO_ESTADO[r.estado] : previa ? 'Prévia conferida' : 'Ainda não emitido'

  async function conferir() {
    const p = await b.onPrevia()
    if (p) { setPrevia(p); if (!vpo) setConfirmando(true) }
  }
  async function confirmar() {
    if (!previa) return
    if (await b.onEmitir(nome.trim(), previa.hash)) { setConfirmando(false); setPrevia(null) }
  }
  function baixarJson() {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ registro: r }, null, 2)], { type: 'application/json' }))
    const a = document.createElement('a'); a.href = url; a.download = `repom-${b.tipo}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }

  return (
    <section className="rounded-xl border p-3.5 flex flex-col gap-3 bg-white min-w-0" style={borda} data-bloco={b.tipo}>
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h4 className={tituloSecao}>Ações</h4>
        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-100">{selo}{r?.emTeste ? ' · teste' : ''}</span>
      </div>
      {!vpo && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs m-0">
          <dt className="text-[color:var(--rbr-muted)]">Ambiente</dt><dd className="m-0 font-semibold">{desligada ? 'Trava ligada (sem envio)' : 'Produção'}</dd>
          <dt className="text-[color:var(--rbr-muted)]">Frete</dt><dd className="m-0 font-semibold tabular-nums">{dados.frete.total != null ? formatMoney(dados.frete.total) : '—'}</dd>
          <dt className="text-[color:var(--rbr-muted)]">Pagamentos</dt><dd className="m-0 font-semibold">{adi != null ? '2 parcelas' : '—'}</dd>
        </dl>
      )}
      <div className="grid grid-cols-2 gap-2">
        {vpo ? (
          <>
            <button type="button" className={botao} style={borda} disabled={!livre || !semFalta || emitido || aguardando} onClick={() => void conferir()}>{b.ocupado === 'previa' ? 'Conferindo…' : 'Conferir prévia'}</button>
            <button type="button" className={botao} style={borda} disabled={!livre || !b.onTag} onClick={async () => setTag(b.onTag ? await b.onTag() : null)}>Consultar tag</button>
            <button type="button" className={`${botao} col-span-2`} style={botaoCheio} disabled={!livre || !previa || emitido || aguardando} title={previa ? '' : 'Confira a prévia primeiro.'} onClick={() => { setNome(''); setConfirmando(true) }}>Comprar vale-pedágio</button>
          </>
        ) : (
          <button type="button" className={`${botao} col-span-2`} style={botaoCheio} disabled={!livre || !semFalta || emitido || aguardando} onClick={() => { setNome(''); void conferir() }}>
            {b.ocupado === 'previa' ? 'Conferindo…' : b.ocupado === 'emitir' ? 'Emitindo…' : semFalta ? 'Emitir CIOT' : `Faltam ${b.faltas.length} ${b.faltas.length === 1 ? 'item' : 'itens'}`}
          </button>
        )}
      </div>

      <h4 className={tituloSecao}>Resultado</h4>
      <div className="flex flex-col gap-2 rounded-lg px-3 py-2.5 text-xs" style={{ background: 'var(--rbr-muted-bg)' }} aria-live="polite">
        {emitido && <span><b>{vpo ? 'IDVPO' : 'CIOT'} {(vpo ? r?.idvpo : r?.ciot) ?? '—'}</b>{r?.valor != null ? ` · ${formatMoney(r.valor)}` : ''}{r?.confirmado_por ? ` · confirmado por ${r.confirmado_por}` : ''}</span>}
        {aguardando && <span>A Repom recebeu o pedido e ainda está processando. Use “Consultar”: nada é reenviado sozinho.</span>}
        {r?.estado === 'erro' && r.erro && <div className="rounded-lg px-3 py-2" style={{ background: '#FBE9E9', color: 'var(--rbr-danger)' }}><b>A Repom recusou.</b> {r.erro}</div>}
        {previa && !emitido && <span>Prévia: <b>{formatMoney(previa.previa.valor)}</b> · {previa.previa.placa}{previa.previa.carreta ? ` + ${previa.previa.carreta}` : ''} · {previa.previa.rota || 'rota informada'}. Falta só comprar.</span>}
        {tag && <span>Tag: {tag}</span>}
        {!r && !previa && !tag && b.faltas.length === 0 && <span className="text-[color:var(--rbr-muted)]">Dados completos{b.valor != null ? ` (${formatMoney(b.valor)})` : ''}{b.maximo ? `; teto da fase de teste ${formatMoney(b.maximo)}` : ''}. {vpo ? 'Comece por Conferir prévia.' : 'O protocolo é gravado antes de ler a resposta; clicar de novo não gera outro CIOT.'}</span>}
        {!r && b.faltas.length > 0 && <ul className="m-0 pl-4" style={{ color: '#8A5A00' }}>{b.faltas.map((f) => <li key={f.id}><b>{/^falta/i.test(f.texto) ? '' : 'Falta: '}{f.texto}</b> {f.como}</li>)}</ul>}
        {b.info && <div className="rounded-lg px-3 py-2" style={{ background: '#E8F5EC', color: 'var(--rbr-positive)' }} role="status">{b.info}</div>}
        {b.erro && <div className="rounded-lg px-3 py-2" style={desligada ? { background: '#FDF1DC', color: '#8A5A00' } : { background: '#FBE9E9', color: 'var(--rbr-danger)' }} role="alert">{b.erro}</div>}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={botao} style={borda} disabled={!livre || !r} onClick={b.onConsultar}>{b.ocupado === 'consultar' ? 'Consultando…' : 'Consultar na Repom'}</button>
        <button type="button" className={botao} style={borda} disabled={!r} onClick={baixarJson}>Baixar dados (arquivo técnico)</button>
        {emitido && <button type="button" className={`${botao} col-span-2`} style={{ borderColor: 'var(--rbr-danger)', color: 'var(--rbr-danger)' }} disabled={!livre} onClick={() => { setNome(''); setCancelando(true) }}>{vpo ? 'Cancelar vale' : 'Cancelar CIOT'}</button>}
      </div>

      {confirmando && previa && (
        <Modal titulo={`Confirmar ${vpo ? 'compra do vale-pedágio' : 'emissão do CIOT'}`} onFechar={() => setConfirmando(false)}>
          <dl className="text-xs grid grid-cols-[110px_1fr] gap-x-2 gap-y-1 m-0">
            <dt className="text-[color:var(--rbr-muted)]">Valor</dt><dd className="m-0 font-bold">{formatMoney(previa.previa.valor)}</dd>
            <dt className="text-[color:var(--rbr-muted)]">Motorista</dt><dd className="m-0">{previa.previa.motorista || '—'}</dd>
            <dt className="text-[color:var(--rbr-muted)]">Placa(s)</dt><dd className="m-0">{previa.previa.placa}{previa.previa.carreta ? ` + ${previa.previa.carreta}` : ''}</dd>
            <dt className="text-[color:var(--rbr-muted)]">Rota</dt><dd className="m-0">{previa.previa.rota || '—'}</dd>
          </dl>
          <div className="text-[11px]" style={{ color: '#8A5A00' }}>Isto gera um documento real na Repom e movimenta saldo. Digite seu nome para confirmar.</div>
          <input aria-label="Seu nome para confirmar" className="border rounded-lg px-3 py-2 text-sm" style={borda} placeholder="Seu nome completo" value={nome} onChange={(e) => setNome(e.target.value)} />
          <div className="flex gap-2 justify-end">
            <button type="button" className={botao} style={borda} onClick={() => setConfirmando(false)}>Voltar</button>
            <button type="button" className={botao} style={botaoCheio} disabled={!nomeConfirmacaoValido(nome) || !livre} onClick={() => void confirmar()}>{b.ocupado === 'emitir' ? 'Emitindo…' : 'Confirmar e emitir'}</button>
          </div>
        </Modal>
      )}
      {cancelando && (
        <Modal titulo={vpo ? 'Cancelar vale-pedágio' : 'Cancelar CIOT'} onFechar={() => setCancelando(false)}>
          <div className="text-xs">Digite seu nome para registrar quem cancelou.</div>
          <input aria-label="Seu nome para cancelar" className="border rounded-lg px-3 py-2 text-sm" style={borda} value={nome} onChange={(e) => setNome(e.target.value)} />
          <div className="flex gap-2 justify-end">
            <button type="button" className={botao} style={borda} onClick={() => setCancelando(false)}>Voltar</button>
            <button type="button" className={botao} style={{ background: 'var(--rbr-danger)', color: '#fff' }} disabled={!nomeConfirmacaoValido(nome) || !livre} onClick={async () => { if (await b.onCancelar(nome.trim())) setCancelando(false) }}>Cancelar na Repom</button>
          </div>
        </Modal>
      )}
    </section>
  )
}

export default function PainelRepom(p: PropsPainelRepom) {
  const [abaLocal, setAba] = useState<'vpo' | 'ciot'>('vpo')
  const aba = p.so ?? abaLocal
  const linhasVpo = useMemo(() => linhasValeRepom(p.dados, p.resolvido, p.vpo.valor), [p.dados, p.resolvido, p.vpo.valor])
  const linhasCiot = useMemo(() => linhasCiotRepom(p.dados, p.resolvido, p.extra), [p.dados, p.resolvido, p.extra])
  const concluidos = [p.vpo.registro, p.ciot.registro].filter((r) => r?.estado === 'emitido').length
  const caixas = [
    { id: 'cte', rotulo: 'CT-e', estado: 'fora' as const, texto: 'Em outra etapa' },
    { id: 'averbacao', rotulo: 'Averbação do CT-e', estado: 'fora' as const, texto: 'Em outra etapa' },
    { id: 'vpo', rotulo: 'Vale-pedágio (VPO)', estado: estadoCaixa(p.vpo.registro), texto: TEXTO_CAIXA[estadoCaixa(p.vpo.registro)] },
    { id: 'ciot', rotulo: 'CIOT', estado: estadoCaixa(p.ciot.registro), texto: TEXTO_CAIXA[estadoCaixa(p.ciot.registro)] },
    { id: 'mdfe', rotulo: 'MDF-e', estado: 'fora' as const, texto: 'Em outra etapa' },
  ]
  const rota = p.dados.rota.origem && p.dados.rota.destino ? `${p.dados.rota.origem} → ${p.dados.rota.destino}` : 'rota não informada'
  const veic = p.dados.veiculos.length ? p.dados.veiculos.map((v) => v.placa).join(' + ') : 'veículos não informados'
  const bloco = aba === 'vpo' ? p.vpo : p.ciot
  const corpo = (
      <div className="grid gap-4 min-[900px]:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] items-stretch" data-aba={aba}>
        <section className="rounded-xl border p-3.5 flex flex-col gap-3 bg-white min-w-0" style={borda}>
          <h4 className={tituloSecao}>O que enviamos e de onde vem</h4>
          <TabelaDados linhas={aba === 'vpo' ? linhasVpo : linhasCiot} />
          <div className="text-[11px] text-[color:var(--rbr-muted)] mt-auto border-t pt-2.5" style={borda}>Tudo é puxado sozinho da operação, dos cadastros e da consulta de rota da Repom. Nada é digitado aqui.</div>
        </section>
        <Acoes key={aba} b={bloco} desligada={p.desligada} dados={p.dados} />
      </div>
  )
  if (p.so) {
    return (
      <div className="flex flex-col gap-3 text-[13px]" data-cartao="repom">
        <div className="rounded-xl px-3.5 py-2.5 text-[13px]" style={p.desligada ? { background: '#fff6e5', color: '#7a5200' } : { background: '#e3f3ea', color: '#1a6b3c' }} role="status">
          {p.desligada ? <><b>Emissão pela Repom ainda desligada.</b> Os dados já estão prontos para conferir. Até ligar, emita no portal da Repom e lance o número logo abaixo.</> : <><b>Repom ligada.</b> {aba === 'vpo' ? 'O vale sai da conta de vale-pedágio (9501).' : 'O contrato sai da conta de frete (9520).'} O número volta sozinho para esta tela.</>}
        </div>
        {corpo}
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-3 text-[13px]" data-cartao="repom">
      {p.demo ? <FaixaFixa texto="DEMONSTRAÇÃO: dados fictícios, nada é enviado à Repom" /> : (
        <div className="rounded-lg px-3 py-2 text-xs font-bold text-center" style={p.desligada ? { background: '#8A5A00', color: '#fff' } : { background: '#E8F5EC', color: 'var(--rbr-positive)' }} role="status">
          {p.desligada ? 'REPOM: integração desligada (trava de segurança). Nada é enviado.' : `REPOM: integração ligada${p.ambiente ? ` · ${p.ambiente}` : ''}`}
        </div>
      )}
      <div>
        <div className="text-[15px] font-extrabold text-[color:var(--rbr-navy-dark)]">Emitir pela Repom: Vale-pedágio (conta 9501) e CIOT (conta 9520)</div>
        <div className="text-xs text-[color:var(--rbr-muted)]">{rota} · {veic} · frete {p.dados.frete.total != null ? formatMoney(p.dados.frete.total) : 'não informado'}</div>
      </div>
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="text-[11px] font-bold uppercase tracking-wide text-[color:var(--rbr-muted)]">Esteira fiscal</div>
        <div className="text-xs font-bold">{concluidos} de 2 concluídas</div>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2" role="tablist" aria-label="Esteira fiscal">
        {caixas.map((c) => {
          const e = ESTILO_CAIXA[c.estado]
          const conteudo = (<><span className="text-xs font-bold" style={{ color: e.titulo }}>{c.rotulo}</span><span className="text-[11px] font-semibold" style={{ color: e.texto }}>{e.marca}{c.texto}</span></>)
          if (c.id !== 'vpo' && c.id !== 'ciot') return <div key={c.id} className="rounded-lg px-2.5 py-2 flex flex-col gap-0.5 min-w-0" style={e.caixa}>{conteudo}</div>
          const sel = aba === c.id
          return <button key={c.id} type="button" role="tab" aria-selected={sel} onClick={() => setAba(c.id as 'vpo' | 'ciot')} className={`rounded-lg px-2.5 py-2 flex flex-col gap-0.5 min-w-0 text-left border-2 cursor-pointer ${sel ? 'border-[#1E2761]' : 'border-[#e5e7eb] hover:border-[#1E2761]'}`} style={{ background: e.caixa.background }}>{conteudo}</button>
        })}
      </div>
      <Cabecalho titulo={aba === 'vpo' ? '1. Vale-pedágio (Repom)' : '2. CIOT (Repom)'} fluxo="à Repom" selo={p.desligada ? 'Trava ligada' : 'Produção'} aviso={p.desligada} />
      {corpo}
    </div>
  )
}
