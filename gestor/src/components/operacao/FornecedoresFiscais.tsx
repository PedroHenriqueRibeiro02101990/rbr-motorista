import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { carregarDetalhe, type DetalheOperacao } from '../../lib/operacaoDetalhe'
import { ciotAplicavel, vpoAplicavel } from '../../lib/etapasOperacao'
import { supabase } from '@rbr/shared/supabaseClient'
import { Aviso, Botao, Card, Carregando, inputClass, inputStyle } from '../financeiro/ui'
import { brl } from '../../lib/financeiro'
import {
  CONTROLE_SALDO_9520_CONFIGURADO, anexarComprovante, carregarFornecedores, dadosContratoDe, dadosValeDe, definirPadrao, erroSimples, escolherFornecedor, lerStatusRepom,
  registrarManual, repomFrete, repomVpo, type EstadoFornecedores, type StatusRepom, type TipoFornecimento,
} from '../../lib/fornecedoresFiscais'
import {
  aguardarContrato, ehRepom, fornecedoresDoTipo, habilitarCiot, habilitarMdfe, habilitarVpo, montarContrato, montarPedidoVale, podeCancelarCiot, validarRegistroManual, type EstadoFiscal,
} from '../../../../supabase/functions/_shared/fornecedorFiscal.ts'
import { ConfirmarEmissaoRepom, CancelarComContagem, type DadosEmissaoRepom, type ConfirmacaoEmissao } from './ConfirmarEmissaoRepom'

// Fornecedores fiscais da operação: o Fiscal escolhe, POR OPERAÇÃO, quem emite o VPO e quem emite o CIOT e o pagamento do frete.
// efrete e NSPEDAGIO seguem nos cartões já homologados (passados em `legado`); a Repom entra ao lado, com os mesmos botões e a mesma ordem
// CT-e, VPO, CIOT, MDF-e. Em produção a emissão pelo ERP só funciona com o interruptor ligado; sem ele vale o registro manual (portal).

const TIPOS: { tipo: TipoFornecimento; rotulo: string }[] = [
  { tipo: 'vpo', rotulo: 'Vale-pedágio (VPO)' },
  { tipo: 'ciot_frete', rotulo: 'CIOT e pagamento do frete' },
]
const CARGAS_ANTT: [number, string][] = [[1, 'Granel sólido'], [2, 'Granel líquido'], [3, 'Frigorificada'], [4, 'Conteinerizada'], [5, 'Carga geral'], [6, 'Neogranel'], [7, 'Perigosa (granel sólido)'], [8, 'Perigosa (granel líquido)']]

interface RegistroRepom { estado: string; codigo_viagem: string | null; idvpo: string | null; valor: number | null; codigo_contrato: string | null; ciot: string | null; confirmado_em: string | null; atualizado_em: string | null; erro: string | null }

function Faixa({ s }: { s: StatusRepom | null }) {
  if (!s) return <Aviso tipo="info">Não consegui ler o estado da integração Repom. Use o registro manual se precisar.</Aviso>
  if (s.ambiente === 'qa') return <Aviso tipo="atencao">Ambiente de teste (QA): o que for emitido aqui é de teste e não vale na estrada.</Aviso>
  if (!s.producaoLiberada) return <Aviso tipo="atencao">Emissão pelo ERP desligada: emita no portal da Repom e registre aqui (formulário abaixo).</Aviso>
  return <Aviso tipo="erro">PRODUÇÃO: a emissão pelo ERP está ligada e usa dinheiro real. Limite de 1 vale e 1 contrato por dia no início.</Aviso>
}

