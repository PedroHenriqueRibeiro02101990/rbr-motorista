import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '@rbr/shared/supabaseClient'
import { carregarDetalhe, type DetalheOperacao } from '../../lib/operacaoDetalhe'
import { numeroServico } from '../../lib/numeroServico'
import { chamarRepom } from '../../lib/repomChamar'
import { executarAcaoPagamento } from '../../lib/repomAcoes'
import { etapasPagamento, type DocQuitacao } from '../../lib/repomPagamento'
import { montarContratadoRepom, montarMotoristaRepom, montarVeiculoRepom, situacaoDaConsulta, type ExtrasRepom, type Montado, type PessoaRepom } from '../../lib/repomCadastro'
import type { RegistroRepom } from '../../lib/repomEmissao'
import { situacaoDocumento, temNumero } from '../../lib/repomManualApi'
import PagamentoRepom from './PagamentoRepom'
import SaldoRepom, { type ContaRepom } from './SaldoRepom'
import CadastroRepom, { type AcaoCad, type ItemCad } from './CadastroRepom'
import type { EventoRepom } from './PartesRepom'

// Liga as telas de pagamento, saldo e cadastro às funções. Toda a lógica de pedido e resposta está em lib/repomAcoes.ts (testada);
// aqui só estado, leitura do que já existe em repom_operacoes e a mensagem na tela. A trava de verdade fica no servidor.
type Linha = { tipo: string; estado: RegistroRepom['estado']; erro: string | null; valor: number | null; confirmado_por: string | null; confirmado_em: string | null; ciot: string | null; codigo_contrato: string | null; atualizado_em: string }
const reg = (l: Linha | undefined): RegistroRepom | null => (l ? { estado: l.estado, erro: l.erro, valor: l.valor, confirmado_por: l.confirmado_por, confirmado_em: l.confirmado_em, ciot: l.ciot, codigo_contrato: l.codigo_contrato } : null)
const ROT_TIPO: Record<string, string> = { ciot: 'CIOT', autorizacao_adiantamento: 'Adiantamento', autorizacao_saldo: 'Saldo', quitacao: 'Quitação', pagamento: 'Pagamento' }
const ROT_ESTADO: Record<string, string> = { emitido: 'feito', enviado: 'enviado, aguardando a Repom', erro: 'recusado', cancelado: 'desfeito', pendente: 'pendente' }

