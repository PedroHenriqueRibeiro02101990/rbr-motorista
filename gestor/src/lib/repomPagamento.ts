// Pagamento do frete pela Repom (conta 9520): adiantamento, quitação da viagem e saldo. Só decide o que aparece e monta os pedidos;
// quem fala com a Repom é a função repom-frete (travada por REPOM_API_LIBERADA). Sem React e sem rede: node --test gestor/test/repomPagamento.test.ts
import type { RegistroRepom } from './repomEmissao.ts'

export type IdEtapa = 'contrato' | 'adiantamento' | 'quitacao' | 'saldo'
export type EstadoEtapa = 'feito' | 'agora' | 'espera' | 'erro' | 'cancelado' | 'sem'
export type AcaoEtapa = { id: 'autorizar_adiantamento' | 'autorizar_saldo' | 'quitar' | 'consultar' | 'desfazer_autorizacao' | 'desfazer_quitacao'; rotulo: string; perigo?: boolean; principal?: boolean }
export type Etapa = {
  id: IdEtapa
  numero: number
  titulo: string
  texto: string
  valor: number | null
  estado: EstadoEtapa
  selo: string
  /** campo que a pessoa preenche antes de confirmar */
  campo?: 'data' | 'quitacao'
  acoes: AcaoEtapa[]
  registro: RegistroRepom | null
}
export type EntradaPagamento = {
  contrato: RegistroRepom | null
  adiantamento: RegistroRepom | null
  quitacao: RegistroRepom | null
  saldoPago: RegistroRepom | null
  frete: number | null
  valorAdiantamento: number | null
  /** a viagem foi entregue (finalizada na operação): só então dá para quitar */
  entregue: boolean
  /** CIOT lançado à mão (a API da Repom não conhece este contrato): o pagamento é pelo portal */
  contratoManual?: { ciot: string } | null
}

const r2 = (n: number) => Math.round(n * 100) / 100
export const saldoDoFrete = (frete: number | null, adi: number | null): number | null => (frete == null ? null : r2(Math.max(0, frete - Math.min(adi ?? 0, frete))))

/** A Repom recusa a data de hoje: a autorização vale do dia seguinte em diante. */
export function dataMinimaPagamento(agora = new Date()): string {
  const d = new Date(agora.getTime() + 24 * 3600 * 1000)
  return d.toISOString().slice(0, 10)
}
export const dataPagamentoValida = (iso: string, agora = new Date()) => /^\d{4}-\d{2}-\d{2}$/.test(iso) && iso >= dataMinimaPagamento(agora)

function situacao(r: RegistroRepom | null): { estado: EstadoEtapa; selo: string } {
  if (!r) return { estado: 'espera', selo: 'Ainda não' }
  if (r.estado === 'emitido') return { estado: 'feito', selo: 'Feito' }
  if (r.estado === 'enviado') return { estado: 'agora', selo: 'Enviado, aguardando a Repom' }
  if (r.estado === 'erro') return { estado: 'erro', selo: 'A Repom recusou' }
  if (r.estado === 'cancelado') return { estado: 'cancelado', selo: 'Desfeito' }
  return { estado: 'agora', selo: 'Pendente' }
}