export default function FornecedoresFiscais({ operacaoId, onMudou, legado }: { operacaoId: string; onMudou?: () => void; legado?: { vpo?: ReactNode; ciot?: ReactNode } }) {
  const [est, setEst] = useState<EstadoFornecedores | null>(null)
  const [d, setD] = useState<DetalheOperacao | null>(null)
  const [status, setStatus] = useState<StatusRepom | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [reg, setReg] = useState<Record<'vpo' | 'ciot', RegistroRepom | null>>({ vpo: null, ciot: null })

  const recarregar = useCallback(async () => {
    try {
      const [e, det, st] = await Promise.all([carregarFornecedores(operacaoId), carregarDetalhe(operacaoId), lerStatusRepom()])
      setEst(e); setD(det); setStatus(st)
      const amb = st?.ambiente ?? 'qa'
      const { data } = await supabase.from('repom_operacoes').select('tipo, estado, codigo_viagem, idvpo, valor, codigo_contrato, ciot, confirmado_em, atualizado_em, erro').eq('operacao_id', operacaoId).eq('ambiente', amb)
      const por = (t: string) => ((data ?? []) as unknown as (RegistroRepom & { tipo: string })[]).find((x) => x.tipo === t) ?? null
      setReg({ vpo: por('vpo'), ciot: por('ciot') })
    } catch {
      setErro('Não consegui carregar os fornecedores desta operação.')
    }
  }, [operacaoId])
  useEffect(() => { void recarregar() }, [recarregar])

  if (!est || !d) return erro ? <Aviso tipo="erro">{erro}</Aviso> : <Carregando />

  const ligada = !!status && status.apiLiberada && (status.ambiente === 'qa' || status.producaoLiberada)
  const efVpo = est.efetivo.vpo
  const efCiot = est.efetivo.ciot_frete
  const cte = d.documentos.find((x) => x.tipo === 'cte')
  const fiscal: EstadoFiscal = { cteOk: cte?.status === 'emitido', vpoAplicavel: vpoAplicavel(d), vpoOk: !!d.ciotVpo?.vpo_idvpo, ciotAplicavel: ciotAplicavel(d), ciotOk: !!d.ciotVpo?.ciot && d.ciotVpo.ciot_status !== 'cancelado' }
  const mdfe = habilitarMdfe(fiscal, { idvpo: d.ciotVpo?.vpo_idvpo, ciot: d.ciotVpo?.ciot })

  async function trocar(tipo: TipoFornecimento, id: string) {
    const r = await escolherFornecedor(operacaoId, tipo, id)
    if (!r.ok) setErro(r.erro)
    else { setErro(null); await recarregar(); onMudou?.() }
  }
  async function trocarPadrao(tipo: TipoFornecimento, id: string) {
    const r = await definirPadrao(tipo, id)
    if (!r.ok) setErro(r.erro)
    else await recarregar()
  }

  return (
    <Card titulo="Fornecedores fiscais (VPO e CIOT)">
      <div className="flex flex-col gap-3">
        <Faixa s={status} />
        {erro && <Aviso tipo="erro" onFechar={() => setErro(null)}>{erro}</Aviso>}

        {TIPOS.map(({ tipo, rotulo }) => {
          const opcoes = fornecedoresDoTipo(est.fornecedores, tipo)
          const atual = est.efetivo[tipo]
          return (
            <div key={tipo} className="flex items-end gap-3 flex-wrap">
              <label className="flex flex-col gap-1 text-[11px] font-bold uppercase" style={{ color: 'var(--rbr-muted)' }}>
                {rotulo}
                <select className={`${inputClass} w-64`} style={inputStyle} value={atual?.id ?? ''} onChange={(e) => void trocar(tipo, e.target.value)}>
                  {!atual && <option value="">Escolha o fornecedor</option>}
                  {opcoes.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-[11px] font-bold uppercase" style={{ color: 'var(--rbr-muted)' }}>
                Padrão para operações novas
                <select className={`${inputClass} w-56`} style={inputStyle} value={est.padrao[tipo] ?? ''} onChange={(e) => void trocarPadrao(tipo, e.target.value)}>
                  <option value="">sem padrão</option>
                  {opcoes.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
                </select>
              </label>
              {est.emitidoPor[tipo] && <span className="text-[11px]" style={{ color: 'var(--rbr-muted)' }}>Já emitido por {est.emitidoPor[tipo]}: para trocar, cancele antes.</span>}
            </div>
          )
        })}

        {/* VPO */}
        {(!efVpo || !ehRepom(efVpo.adaptador)) && (legado?.vpo ?? (efVpo ? <div className="text-xs" style={{ color: 'var(--rbr-muted)' }}>{efVpo.nome} segue o fluxo atual desta operação.</div> : null))}
        {efVpo && ehRepom(efVpo.adaptador) && <BlocoVpo d={d} reg={reg.vpo} ligada={ligada} status={status} hab={habilitarVpo(fiscal)} recarregar={async () => { await recarregar(); onMudou?.() }} />}

        {/* CIOT e pagamento */}
        {(!efCiot || !ehRepom(efCiot.adaptador)) && (legado?.ciot ?? (efCiot ? <div className="text-xs" style={{ color: 'var(--rbr-muted)' }}>{efCiot.nome} segue o fluxo atual desta operação.</div> : null))}
        {efCiot && ehRepom(efCiot.adaptador) && <BlocoCiot d={d} reg={reg.ciot} ligada={ligada} status={status} hab={habilitarCiot(fiscal)} recarregar={async () => { await recarregar(); onMudou?.() }} />}
        {efCiot && ehRepom(efCiot.adaptador) && <BlocoPagamento operacaoId={operacaoId} onMudou={async () => { await recarregar(); onMudou?.() }} />}

        {(efVpo && ehRepom(efVpo.adaptador)) || (efCiot && ehRepom(efCiot.adaptador)) ? (
          <details open={status?.ambiente === 'prd' && !status.producaoLiberada} className="border rounded-xl" style={{ borderColor: 'var(--rbr-border)' }}>
            <summary className="cursor-pointer px-3 py-2 text-xs font-extrabold">Registrar o que foi emitido no portal da Repom</summary>
            <RegistroManual operacaoId={operacaoId} onMudou={async () => { await recarregar(); onMudou?.() }} />
          </details>
        ) : null}

        <div className="text-xs font-bold" style={{ color: mdfe.habilitado ? 'var(--rbr-positive)' : '#8A5A00' }}>
          MDF-e: {mdfe.habilitado ? 'IDVPO e CIOT gravados, pode emitir.' : mdfe.motivo}
        </div>
      </div>
    </Card>
  )
}

// ---------------- VPO pela Repom (conta 9501) ----------------
function BlocoVpo({ d, reg, ligada, status, hab, recarregar }: { d: DetalheOperacao; reg: RegistroRepom | null; ligada: boolean; status: StatusRepom | null; hab: ReturnType<typeof habilitarVpo>; recarregar: () => Promise<void> }) {
  const [roteiro, setRoteiro] = useState('')
  const [percurso, setPercurso] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [msg, setMsg] = useState<{ tipo: 'erro' | 'ok' | 'info' | 'atencao'; texto: string } | null>(null)
  const [tag, setTag] = useState<string | null>(null)
  const [modal, setModal] = useState<{ dados: DadosEmissaoRepom; pedido: Record<string, unknown>; hash: string; valor: number; rota: string; aviso: string | null } | null>(null)
  const [nomeCancel, setNomeCancel] = useState('')
  const valor = Number(d.cotacao?.pedagio ?? 0)
  const emitido = reg?.estado === 'emitido'
  const dadosVale = useMemo(() => dadosValeDe(d, roteiro && percurso ? { roteiroCodigo: Number(roteiro), percursoCodigo: Number(percurso) } : null, 'RBR'), [d, roteiro, percurso])
  const montado = useMemo(() => montarPedidoVale(dadosVale), [dadosVale])

  async function consultarTag() {
    if (!d.veiculo?.placa) return setMsg({ tipo: 'erro', texto: 'A operação não tem placa do cavalo.' })
    setOcupado(true)
    const r = await repomVpo('tag', d.operacao.id, { placa: d.veiculo.placa })
    setOcupado(false)
    if (!r.ok) return setMsg({ tipo: 'erro', texto: erroSimples(r) })
    const tags = (r.corpo.tags ?? []) as { nomeTag: string; apto: boolean; codigoStatusTag: number }[]
    const apta = tags.find((t) => t.apto && t.codigoStatusTag === 1)
    setTag(apta?.nomeTag ?? null)
    setMsg(apta ? { tipo: 'ok', texto: `TAG apta: ${apta.nomeTag}.` } : { tipo: 'erro', texto: 'Nenhuma TAG ativa e apta para esta placa. Não emita.' })
  }

  async function preparar() {
    if (!montado.pedido) return setMsg({ tipo: 'erro', texto: `Falta: ${montado.faltam.join(', ')}.` })
    setOcupado(true)
    const rota = `Roteiro ${roteiro} / percurso ${percurso}`
    const r = await repomVpo('previa', d.operacao.id, { pedido: montado.pedido, valor, rota_descricao: rota })
    setOcupado(false)
    if (!r.ok) return setMsg({ tipo: 'erro', texto: erroSimples(r) })
    setModal({ dados: { operacao: `#${d.operacao.sequencia}`, placa: d.veiculo?.placa ?? '', tag, valor, conta: '9501', emTeste: status?.ambiente !== 'prd' }, pedido: montado.pedido, hash: String(r.corpo.previa_hash), valor, rota, aviso: null })
  }

  async function emitir(c: ConfirmacaoEmissao) {
    if (!modal) return
    setOcupado(true)
    const r = await repomVpo('emitir', d.operacao.id, { pedido: modal.pedido, valor: modal.valor, rota_descricao: modal.rota, confirmacao: { ...c, previa_hash: modal.hash } })
    setOcupado(false)
    if (r.status === 409 && r.corpo.precisaConfirmarSaldo) return setModal({ ...modal, aviso: String(r.corpo.erro), dados: { ...modal.dados, precisaConfirmarSaldo: String(r.corpo.erro) } })
    setModal(null)
    if (!r.ok) return setMsg({ tipo: 'erro', texto: erroSimples(r) })
    setMsg({ tipo: 'ok', texto: 'Vale-pedágio emitido.' })
    await recarregar()
  }

  async function cancelar() {
    if (nomeCancel.trim().length < 3) return setMsg({ tipo: 'erro', texto: 'Digite seu nome para cancelar.' })
    setOcupado(true)
    const r = await repomVpo('cancelar', d.operacao.id, { usuario: nomeCancel.trim() })
    setOcupado(false)
    setMsg(r.ok ? { tipo: 'ok', texto: 'Vale cancelado.' } : { tipo: 'erro', texto: erroSimples(r) })
    await recarregar()
  }

  const bloqueio = !hab.habilitado ? hab.motivo : !ligada ? (status?.ambiente === 'prd' ? 'Emissão pelo ERP desligada: emita no portal da Repom e registre aqui.' : 'A integração com a Repom está desligada.') : null
  return (
    <div className="border rounded-xl p-3 flex flex-col gap-2" style={{ borderColor: 'var(--rbr-border)' }}>
      <div className="text-xs font-extrabold">Vale-pedágio pela Repom (conta 9501) · valor da cotação {brl(valor)}</div>
      {emitido ? (
        <div className="text-xs flex flex-col gap-1">
          <div>Emitido. Código da viagem {reg?.codigo_viagem}, IDVPO {reg?.idvpo}{reg?.valor != null ? `, valor ${brl(reg.valor)}` : ''}{tag ? `, TAG ${tag}` : ''}.</div>
          {reg?.atualizado_em && (
            <div className="flex items-end gap-2 flex-wrap">
              <input className={`${inputClass} w-48`} style={inputStyle} placeholder="Seu nome" value={nomeCancel} onChange={(e) => setNomeCancel(e.target.value)} />
              <CancelarComContagem emitidoEm={reg.confirmado_em ?? reg.atualizado_em} ocupado={ocupado} onCancelar={() => void cancelar()} />
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="flex gap-2 flex-wrap items-end">
            <label className="text-[11px] font-bold uppercase flex flex-col gap-1" style={{ color: 'var(--rbr-muted)' }}>Roteiro Repom<input className={`${inputClass} w-32`} style={inputStyle} inputMode="numeric" value={roteiro} onChange={(e) => setRoteiro(e.target.value.replace(/\D/g, ''))} /></label>
            <label className="text-[11px] font-bold uppercase flex flex-col gap-1" style={{ color: 'var(--rbr-muted)' }}>Percurso<input className={`${inputClass} w-24`} style={inputStyle} inputMode="numeric" value={percurso} onChange={(e) => setPercurso(e.target.value.replace(/\D/g, ''))} /></label>
            <Botao variante="secundario" disabled={ocupado || !ligada} onClick={() => void consultarTag()}>Consultar TAG</Botao>
            <Botao disabled={ocupado || !!bloqueio || valor <= 0} onClick={() => void preparar()} title={bloqueio ?? undefined}>Emitir vale-pedágio</Botao>
          </div>
          <div className="text-[11px]" style={{ color: 'var(--rbr-muted)' }}>O roteiro e o percurso aparecem no portal da Repom em Roteiros &gt; Consultar roteiros (a rota é cadastrada uma vez).</div>
          {bloqueio && <div className="text-[11px] font-bold" style={{ color: '#8A5A00' }}>{bloqueio}</div>}
          {valor <= 0 && <div className="text-[11px] font-bold" style={{ color: '#8A5A00' }}>A cotação não tem pedágio: não há vale a emitir.</div>}
          {montado.faltam.length > 0 && roteiro && percurso && <div className="text-[11px]" style={{ color: 'var(--rbr-muted)' }}>Falta: {montado.faltam.join(', ')}.</div>}
        </>
      )}
      {msg && <Aviso tipo={msg.tipo} onFechar={() => setMsg(null)}>{msg.texto}</Aviso>}
      {modal && <ConfirmarEmissaoRepom d={modal.dados} ocupado={ocupado} onCancelar={() => setModal(null)} onConfirmar={(c) => void emitir(c)} />}
    </div>
  )
}

// ---------------- CIOT pela Repom (conta 9520) ----------------
function BlocoCiot({ d, reg, ligada, status, hab, recarregar }: { d: DetalheOperacao; reg: RegistroRepom | null; ligada: boolean; status: StatusRepom | null; hab: ReturnType<typeof habilitarCiot>; recarregar: () => Promise<void> }) {
  const [f, setF] = useState({ roteiro: '', percurso: '', filial: '', carga: '5' })
  const [ocupado, setOcupado] = useState(false)
  const [msg, setMsg] = useState<{ tipo: 'erro' | 'ok' | 'info' | 'atencao'; texto: string } | null>(null)
  const [modal, setModal] = useState<{ dados: DadosEmissaoRepom; contrato: Record<string, unknown>; hash: string } | null>(null)
  const montado = useMemo(() => montarContrato(dadosContratoDe(d, { routeRouteCode: Number(f.roteiro) || null, routeTraceCode: Number(f.percurso) || null, branchCode: f.filial || null, anttCodeType: Number(f.carga) || null })), [d, f])
  const emitido = reg?.estado === 'emitido' && !!reg.ciot
  const andamento = reg?.estado === 'enviado'
  const bloqueio = !hab.habilitado ? hab.motivo : !ligada ? (status?.ambiente === 'prd' ? 'Emissão pelo ERP desligada: emita no portal da Repom e registre aqui.' : 'A integração com a Repom está desligada.') : null

  async function acompanhar() {
    setOcupado(true)
    const r = await aguardarContrato(async () => {
      const c = await repomFrete('consultar_contrato', d.operacao.id)
      const e = (c.corpo.registro as RegistroRepom | undefined)?.estado
      if (e === 'emitido') return { estado: 'emitido' as const }
      if (!c.ok && c.status !== 202) return { estado: 'erro' as const, erro: erroSimples(c) }
      return { estado: e === 'erro' ? ('erro' as const) : ('processando' as const), erro: (c.corpo.registro as RegistroRepom | undefined)?.erro ?? undefined }
    })
    setOcupado(false)
    setMsg(r.estado === 'emitido' ? { tipo: 'ok', texto: 'CIOT emitido.' } : r.estado === 'processando' ? { tipo: 'info', texto: 'A Repom ainda está processando. Consulte de novo em instantes (não emita outro).' } : { tipo: 'erro', texto: r.erro ?? 'A Repom recusou o contrato.' })
    await recarregar()
  }

  async function preparar() {
    if (!montado.contrato) return setMsg({ tipo: 'erro', texto: `Falta: ${montado.faltam.join('; ')}.` })
    setOcupado(true)
    const r = await repomFrete('previa_contrato', d.operacao.id, { contrato: montado.contrato })
    setOcupado(false)
    if (!r.ok) return setMsg({ tipo: 'erro', texto: erroSimples(r) })
    setModal({ dados: { operacao: `#${d.operacao.sequencia}`, placa: d.veiculo?.placa ?? '', tag: null, valor: Number(montado.contrato.advanceMoneyValue), conta: '9520', emTeste: status?.ambiente !== 'prd' }, contrato: montado.contrato, hash: String(r.corpo.previa_hash) })
  }

  async function emitir(c: ConfirmacaoEmissao) {
    if (!modal) return
    setOcupado(true)
    const r = await repomFrete('emitir_contrato', d.operacao.id, { contrato: modal.contrato, valor: Number(modal.contrato.totalFreightValue), confirmacao: { ...c, previa_hash: modal.hash } })
    setOcupado(false)
    if (r.status === 409 && r.corpo.precisaConfirmarSaldo) return setModal({ ...modal, dados: { ...modal.dados, precisaConfirmarSaldo: String(r.corpo.erro) } })
    setModal(null)
    if (!r.ok && r.status !== 202) return setMsg({ tipo: 'erro', texto: erroSimples(r) })
    await acompanhar() // assíncrono: consulta até 30 s, sem reemitir
  }

  async function cancelar() {
    setOcupado(true)
    const r = await repomFrete('cancelar_contrato', d.operacao.id)
    setOcupado(false)
    setMsg(r.ok ? { tipo: 'ok', texto: 'Contrato e CIOT cancelados.' } : { tipo: 'erro', texto: erroSimples(r) })
    await recarregar()
  }

  return (
    <div className="border rounded-xl p-3 flex flex-col gap-2" style={{ borderColor: 'var(--rbr-border)' }}>
      <div className="text-xs font-extrabold">CIOT pela Repom (conta 9520): contrato padrão, conta digital, adiantamento conforme a operação</div>
      {emitido ? (
        <div className="text-xs flex items-center gap-3 flex-wrap">
          <span>CIOT {reg?.ciot} (contrato {reg?.codigo_contrato}).</span>
          {podeCancelarCiot(reg?.confirmado_em ?? reg?.atualizado_em) ? <Botao variante="perigo" disabled={ocupado} onClick={() => void cancelar()}>Cancelar CIOT (até 24 h)</Botao> : <span style={{ color: 'var(--rbr-muted)' }}>Prazo de 24 h encerrado.</span>}
        </div>
      ) : (
        <>
          <div className="flex gap-2 flex-wrap items-end">
            <label className="text-[11px] font-bold uppercase flex flex-col gap-1" style={{ color: 'var(--rbr-muted)' }}>Roteiro<input className={`${inputClass} w-28`} style={inputStyle} inputMode="numeric" value={f.roteiro} onChange={(e) => setF({ ...f, roteiro: e.target.value.replace(/\D/g, '') })} /></label>
            <label className="text-[11px] font-bold uppercase flex flex-col gap-1" style={{ color: 'var(--rbr-muted)' }}>Percurso<input className={`${inputClass} w-24`} style={inputStyle} inputMode="numeric" value={f.percurso} onChange={(e) => setF({ ...f, percurso: e.target.value.replace(/\D/g, '') })} /></label>
            <label className="text-[11px] font-bold uppercase flex flex-col gap-1" style={{ color: 'var(--rbr-muted)' }}>Filial Repom<input className={`${inputClass} w-24`} style={inputStyle} value={f.filial} onChange={(e) => setF({ ...f, filial: e.target.value.trim() })} /></label>
            <label className="text-[11px] font-bold uppercase flex flex-col gap-1" style={{ color: 'var(--rbr-muted)' }}>Tipo de carga ANTT
              <select className={`${inputClass} w-48`} style={inputStyle} value={f.carga} onChange={(e) => setF({ ...f, carga: e.target.value })}>{CARGAS_ANTT.map(([n, t]) => <option key={n} value={n}>{t}</option>)}</select>
            </label>
            <Botao disabled={ocupado || !!bloqueio || andamento} onClick={() => void preparar()} title={bloqueio ?? undefined}>Emitir CIOT</Botao>
            {andamento && <Botao variante="secundario" disabled={ocupado} onClick={() => void acompanhar()}>Consultar resultado</Botao>}
          </div>
          {bloqueio && <div className="text-[11px] font-bold" style={{ color: '#8A5A00' }}>{bloqueio}</div>}
          {!montado.contrato && <div className="text-[11px]" style={{ color: 'var(--rbr-muted)' }}>Falta: {montado.faltam.join('; ')}.</div>}
          {reg?.estado === 'erro' && <Aviso tipo="erro">{reg.erro ?? 'A Repom recusou.'} Use o botão para tentar de novo: nada é repetido sozinho.</Aviso>}
        </>
      )}
      {msg && <Aviso tipo={msg.tipo} onFechar={() => setMsg(null)}>{msg.texto}</Aviso>}
      {modal && <ConfirmarEmissaoRepom d={modal.dados} ocupado={ocupado} onCancelar={() => setModal(null)} onConfirmar={(c) => void emitir(c)} />}
    </div>
  )
}

// ---------------- pagamento do saldo ----------------
function BlocoPagamento({ operacaoId, onMudou }: { operacaoId: string; onMudou: () => Promise<void> }) {
  const [aberto, setAberto] = useState(false)
  return (
    <div className="border rounded-xl p-3 flex flex-col gap-2" style={{ borderColor: 'var(--rbr-border)' }}>
      <div className="text-xs font-extrabold">Pagamento do saldo do frete</div>
      {!CONTROLE_SALDO_9520_CONFIGURADO && <Aviso tipo="atencao">Aguardando a Repom configurar o controle de saldo da conta 9520. Enquanto isso a quitação e a autorização de pagamento pela API ficam bloqueadas.</Aviso>}
      <div><Botao variante="secundario" onClick={() => setAberto((a) => !a)}>Registrar pagamento feito no portal</Botao></div>
      {aberto && <RegistroManual operacaoId={operacaoId} apenas="pagamento" onMudou={async () => { setAberto(false); await onMudou() }} />}
    </div>
  )
}

// ---------------- registro manual (portal da Repom) ----------------
function RegistroManual({ operacaoId, onMudou, apenas }: { operacaoId: string; onMudou: () => Promise<void>; apenas?: 'pagamento' }) {
  const [tipo, setTipo] = useState<'vpo' | 'ciot' | 'pagamento'>(apenas ?? 'vpo')
  const [f, setF] = useState({ idvpo: '', viagem: '', valor: '', ciot: '', data: '' })
  const [arq, setArq] = useState<File | null>(null)
  const [msg, setMsg] = useState<{ tipo: 'erro' | 'ok'; texto: string } | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const valor = f.valor.trim() ? Number(f.valor.replace(/\./g, '').replace(',', '.')) : null

  async function salvar() {
    const inval = validarRegistroManual(tipo, { idvpo: f.idvpo, codigoViagem: f.viagem, valor, ciot: f.ciot, dataPagamento: f.data, temComprovante: !!arq })
    if (inval) return setMsg({ tipo: 'erro', texto: inval })
    setOcupado(true)
    const up = await anexarComprovante(operacaoId, arq as File)
    if (!up.ok) { setOcupado(false); return setMsg({ tipo: 'erro', texto: up.erro }) }
    const r = await registrarManual({ operacaoId, tipo, idvpo: f.idvpo, codigoViagem: f.viagem, valor, ciot: f.ciot, comprovantePath: up.path, dataPagamento: f.data || undefined })
    setOcupado(false)
    if (!r.ok) return setMsg({ tipo: 'erro', texto: r.erro })
    setMsg({ tipo: 'ok', texto: 'Registrado. Fica a data, quem registrou e o comprovante.' })
    setF({ idvpo: '', viagem: '', valor: '', ciot: '', data: '' }); setArq(null)
    await onMudou()
  }

  return (
    <div className="p-3 flex flex-col gap-2">
      {!apenas && (
        <select className={`${inputClass} w-64`} style={inputStyle} value={tipo} onChange={(e) => setTipo(e.target.value as typeof tipo)}>
          <option value="vpo">Vale-pedágio (IDVPO)</option><option value="ciot">CIOT</option><option value="pagamento">Pagamento do frete</option>
        </select>
      )}
      <div className="flex gap-2 flex-wrap">
        {tipo === 'vpo' && <>
          <input className={`${inputClass} w-60`} style={inputStyle} placeholder="IDVPO (20 dígitos)" inputMode="numeric" value={f.idvpo} onChange={(e) => setF({ ...f, idvpo: e.target.value.replace(/\D/g, '').slice(0, 20) })} />
          <input className={`${inputClass} w-40`} style={inputStyle} placeholder="Código da viagem" value={f.viagem} onChange={(e) => setF({ ...f, viagem: e.target.value })} />
        </>}
        {tipo === 'ciot' && <input className={`${inputClass} w-60`} style={inputStyle} placeholder="CIOT (16 dígitos)" inputMode="numeric" value={f.ciot} onChange={(e) => setF({ ...f, ciot: e.target.value.replace(/\D/g, '').slice(0, 16) })} />}
        {tipo === 'pagamento' && <input className={`${inputClass} w-44`} style={inputStyle} type="date" value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} />}
        {tipo !== 'ciot' && <input className={`${inputClass} w-32`} style={inputStyle} placeholder="Valor (R$)" inputMode="decimal" value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value })} />}
      </div>
      <label className="text-[11px] font-bold uppercase flex flex-col gap-1 w-fit" style={{ color: 'var(--rbr-muted)' }}>
        Comprovante em PDF do portal da Repom
        <input type="file" accept="application/pdf" onChange={(e) => setArq(e.target.files?.[0] ?? null)} />
      </label>
      <div><Botao disabled={ocupado} onClick={() => void salvar()}>{ocupado ? 'Registrando…' : 'Registrar'}</Botao></div>
      {msg && <Aviso tipo={msg.tipo} onFechar={() => setMsg(null)}>{msg.texto}</Aviso>}
    </div>
  )
}