export function PagamentoDaCarga({ operacaoId }: { operacaoId: string }) {
  const [d, setD] = useState<DetalheOperacao | null>(null)
  const [linhas, setLinhas] = useState<Linha[]>([])
  const [filial, setFilial] = useState<string | null>(null)
  const [desligada, setDesligada] = useState(true)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [falhaLeitura, setFalhaLeitura] = useState<string | null>(null)

  const ler = useCallback(async () => {
    const { data, error } = await (supabase as unknown as { from: (t: string) => { select: (c: string) => { eq: (k: string, v: string) => { order: (k: string, o: object) => Promise<{ data: unknown; error: { message: string } | null }> } } } }).from('repom_operacoes').select('tipo, estado, erro, valor, confirmado_por, confirmado_em, ciot, codigo_contrato, atualizado_em').eq('operacao_id', operacaoId).order('atualizado_em', { ascending: false })
    if (error) setFalhaLeitura(error.message); else { setFalhaLeitura(null); setLinhas((data ?? []) as unknown as Linha[]) }
  }, [operacaoId])
  useEffect(() => { void ler(); void carregarDetalhe(operacaoId).then(setD, (e: Error) => setFalhaLeitura(e.message)) }, [operacaoId, ler])
  useEffect(() => {
    if (!d) return
    void chamarRepom('repom-frete', { acao: 'rota', ibge_origem: d.cotacao?.ibge_origem ?? '', ibge_destino: d.cotacao?.ibge_destino ?? '' }).then((r) => {
      const f = (r.corpo as { filial?: string }).filial
      if (f) setFilial(String(f))
      if (r.status !== 503) setDesligada(false)
    })
  }, [d])

  const por = (t: string) => linhas.find((l) => l.tipo === t)
  const frete = d?.condicao?.valor_total_contrato != null ? Number(d.condicao.valor_total_contrato) : null
  const adiantamento = d?.condicao?.valor_adiantamento != null ? Number(d.condicao.valor_adiantamento) : null
  const entregue = ['aguardando_canhoto', 'trava_baixa', 'finalizada'].includes(String(d?.operacao.status ?? ''))
  const etapas = useMemo(() => etapasPagamento({ contrato: reg(por('ciot')), adiantamento: reg(por('autorizacao_adiantamento')), quitacao: reg(por('quitacao')), saldoPago: reg(por('autorizacao_saldo')), frete, valorAdiantamento: adiantamento, entregue, contratoManual: d && temNumero('ciot', d.ciotVpo) && situacaoDocumento('ciot', d.ciotVpo, reg(por('ciot'))).manual ? { ciot: String(d.ciotVpo?.ciot ?? '') } : null }), [linhas, d?.ciotVpo, frete, adiantamento, entregue]) // eslint-disable-line react-hooks/exhaustive-deps
  const historico: EventoRepom[] = linhas.map((l) => ({ quando: l.confirmado_em ?? l.atualizado_em, quem: l.confirmado_por ?? 'Sistema', texto: `${ROT_TIPO[l.tipo] ?? l.tipo}: ${ROT_ESTADO[l.estado] ?? l.estado}${l.erro ? ` (${l.erro})` : ''}` }))
  const cte = d?.documentos.find((x) => x.tipo === 'cte')
  const docs: DocQuitacao[] = cte?.chave_acesso ? [{ numero: String(Number(cte.chave_acesso.slice(25, 34))), serie: String(Number(cte.chave_acesso.slice(22, 25))), tipo: 'CTE', status: 'Delivered' }] : []
  if (falhaLeitura) return <div className="text-[13px]" style={{ color: '#b42318' }}>Não consegui ler esta carga: {falhaLeitura}</div>
  if (!d) return <div className="text-[13px]">Carregando…</div>
  const saldo = frete != null ? Math.max(0, frete - Math.min(adiantamento ?? 0, frete)) : null
  async function acao(p: Parameters<typeof executarAcaoPagamento>[1], nome: string) {
    setOcupado(true); setErro(null); setInfo(null)
    try {
      const r = await executarAcaoPagamento(chamarRepom, p, { operacaoId, filial, valorAdiantamento: adiantamento, valorSaldo: saldo, nome, agora: new Date() })
      if (r.desligada) setDesligada(true); else if (r.liberada) setDesligada(false)
      if (r.ok) setInfo(r.texto); else setErro(r.texto)
      await ler()
      return r.ok
    } finally { setOcupado(false) }
  }
  return <PagamentoRepom cabecalho={{ carga: (d.cotacao as { numero_servico?: number | null } | null)?.numero_servico ? numeroServico((d.cotacao as { numero_servico?: number | null }).numero_servico) : String(d.operacao.id).slice(0, 8), motorista: d.motorista?.nome ?? '—', frete }} etapas={etapas} desligada={desligada} documentos={docs} pesoSugerido={d.cotacao?.peso_bruto_kg != null ? Number(d.cotacao.peso_bruto_kg) : null} historico={historico} ocupado={ocupado} erro={erro} info={info} onAcao={acao} onConsultar={(p) => void acao(p, '')} />
}

export function SaldoDaRepom() {
  const hoje = new Date().toISOString().slice(0, 10)
  const [periodo, setPeriodo] = useState({ inicio: `${hoje.slice(0, 8)}01`, fim: hoje })
  const [conta, setConta] = useState<ContaRepom>({ id: '9520', titulo: 'Frete e CIOT', paraQue: 'Paga o frete do motorista e emite o CIOT.', saldo: null, consultadoEm: null })
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [desligada, setDesligada] = useState(true)
  const vale: ContaRepom = { id: '9501', titulo: 'Vale-pedágio', paraQue: 'Paga o vale-pedágio das cargas.', saldo: null, consultadoEm: null, semApi: 'A Repom não informa este saldo por sistema. Veja no portal antes de comprar vales.' }
  async function atualizar() {
    setOcupado('9520')
    try {
      const r = await Promise.race([chamarRepom('repom-frete', { acao: 'consultar_saldo', dados: periodo }), new Promise<'demorou'>((res) => setTimeout(() => res('demorou'), 30_000))])
      if (r === 'demorou') { setConta((c) => ({ ...c, erro: 'A Repom está demorando. Tente de novo em instantes.' })); return }
      if (r.status === 503) { setDesligada(true); setConta((c) => ({ ...c, erro: 'Consulta desligada.' })); return }
      setDesligada(false)
      const x = (r.corpo.dados as { Result?: Record<string, unknown> } | undefined)?.Result ?? (r.corpo.dados as Record<string, unknown> | undefined)
      const n = x ? Number((x as Record<string, unknown>).Balance ?? (x as Record<string, unknown>).Saldo ?? (x as Record<string, unknown>).balance) : NaN
      if (!r.corpo.ok) setConta((c) => ({ ...c, erro: r.corpo.erro ?? 'A Repom não respondeu.' }))
      else if (!Number.isFinite(n)) setConta((c) => ({ ...c, erro: 'A Repom respondeu num formato que não reconheço. Veja no portal.' }))
      else setConta((c) => ({ ...c, saldo: n, consultadoEm: new Date().toISOString(), erro: null }))
    } finally { setOcupado(null) }
  }
  return <SaldoRepom contas={[conta, vale]} desligada={desligada} ocupado={ocupado} periodo={periodo} onPeriodo={setPeriodo} onAtualizar={() => void atualizar()} linkPortal="https://www.repom.com.br" />
}