export function etapasPagamento(e: EntradaPagamento): Etapa[] {
  const contratoOk = e.contrato?.estado === 'emitido'
  const manual = !contratoOk && !!e.contratoManual
  const esperaCiot = manual ? 'Pelo portal da Repom' : 'Espera o CIOT'
  const saldo = saldoDoFrete(e.frete, e.valorAdiantamento)
  const sc = e.contrato ? situacao(e.contrato) : { estado: 'espera' as EstadoEtapa, selo: 'CIOT ainda não emitido' }

  const adi = situacao(e.adiantamento)
  const semAdiantamento = !e.valorAdiantamento || e.valorAdiantamento <= 0
  const adiPodeAgir = contratoOk && !semAdiantamento
  const adiFeito = adi.estado === 'feito'
  const adiAcoes: AcaoEtapa[] = !adiPodeAgir ? [] : adiFeito || adi.estado === 'agora'
    ? [{ id: 'consultar', rotulo: 'Consultar na Repom' }, { id: 'desfazer_autorizacao', rotulo: 'Desfazer agendamento', perigo: true }]
    : [{ id: 'autorizar_adiantamento', rotulo: adi.estado === 'cancelado' || adi.estado === 'erro' ? 'Autorizar de novo' : 'Autorizar adiantamento', principal: true }]

  const qt = situacao(e.quitacao)
  const quitFeita = qt.estado === 'feito'
  const quitPodeAgir = contratoOk && e.entregue
  const quitAcoes: AcaoEtapa[] = !quitPodeAgir ? [] : quitFeita || qt.estado === 'agora'
    ? [{ id: 'consultar', rotulo: 'Consultar na Repom' }, { id: 'desfazer_quitacao', rotulo: 'Desfazer quitação', perigo: true }]
    : [{ id: 'quitar', rotulo: qt.estado === 'cancelado' || qt.estado === 'erro' ? 'Quitar de novo' : 'Quitar viagem', principal: true }]

  const sd = situacao(e.saldoPago)
  const sdPodeAgir = quitFeita
  const sdAcoes: AcaoEtapa[] = !sdPodeAgir ? [] : sd.estado === 'feito' || sd.estado === 'agora'
    ? [{ id: 'consultar', rotulo: 'Consultar na Repom' }, { id: 'desfazer_autorizacao', rotulo: 'Desfazer agendamento', perigo: true }]
    : [{ id: 'autorizar_saldo', rotulo: sd.estado === 'cancelado' || sd.estado === 'erro' ? 'Autorizar de novo' : 'Autorizar pagamento do saldo', principal: true }]

  return [
    { id: 'contrato', numero: 1, titulo: 'CIOT emitido', texto: contratoOk ? `CIOT ${e.contrato?.ciot ?? 'emitido'}. A emissão e o cancelamento ficam na aba Fiscal da carga.` : manual ? `CIOT ${e.contratoManual?.ciot} lançado à mão na aba Fiscal. A API da Repom não conhece este contrato: pague o adiantamento e o saldo pelo portal da Repom. A carga segue normal (MDF-e e conformidade aceitam este CIOT).` : 'O pagamento só começa depois do CIOT emitido, na aba Fiscal da carga.', valor: e.frete, estado: manual ? 'feito' : sc.estado, selo: contratoOk ? 'Emitido' : manual ? 'Lançado à mão' : sc.selo, acoes: [], registro: e.contrato },
    {
      id: 'adiantamento', numero: 2, titulo: 'Adiantamento ao motorista', valor: e.valorAdiantamento,
      texto: semAdiantamento ? 'Esta carga não tem adiantamento.' : 'Autoriza a Repom a creditar o adiantamento na conta digital do motorista, na data escolhida (do dia seguinte em diante).',
      estado: semAdiantamento ? 'sem' : adi.estado, selo: semAdiantamento ? 'Sem adiantamento' : !contratoOk ? esperaCiot : adi.selo, campo: adiAcoes.some((a) => a.id === 'autorizar_adiantamento') ? 'data' : undefined, acoes: adiAcoes, registro: e.adiantamento,
    },
    {
      id: 'quitacao', numero: 3, titulo: 'Quitar a viagem', valor: null,
      texto: 'Depois da entrega: informe o peso descarregado e a situação dos documentos. A Repom confere e libera o saldo para pagamento.',
      estado: qt.estado, selo: !contratoOk ? esperaCiot : !e.entregue && qt.estado === 'espera' ? 'Espera a entrega' : qt.selo, campo: quitAcoes.some((a) => a.id === 'quitar') ? 'quitacao' : undefined, acoes: quitAcoes, registro: e.quitacao,
    },
    {
      id: 'saldo', numero: 4, titulo: 'Pagar o saldo do frete', valor: saldo,
      texto: 'Autoriza o pagamento do saldo na data escolhida. A Repom credita na conta digital do motorista nessa data. Depois de pagar, use Consultar: a Repom então passa o contrato para pago (isso muda o contrato na Repom, não só a tela).',
      estado: sd.estado, selo: !quitFeita && sd.estado === 'espera' ? 'Espera a quitação' : sd.selo, campo: sdAcoes.some((a) => a.id === 'autorizar_saldo') ? 'data' : undefined, acoes: sdAcoes, registro: e.saldoPago,
    },
  ]
}

/** Pedido da autorização: Branch é obrigatório na prática (QA, 24/11). Valores certos de Branch/BranchCode ainda estão com a Karen: usamos a filial que a Repom devolveu na rota. */
export function pedidoAutorizacao(filial: string | null | undefined, dataPagamento: string, agora = new Date()): { dados: { branch: number; branchCode: string; dataPagamento: string } | null; erro: string | null } {
  const f = String(filial ?? '').trim()
  if (!f || !Number.isInteger(Number(f))) return { dados: null, erro: 'Falta o código da filial da RBR na Repom.' }
  if (!dataPagamentoValida(dataPagamento, agora)) return { dados: null, erro: 'A data do pagamento precisa ser de amanhã em diante: a Repom recusa a de hoje.' }
  return { dados: { branch: Number(f), branchCode: f, dataPagamento: new Date(`${dataPagamento}T12:00:00-03:00`).toISOString() }, erro: null }
}

export type DocQuitacao = { numero: string; serie: string; tipo: 'CTE' | 'NFe'; status: 'Delivered' | 'Dismissed' | 'Lost' | 'Reshipping' }
export const ROTULO_DOC: Record<DocQuitacao['status'], string> = { Delivered: 'Entregue', Dismissed: 'Dispensado', Lost: 'Extraviado', Reshipping: 'Reenviado' }
export function pedidoQuitacao(filial: string | null | undefined, pesoDescarregado: number | null, documentos: DocQuitacao[]): { dados: Record<string, unknown> | null; erro: string | null } {
  const f = String(filial ?? '').trim()
  if (!f) return { dados: null, erro: 'Falta o código da filial da RBR na Repom.' }
  if (!documentos.length) return { dados: null, erro: 'Informe ao menos um documento (o CT-e) e a situação dele.' }
  if (pesoDescarregado != null && !(pesoDescarregado > 0)) return { dados: null, erro: 'O peso descarregado precisa ser maior que zero.' }
  return { dados: { branchCode: f, ...(pesoDescarregado != null ? { pesoDescarregado } : {}), documentos: documentos.map((d) => ({ numero: d.numero, serie: d.serie, branchCode: f, tipo: d.tipo, status: d.status })) }, erro: null }
}
