import { useMemo, useState, type ReactNode } from 'react'
import { formatMoney } from '@rbr/shared/format'
import { prazoCancelamento, linhasCiotRepom, linhasValeRepom, nomeConfirmacaoValido, previaParaTela, ROTULO_ESTADO, type Falta, type RegistroRepom, type ResolvidoRepom } from '../../lib/repomEmissao'
import type { DadosDemo } from '../../lib/modoDemonstracao'
import { FaixaFixa, Modal } from './CartaoCiot'
import { Cabecalho, ESTILO_CAIXA, TabelaDados } from './PartesDemo'
import { AvisoDeSaldo } from '../repom/PartesRepom'
import { avisoSaldo } from '../../lib/repomManualApi'

// Tela da emissão pela Repom, no mesmo desenho da aba Fiscal da demonstração da efrete: esteira com Vale-pedágio e CIOT,
// fluxo em 4 passos, tabela "o que enviamos e de onde vem" à esquerda e "Ações / Resultado" à direita.
// Só apresenta; quem chama as funções é EmitirRepom. /demo-repom usa esta mesma tela com dados de mentira.
// A trava de verdade fica no servidor (REPOM_API_LIBERADA no Vault).

export type PreviaRepom = { valor: number; motorista: string; placa: string; carreta: string | null; rota: string; eixos: number }
export type PropsBloco = {
  tipo: 'ciot' | 'vpo'
  registro: RegistroRepom | null
  faltas: Falta[]
  /** só CIOT: cadastro na Repom que a tela não consegue conferir; aparece na mesma lista das faltas, sem travar */
  avisos?: string[]
  valor: number | null
  ocupado: string | null
  erro: string | null
  info: string | null
  maximo?: number
  onPrevia: () => Promise<{ previa: PreviaRepom; hash: string } | null>
  onEmitir: (nome: string, hash: string) => Promise<boolean>
  onConsultar: () => void
  onCancelar: (nome: string, motivo?: string) => Promise<boolean>
  /** só CIOT: a viagem já andou, então não cancela; interrompe */
  onInterromper?: (nome: string, motivo: string) => Promise<boolean>
  /** só CIOT: baixa o comprovante pela Repom */
  onComprovante?: () => void
  /** só CIOT: caminho do pagamento desta carga no Financeiro */
  atalhoPagamento?: string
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

function Acoes({ b, desligada, dados, fv }: { b: PropsBloco; desligada: boolean; dados: DadosDemo; fv?: boolean }) {
  const [previa, setPrevia] = useState<{ previa: PreviaRepom; hash: string } | null>(null)
  const [confirmando, setConfirmando] = useState(false)
  const [cancelando, setCancelando] = useState<false | 'cancelar' | 'interromper'>(false)
  const [motivo, setMotivo] = useState('')
  const [nome, setNome] = useState('')
  const [saldoOk, setSaldoOk] = useState(false)
  const [tag, setTag] = useState<string | null>(null)
  const r = b.registro
  const emitido = r?.estado === 'emitido'
  const aguardando = r?.estado === 'enviado'
  const vpo = b.tipo === 'vpo'
  const livre = !b.ocupado
  const semFalta = b.faltas.length === 0
  const adi = dados.frete.adiantamento
  const prazo = emitido ? prazoCancelamento(b.tipo, r?.confirmado_em) : null
  const refazer = r?.estado === 'cancelado' || r?.estado === 'erro'
  // CIOT: o adiantamento sai da conta Frete (9520); vale: o valor do vale sai da conta Vale-pedágio (9501)
  const saldoNec = vpo ? avisoSaldo('9501', previa?.previa.valor) : avisoSaldo('9520', adi)
  const selo = r ? ROTULO_ESTADO[r.estado] : previa ? 'Prévia conferida' : 'Ainda não emitido'
  // fv: dentro da aba Fiscal (classes .fv3 daquela tela, para ficar igual aos outros cartões); fora dela, o desenho da demonstração.
  const bt = fv ? 'btn' : botao
  const btCheio = fv ? 'btn p' : botao
  const btCheioEstilo = fv ? undefined : botaoCheio
  const btEstilo = fv ? undefined : borda
  const larg = fv ? 'full' : 'col-span-2'

  async function conferir() {
    const p = await b.onPrevia()
    if (p) { setPrevia({ ...p, previa: previaParaTela(b.tipo, p.previa, dados) }); if (!vpo) setConfirmando(true) }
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
    <section className={fv ? 'panel' : 'rounded-xl border p-3.5 flex flex-col gap-3 bg-white min-w-0'} style={fv ? { minWidth: 0 } : borda} data-bloco={b.tipo}>
      <div className={fv ? 'head' : 'flex items-center justify-between gap-2 flex-wrap'} style={fv ? { margin: 0 } : undefined}>
        {fv ? <h3>Ações</h3> : <h4 className={tituloSecao}>Ações</h4>}
        {fv ? <span className={`tag ${emitido ? '' : 'g'}`}>{selo}{r?.emTeste ? ' · teste' : ''}</span> : <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-100">{selo}{r?.emTeste ? ' · teste' : ''}</span>}
      </div>
      {!vpo && (
        <dl className={fv ? 'kv' : 'grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs m-0'}>
          <dt className={fv ? undefined : 'text-[color:var(--rbr-muted)]'}>Ambiente</dt><dd className={fv ? undefined : 'm-0 font-semibold'}>{desligada ? 'Trava ligada (sem envio)' : 'Produção'}</dd>
          <dt className={fv ? undefined : 'text-[color:var(--rbr-muted)]'}>Frete</dt><dd className={fv ? undefined : 'm-0 font-semibold tabular-nums'}>{dados.frete.total != null ? formatMoney(dados.frete.total) : '—'}</dd>
          <dt className={fv ? undefined : 'text-[color:var(--rbr-muted)]'}>Pagamentos</dt><dd className={fv ? undefined : 'm-0 font-semibold'}>{adi != null ? '2 parcelas' : '—'}</dd>
        </dl>
      )}
      <div className={fv ? 'acts' : 'grid grid-cols-2 gap-2'}>
        {vpo ? (
          <>
            <button type="button" className={bt} style={btEstilo} disabled={!livre || !semFalta || emitido || aguardando} onClick={() => void conferir()}>{b.ocupado === 'previa' ? 'Conferindo…' : 'Conferir prévia'}</button>
            <button type="button" className={bt} style={btEstilo} disabled={!livre || !b.onTag} onClick={async () => setTag(b.onTag ? await b.onTag() : null)}>Consultar tag</button>
            <button type="button" className={`${btCheio} ${larg}`} style={btCheioEstilo} disabled={!livre || !previa || emitido || aguardando} title={previa ? '' : 'Confira a prévia primeiro.'} onClick={() => { setNome(''); setConfirmando(true) }}>{refazer ? 'Comprar de novo' : 'Comprar vale-pedágio'}</button>
          </>
        ) : (
          <button type="button" className={`${btCheio} ${larg}`} style={btCheioEstilo} disabled={!livre || !semFalta || emitido || aguardando} onClick={() => { setNome(''); void conferir() }}>
            {b.ocupado === 'previa' ? 'Conferindo…' : b.ocupado === 'emitir' ? 'Emitindo…' : semFalta ? (refazer ? 'Emitir CIOT de novo' : 'Emitir CIOT') : `Faltam ${b.faltas.length} ${b.faltas.length === 1 ? 'item' : 'itens'}`}
          </button>
        )}
      </div>

      {fv ? <h3>Resultado</h3> : <h4 className={tituloSecao}>Resultado</h4>}
      <div className={fv ? 'res' : 'flex flex-col gap-2 rounded-lg px-3 py-2.5 text-xs'} style={fv ? { display: 'flex', flexDirection: 'column', gap: 8 } : { background: 'var(--rbr-muted-bg)' }} aria-live="polite">
        {emitido && <span><b>{vpo ? 'IDVPO' : 'CIOT'} {(vpo ? r?.idvpo : r?.ciot) ?? '—'}</b>{r?.valor != null ? ` · ${formatMoney(r.valor)}` : ''}{r?.confirmado_por ? ` · confirmado por ${r.confirmado_por}` : ''}</span>}
        {prazo && <span style={{ color: prazo.vencido ? '#8A5A00' : undefined }}>{prazo.vencido ? `O prazo de ${prazo.horas} h para cancelar já passou (venceu em ${prazo.ate.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}). Para desfazer, fale com a Repom.` : `Dá para cancelar até ${prazo.ate.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })} (${prazo.horas} h). Só vale se o motorista ainda não usou.`}</span>}
        {emitido && vpo && <span className="text-[color:var(--rbr-muted)]" style={fv ? { fontSize: 12 } : undefined}>O PDF do vale-pedágio só sai pelo portal da Repom.</span>}
        {refazer && <span className="text-[color:var(--rbr-muted)]" style={fv ? { fontSize: 12 } : undefined}>Para emitir de novo, confira antes se os dados da carga ainda estão certos: o novo documento sai com o que está na tela agora.</span>}
        {aguardando && <span><b>Aguardando a Repom.</b> Ela recebeu o pedido e ainda está processando; a tela consulta sozinha a cada 20 segundos. Não emita de novo: o botão fica travado. Se passar de 30 minutos, confira no portal e fale com a Repom.</span>}
        {r?.estado === 'erro' && r.erro && <div className="rounded-lg px-3 py-2" style={{ background: '#FBE9E9', color: 'var(--rbr-danger)' }}><b>A Repom recusou.</b> {r.erro}</div>}
        {previa && !emitido && <span>Prévia: <b>{formatMoney(previa.previa.valor)}</b> · {previa.previa.placa}{previa.previa.carreta ? ` + ${previa.previa.carreta}` : ''} · {previa.previa.rota || 'rota informada'}. Falta só comprar.</span>}
        {tag && <span>Tag: {tag}</span>}
        {!r && !previa && !tag && b.faltas.length === 0 && <span className="text-[color:var(--rbr-muted)]">Dados completos{b.valor != null ? ` (${formatMoney(b.valor)})` : ''}{b.maximo ? `; teto da fase de teste ${formatMoney(b.maximo)}` : ''}. {vpo ? 'Comece por Conferir prévia.' : 'O protocolo é gravado antes de ler a resposta; clicar de novo não gera outro CIOT.'}</span>}
        {!r && (b.faltas.length > 0 || (b.avisos?.length ?? 0) > 0) && (
          <ul className="m-0 pl-4" style={{ color: '#8A5A00' }}>
            {b.faltas.map((f) => <li key={f.id}><b>{/^falta/i.test(f.texto) ? '' : 'Falta: '}{f.texto}</b> {f.como}</li>)}
            {(b.avisos ?? []).map((a) => <li key={a}>{a}</li>)}
          </ul>
        )}
        {!r && (b.avisos?.length ?? 0) > 0 && <span className="text-[color:var(--rbr-muted)]" style={fv ? { fontSize: 12 } : undefined}>{b.faltas.length ? 'Os itens com “Falta” travam o botão. Os demais' : 'Estes itens'} só importam se o cadastro ainda não existir na Repom: ela exige motorista, contratado e veículo cadastrados lá antes do contrato e recusa se faltar.</span>}
        {b.info && <div className="rounded-lg px-3 py-2" style={{ background: '#E8F5EC', color: 'var(--rbr-positive)' }} role="status">{b.info}</div>}
        {b.erro && <div className="rounded-lg px-3 py-2" style={desligada ? { background: '#FDF1DC', color: '#8A5A00' } : { background: '#FBE9E9', color: 'var(--rbr-danger)' }} role="alert">{b.erro}</div>}
      </div>
      <div className={fv ? 'acts' : 'grid grid-cols-2 gap-2'}>
        <button type="button" className={bt} style={btEstilo} disabled={!livre || !r} onClick={b.onConsultar}>{b.ocupado === 'consultar' ? 'Consultando…' : 'Consultar na Repom'}</button>
        <button type="button" className={bt} style={btEstilo} disabled={!r} onClick={baixarJson}>Baixar JSON</button>
        {emitido && <button type="button" className={fv ? 'btn red full' : `${botao} col-span-2`} style={fv ? undefined : { borderColor: 'var(--rbr-danger)', color: 'var(--rbr-danger)' }} disabled={!livre} onClick={() => { setNome(''); setMotivo(''); setCancelando('cancelar') }}>{vpo ? 'Cancelar vale' : 'Cancelar CIOT'}</button>}
        {emitido && !vpo && b.onInterromper && <button type="button" className={fv ? 'btn full' : `${botao} col-span-2`} style={fv ? undefined : borda} disabled={!livre} onClick={() => { setNome(''); setMotivo(''); setCancelando('interromper') }}>Interromper viagem</button>}
        {emitido && !vpo && b.atalhoPagamento && <a href={b.atalhoPagamento} className={fv ? 'btn p full' : `${botao} col-span-2`} style={{ textAlign: 'center', textDecoration: 'none' }}>Pagar pela Repom (Financeiro)</a>}
        {emitido && !vpo && b.onComprovante && <button type="button" className={bt} style={btEstilo} disabled={!livre} onClick={b.onComprovante}>{b.ocupado === 'comprovante' ? 'Baixando…' : 'Baixar comprovante'}</button>}
      </div>

      {confirmando && previa && (
        <Modal titulo={`Confirmar ${vpo ? 'compra do vale-pedágio' : 'emissão do CIOT'}`} onFechar={() => setConfirmando(false)}>
          <dl className="text-xs grid grid-cols-[110px_1fr] gap-x-2 gap-y-1 m-0">
            <dt className="text-[color:var(--rbr-muted)]">Valor</dt><dd className="m-0 font-bold">{formatMoney(previa.previa.valor)}</dd>
            <dt className="text-[color:var(--rbr-muted)]">Motorista</dt><dd className="m-0">{previa.previa.motorista || '—'}</dd>
            <dt className="text-[color:var(--rbr-muted)]">Placa(s)</dt><dd className="m-0">{previa.previa.placa}{previa.previa.carreta ? ` + ${previa.previa.carreta}` : ''}</dd>
            <dt className="text-[color:var(--rbr-muted)]">Rota</dt><dd className="m-0">{previa.previa.rota || '—'}</dd>
          </dl>
          {saldoNec && <AvisoDeSaldo aviso={saldoNec} marcado={saldoOk} onMarcar={setSaldoOk} />}
          <div className="text-[11px]" style={{ color: '#8A5A00' }}>Isto gera um documento real na Repom e movimenta saldo. Digite seu nome para confirmar.</div>
 {b.erro && <div className="rounded-lg px-3 py-2 text-xs" style={{ background: '#FBE9E9', color: 'var(--rbr-danger)' }} role="alert">{b.erro}</div>}
          <input aria-label="Seu nome para confirmar" className="border rounded-lg px-3 py-2 text-sm" style={borda} placeholder="Seu nome completo" value={nome} onChange={(e) => setNome(e.target.value)} />
          <div className="flex gap-2 justify-end">
            <button type="button" className={botao} style={borda} onClick={() => setConfirmando(false)}>Voltar</button>
            <button type="button" className={botao} style={botaoCheio} disabled={!nomeConfirmacaoValido(nome) || !livre || (!!saldoNec && !saldoOk)} onClick={() => void confirmar()}>{b.ocupado === 'emitir' ? 'Emitindo…' : 'Confirmar e emitir'}</button>
          </div>
        </Modal>
      )}
      {cancelando && (
        <Modal titulo={cancelando === 'interromper' ? 'Interromper a viagem do CIOT' : vpo ? 'Cancelar vale-pedágio' : 'Cancelar CIOT'} onFechar={() => setCancelando(false)}>
          <div className="text-xs">{cancelando === 'interromper' ? 'Use quando o motorista já saiu e a viagem não vai terminar. ' : ''}Digite seu nome para registrar quem {cancelando === 'interromper' ? 'interrompeu' : 'cancelou'}.</div>
 {b.erro && <div className="rounded-lg px-3 py-2 text-xs" style={{ background: '#FBE9E9', color: 'var(--rbr-danger)' }} role="alert">{b.erro}</div>}
          <input aria-label="Seu nome para cancelar" className="border rounded-lg px-3 py-2 text-sm" style={borda} value={nome} onChange={(e) => setNome(e.target.value)} />
          {!vpo && <input aria-label="Motivo" className="border rounded-lg px-3 py-2 text-sm" style={borda} placeholder="Motivo (obrigatório)" value={motivo} onChange={(e) => setMotivo(e.target.value)} />}
          <div className="flex gap-2 justify-end">
            <button type="button" className={botao} style={borda} onClick={() => setCancelando(false)}>Voltar</button>
            <button type="button" className={botao} style={{ background: 'var(--rbr-danger)', color: '#fff' }} disabled={!nomeConfirmacaoValido(nome) || !livre || (!vpo && motivo.trim().length < 5)} onClick={async () => { const ok = cancelando === 'interromper' && b.onInterromper ? await b.onInterromper(nome.trim(), motivo.trim()) : await b.onCancelar(nome.trim(), vpo ? undefined : motivo.trim()); if (ok) setCancelando(false) }}>{b.ocupado === 'cancelar' ? 'Enviando…' : cancelando === 'interromper' ? 'Interromper na Repom' : 'Cancelar na Repom'}</button>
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
  const corpo = (
      <div className={p.so ? 'grid' : 'grid gap-4 min-[900px]:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] items-stretch'} data-aba={aba}>
        {p.so ? (
          <section className="panel" style={{ minWidth: 0 }}>
            <h3>O que enviamos e de onde vem</h3>
            <div style={{ overflowX: 'auto' }}><table>
              <thead><tr><th>Dado enviado</th><th>Valor nesta operação</th><th className="hidden md:table-cell" style={{ textAlign: 'right' }}>De onde vem</th></tr></thead>
              <tbody>{(aba === 'vpo' ? linhasVpo : linhasCiot).map((l) => (
                <tr key={l.dado}><td><b>{l.dado}</b></td><td style={l.valor === 'não informado' ? { color: 'var(--mudo)', fontStyle: 'italic' } : undefined}>{l.valor}<span className="et block w-fit md:hidden mt-1">{l.origem}</span></td><td className="o hidden md:table-cell"><span className="et">{l.origem}</span></td></tr>
              ))}</tbody>
            </table></div>
            <div className="prazo" style={{ marginTop: 'auto', borderTop: '1px solid var(--linha)', paddingTop: 10 }}>Tudo é puxado sozinho da operação, dos cadastros e da consulta de rota da Repom. Nada é digitado aqui.</div>
          </section>
        ) : (
          <section className="rounded-xl border p-3.5 flex flex-col gap-3 bg-white min-w-0" style={borda}>
            <h4 className={tituloSecao}>O que enviamos e de onde vem</h4>
            <TabelaDados linhas={aba === 'vpo' ? linhasVpo : linhasCiot} />
            <div className="text-[11px] text-[color:var(--rbr-muted)] mt-auto border-t pt-2.5" style={borda}>Tudo é puxado sozinho da operação, dos cadastros e da consulta de rota da Repom. Nada é digitado aqui.</div>
          </section>
        )}
        {/* Os dois ficam montados e só um aparece: trocar entre vale e CIOT não perde a prévia conferida nem o nome digitado. */}
        {(['vpo', 'ciot'] as const).map((t) => (
          <div key={t} style={{ display: aba === t ? 'contents' : 'none' }}><Acoes b={t === 'vpo' ? p.vpo : p.ciot} desligada={p.desligada} dados={p.dados} fv={!!p.so} /></div>
        ))}
      </div>
  )
  if (p.so) {
    return (
      <div className="flex flex-col gap-3" data-cartao="repom">
        <div className={p.desligada ? 'res' : 'res okk'} style={p.desligada ? { background: '#fff6e5', color: '#7a5200' } : undefined} role="status">
          {p.desligada ? <><b style={{ color: 'inherit' }}>Emissão pela Repom ainda desligada.</b> Os dados já estão prontos para conferir. Até ligar, emita no portal da Repom e lance o número logo abaixo.</> : <><b>Repom ligada.</b> {aba === 'vpo' ? 'O vale sai da conta de vale-pedágio (9501).' : 'O contrato sai da conta de frete (9520).'} O número volta sozinho para esta tela.</>}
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