const REC = { contratado: 'contratado', motorista: 'motorista', veiculo: 'veiculo' } as const
export function CadastroDaCarga({ operacaoId }: { operacaoId: string }) {
  const [d, setD] = useState<DetalheOperacao | null>(null)
  const [extras, setExtras] = useState<ExtrasRepom>({})
  const [sit, setSit] = useState<Record<string, ReturnType<typeof situacaoDaConsulta>>>({})
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [desligada, setDesligada] = useState(true)
  useEffect(() => { void carregarDetalhe(operacaoId).then(setD, (e: Error) => setErro(e.message)) }, [operacaoId])
  const titular = (d?.titular ?? d?.motorista) as PessoaRepom | null
  const montados: Record<ItemCad['id'], Montado | null> = useMemo(() => !d ? { contratado: null, motorista: null, veiculo: null } : {
    contratado: titular ? montarContratadoRepom(titular, extras) : null,
    motorista: d.motorista ? montarMotoristaRepom(d.motorista as PessoaRepom, extras) : null,
    veiculo: d.veiculo ? montarVeiculoRepom(d.veiculo, titular, false) : null,
  }, [d, titular, extras])
  async function chamar(item: ItemCad['id'], metodo: 'consultar' | 'criar' | 'alterar' | 'bloquear', extra: Record<string, unknown> = {}, nome?: string) {
    const m = montados[item]
    if (!m) return null
    const r = await chamarRepom('repom-frete', { acao: 'cadastro', recurso: REC[item], metodo, chave: m.chave, ...(metodo === 'criar' || metodo === 'alterar' ? { corpo: m.corpo } : {}), ...(nome ? { usuario: nome, confirmacao: { nome, em: new Date().toISOString() } } : {}), ...extra })
    if (r.status === 503) setDesligada(true); else setDesligada(false)
    return r
  }
  async function conferir(item: ItemCad['id']) {
    setOcupado(item); setErro(null); setInfo(null)
    try {
      const r = await chamar(item, 'consultar')
      if (r) setSit((s) => ({ ...s, [item]: r.status === 503 ? { situacao: 'erro', motivo: 'Repom desligada: nada foi consultado.' } : situacaoDaConsulta({ ok: r.corpo.ok, status: r.status, dados: r.corpo.dados, erro: r.corpo.erro }) }))
    } finally { setOcupado(null) }
  }
  async function agir(item: ItemCad['id'], a: AcaoCad, nome: string) {
    setOcupado(item); setErro(null); setInfo(null)
    try {
      const metodo = a === 'cadastrar' ? 'criar' : a === 'atualizar' ? 'alterar' : 'bloquear'
      const r = await chamar(item, metodo, a === 'bloquear' || a === 'desbloquear' ? { bloquear: a === 'bloquear', motivo: 'Pedido pelo Gestor RBR' } : {}, nome)
      if (!r) { setErro('Faltam dados no cadastro do sistema.'); return false }
      if (!r.corpo.ok) { setErro(r.status === 503 ? 'A integração com a Repom está desligada. Nada foi enviado.' : r.corpo.erro ?? 'A Repom não aceitou.'); return false }
      setInfo('Feito na Repom. Conferindo de novo…'); await conferir(item); return true
    } finally { setOcupado(null) }
  }
  if (!d) return <div className="text-[13px]">{erro ?? 'Carregando…'}</div>
  const itens: ItemCad[] = (['contratado', 'motorista', 'veiculo'] as const).map((id) => ({
    id, titulo: id === 'contratado' ? 'Contratado (quem recebe o frete)' : id === 'motorista' ? 'Motorista' : 'Veículo',
    quem: id === 'veiculo' ? (d.veiculo?.placa ?? '—') : ((id === 'contratado' ? titular : d.motorista)?.nome ?? '—'),
    situacao: sit[id]?.situacao ?? 'nao_conferido', motivoBloqueio: sit[id]?.motivo, faltas: montados[id]?.faltas ?? ['Sem cadastro no sistema.'],
    extras: id === 'veiculo' ? undefined : [{ id: id === 'contratado' ? 'nit' as const : 'bairro' as const, rotulo: id === 'contratado' ? 'NIT/PIS (a Repom pede; o cadastro ainda não guarda)' : 'Bairro (a Repom pede; o cadastro ainda não guarda)', valor: (id === 'contratado' ? extras.nit : extras.bairro) ?? '' }],
  }))
  return <CadastroRepom titulo="Cadastro na Repom" itens={itens} desligada={desligada} ocupado={ocupado} erro={erro} info={info} onExtra={(_i, c, v) => setExtras((x) => ({ ...x, [c]: v }))} onAcao={agir} onConferir={(i) => void conferir(i)} />
}
