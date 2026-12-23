// Quadros (kanban) do Comercial e da Operação · decisão do Pedro em 02/12/2026 (docs: decisao-link-do-motorista-e-kanban).
// Regra de ouro: a coluna é CALCULADA do estado real (documentos, link do motorista, datas), nunca do campo operacoes.status
// sozinho. O campo continua existindo só como histórico. Funções puras: a tela só desenha.
// Testes: node --test gestor/test/quadros.test.ts
import { modeloFiscal, type DocFiscal, type EstadoFiscal } from './fiscalV3Modelo.ts'
import { traduzirErroRepom } from '../../../supabase/functions/_shared/repomEndurecido.ts'

// ---------------------------------------------------------------- Comercial
export type ColunaComercial = 'prospeccao' | 'conversa' | 'enviada' | 'esperando' | 'ganha' | 'perdida'
export const COLUNAS_COMERCIAL: { id: ColunaComercial; rotulo: string; cor: string; dica: string }[] = [
  { id: 'prospeccao', rotulo: 'Prospecção', cor: '#6b7bd6', dica: 'Empresa reservada, ainda sem conversa' },
  { id: 'conversa', rotulo: 'Em conversa', cor: '#2f9aa8', dica: 'Já conversou: falta criar a cotação ou terminar o preço' },
  { id: 'enviada', rotulo: 'Enviada', cor: '#5b7fd6', dica: 'Enviada há menos de 2 dias' },
  { id: 'esperando', rotulo: 'Negociação', cor: '#b0601a', dica: 'Enviada há 2 dias ou mais, sem resposta' },
  { id: 'ganha', rotulo: 'Fechada', cor: '#1a9b57', dica: 'Virou operação (últimos 30 dias)' },
  { id: 'perdida', rotulo: 'Perdida', cor: '#d64545', dica: 'Com motivo (últimos 30 dias)' },
]
/** Proposta enviada há este tempo sem resposta vai para "Esperando cliente". */
export const HORAS_ESPERANDO_CLIENTE = 48
export const DIAS_FECHADAS_NO_QUADRO = 30

export interface CotQuadro { status: string; valor_total: number | null; updated_at: string; perdida_em?: string | null; cancelada_em?: string | null; em_negociacao_em?: string | null }

export function colunaComercial(c: CotQuadro, agora = new Date()): ColunaComercial | null {
  if (c.cancelada_em) return null
  const idadeH = (agora.getTime() - new Date(c.updated_at).getTime()) / 3_600_000
  if (c.status === 'convertida') return idadeH <= DIAS_FECHADAS_NO_QUADRO * 24 ? 'ganha' : null
  if (c.status === 'perdida') {
    const ref = c.perdida_em ?? c.updated_at
    return (agora.getTime() - new Date(ref).getTime()) / 3_600_000 <= DIAS_FECHADAS_NO_QUADRO * 24 ? 'perdida' : null
  }
  if (c.status === 'enviada') return c.em_negociacao_em || idadeH >= HORAS_ESPERANDO_CLIENTE ? 'esperando' : 'enviada'
  // Cotação começada e ainda sem preço fica em "Em conversa" (Pedro, 22/12: sem a coluna "Criar cotação"). Salvou com preço, vira Enviada.
  if (c.status === 'rascunho') return 'conversa'
  return null
}

/** Cartões de Prospecção e Em conversa (empresa reservada ou lead) não são cotação: o cartão anda pelo trabalho da Prospecção. */
export const ETAPAS_ANTES_DA_COTACAO: readonly ColunaComercial[] = ['prospeccao', 'conversa']
export type StatusTrabalho = 'reservada' | 'ligar_depois' | 'atendeu'
/** Reserva sem conversa fica em Prospecção; depois de "atendeu" vai para Em conversa. */
export const colunaDoTrabalho = (status: string): ColunaComercial | null =>
  status === 'reservada' || status === 'ligar_depois' ? 'prospeccao' : status === 'atendeu' ? 'conversa' : null
/** Lead aberto (ainda sem cotação em andamento) fica em Em conversa. */
export const LEADS_ABERTOS = ['novo', 'em_contato', 'qualificado'] as const

/** O que acontece ao soltar um cartão em outra coluna. `nao` = não anda, com o motivo que a tela mostra. */
export type AoSoltar = 'conversou' | 'cotar' | 'enviada' | 'negociacao' | 'ganha' | 'perdida' | { nao: string }
/** `cotacao`: o cartão já é uma cotação (em "Em conversa" há os dois tipos). */
export function aoSoltarComercial(de: ColunaComercial, para: ColunaComercial, cotacao = !ETAPAS_ANTES_DA_COTACAO.includes(de)): AoSoltar {
  if (de === 'ganha') return { nao: 'Essa carga já foi para a Operação. Para voltar, cancele a operação e reabra a cotação.' }
  if (de === 'perdida') return { nao: 'Cotação perdida: abra o cartão e toque em "Reabrir cotação".' }
  if (!cotacao) {
    if (de === 'prospeccao' && para === 'conversa') return 'conversou'
    if (para === 'enviada') return 'cotar'
    if (para === 'prospeccao') return { nao: 'Já houve conversa com essa empresa. Para devolver, abra a ficha na Prospecção.' }
    return { nao: 'Primeiro crie a cotação: toque em "+ Nova cotação" no cartão.' }
  }
  if (para === 'ganha' || para === 'perdida') return para
  if (de === 'conversa' && para === 'enviada') return 'enviada'
  if (de === 'enviada' && para === 'esperando') return 'negociacao'
  if (de === 'conversa' && para === 'esperando') return { nao: 'Primeiro envie a proposta: solte o cartão em "Enviada".' }
  return { nao: 'O cartão só anda para a frente. Para mudar a cotação, abra o cartão.' }
}

// ---------------------------------------------------------------- Operação
export type ColunaOperacao =
  | 'para_assumir'
  | 'sem_motorista'
  | 'alocado'
  | 'trava_saida'
  | 'liberado'
  | 'carregando'
  | 'transito'
  | 'aguardando_canhoto'
  | 'trava_baixa'
  | 'finalizada'
  | 'travado'

export const COLUNAS_OPERACAO: { id: ColunaOperacao; rotulo: string; cor: string; trava?: boolean; dica: string }[] = [
  { id: 'para_assumir', rotulo: 'Chegou do Comercial', cor: '#2f62d9', dica: 'Carga fechada: alguém da Operação precisa assumir' },
  { id: 'sem_motorista', rotulo: 'Sem motorista', cor: '#8a93a6', dica: 'Falta alocar motorista' },
  { id: 'alocado', rotulo: 'Preparando', cor: '#4a5aa8', dica: 'Tem motorista: falta a nota do cliente ou a carreta para passar ao fiscal' },
  { id: 'trava_saida', rotulo: 'Fiscal · saída', cor: '#5b7fd6', trava: true, dica: 'CT-e, vale-pedágio, CIOT e MDF-e' },
  { id: 'liberado', rotulo: 'Liberado para coleta', cor: '#1a9b57', dica: 'O fiscal terminou e a carga voltou para a Operação' },
  { id: 'carregando', rotulo: 'Carregando', cor: '#e0a21c', dica: 'Motorista tocou "Cheguei para carregar". Sem os documentos, o caminhão não sai' },
  { id: 'transito', rotulo: 'Em trânsito', cor: '#2f7fd1', dica: 'Saiu com a carga' },
  { id: 'aguardando_canhoto', rotulo: 'Entregue · falta canhoto', cor: '#b0601a', dica: 'Cobrar a foto do canhoto' },
  { id: 'trava_baixa', rotulo: 'Fiscal · baixa', cor: '#5b7fd6', trava: true, dica: 'Encerrar o MDF-e' },
  { id: 'finalizada', rotulo: 'Finalizada', cor: '#1a6b3c', dica: 'Últimos 15 dias' },
]
export const DIAS_FINALIZADAS_NO_QUADRO = 15

export type Dono = 'Cliente' | 'Motorista' | 'Eduardo' | 'Karen' | 'Alan' | 'Pedro'
export interface DocOp extends DocFiscal { tipo: string; encerrado_em?: string | null; mensagem_erro?: string | null; atualizado_em?: string | null; exigido?: boolean | null }
export interface LinkOp { cheguei_em?: string | null; carregado_em?: string | null; chegou_cliente_em?: string | null; descarregado_em?: string | null; estou_aqui_em?: string | null; canhoto_em?: string | null; canhoto_path?: string | null; ultima_abertura_em?: string | null; revogado_em?: string | null; enviado_em?: string | null; dispensado_em?: string | null }
export interface ProblemaOp { detalhe: string | null; criado_em: string }
export interface OpQuadro {
  status: string
  pessoa_alocada_id: string | null
  assumida_por?: string | null
  entregue_em?: string | null
  comprovante_entrega_path?: string | null
  finalizada_em?: string | null
  updated_at: string
  docs: DocOp[]
  /** o que a Operação ainda deve antes de passar ao fiscal (faltaParaFiscal); sem informar, vale só o status */
  faltaPreparo?: string[]
  coleta_prevista?: string | null
  entrega_prevista?: string | null
  ciotVpo: EstadoFiscal['ciotVpo']
  link?: LinkOp | null
  /** último "Deu problema" do link que ainda não foi superado por outro toque do motorista */
  problema?: ProblemaOp | null
}

export interface Trava { motivo: string; dono: Dono }
export interface PosicaoOperacao {
  coluna: ColunaOperacao
  /** itens que faltam na trava fiscal (saída ou baixa) */
  faltam: string[]
  travado: Trava | null
  canhoto: boolean
  fiscalConcluidas: number
  /** o último toque do motorista, para o cartão dizer onde a viagem está */
  toque: string | null
  /** o fiscal terminou e falta a Operação liberar para a coleta */
  retomar: boolean
  /** tem motorista e ninguém preencheu a coleta ou a entrega */
  semDatas: boolean
}

const DOCS_FISCAIS = ['cte', 'mdfe', 'ciot', 'vpo']
const STATUS_FINAL = new Set(['finalizada', 'fechada'])
const STATUS_ENTREGUE = new Set(['entregue', 'finalizando'])
const STATUS_TRANSITO = new Set(['em_transito', 'em_viagem'])
const STATUS_FISCAL = new Set(['aguardando_liberacao_fiscal', 'em_emissao', 'devolvida_pelo_fiscal'])
// O link grava o detalhe como "<rótulo do motivo>: <texto>" (MOTIVOS_PROBLEMA da função link-motorista).
const MOTIVO_PROBLEMA_DONO: Record<string, Dono> = { 'Vou atrasar': 'Motorista', 'Problema no veículo': 'Motorista', 'A carga não foi liberada': 'Cliente', 'Outro problema': 'Eduardo' }

/** Documento vigente de um tipo: ignora cancelados e fica com o mais recente. */
export function docVigente(docs: DocOp[], tipo: string): DocOp | null {
  const doTipo = docs.filter((d) => d.tipo === tipo && d.status !== 'cancelado')
  if (!doTipo.length) return null
  return doTipo.sort((a, b) => String(b.atualizado_em ?? '').localeCompare(String(a.atualizado_em ?? '')))[0]
}

export function donoDoErro(d: DocOp): Dono {
  const r = traduzirErroRepom(d.mensagem_erro)
  if (r) return r.dono
  return 'Pedro'
}

const ROTULO_DOC: Record<string, string> = { cte: 'CT-e', vpo: 'Vale-pedágio', ciot: 'CIOT', mdfe: 'MDF-e' }

/** Veio do Comercial e ninguém da Operação assumiu. Com motorista alocado já tem gente cuidando (operações antigas nunca gravaram quem assumiu). */
export const esperaAssumir = (o: { status: string; assumida_por?: string | null; pessoa_alocada_id?: string | null }): boolean =>
  o.status === 'aguardando_assumir' || (o.status === 'alocando_motorista' && !o.assumida_por && !o.pessoa_alocada_id)

export function posicaoOperacao(o: OpQuadro, agora = new Date()): PosicaoOperacao | null {
  if (o.status === 'cancelada') return null
  const cte = docVigente(o.docs, 'cte'), mdfe = docVigente(o.docs, 'mdfe'), atm = docVigente(o.docs, 'atm')
  const m = modeloFiscal({ cte, atm, mdfe, rcv: null, ciotVpo: o.ciotVpo, preVoo: null })
  const dispensa = (t: string) => o.docs.some((d) => d.tipo === t && d.exigido === false)
  const faltamSaida = m.cartoes.filter((c) => !c.concluido && !dispensa(c.chave)).map((c) => ROTULO_DOC[c.chave])
  const fiscalConcluidas = 4 - faltamSaida.length
  const algumEmitido = m.cartoes.some((c) => c.concluido)
  const canhoto = Boolean(o.comprovante_entrega_path || o.link?.canhoto_em || o.link?.canhoto_path)
  const l = o.link
  const toque = canhoto ? null : l?.descarregado_em ? 'Descarregou' : l?.chegou_cliente_em ? 'Chegou no cliente' : l?.carregado_em ? (faltamSaida.length ? 'Já carregou: esperando os documentos' : 'Saiu carregado') : l?.cheguei_em ? 'Chegou para carregar' : null
  const entregue = canhoto || Boolean(l?.descarregado_em) || Boolean(o.entregue_em) || STATUS_ENTREGUE.has(o.status) || STATUS_FINAL.has(o.status)
  const mdfeEncerrado = Boolean(mdfe?.encerrado_em) || String(mdfe?.status ?? '').includes('encerr')
  const base = { faltam: [] as string[], travado: null as Trava | null, canhoto, fiscalConcluidas, toque, retomar: STATUS_FISCAL.has(o.status) && !faltamSaida.length, semDatas: Boolean(o.pessoa_alocada_id) && (o.coleta_prevista === null || o.entrega_prevista === null) }

  // Finalizada: status final, ou entregue com MDF-e encerrado. Só fica no quadro por 15 dias.
  if (STATUS_FINAL.has(o.status) || (entregue && canhoto && mdfeEncerrado)) {
    const ref = o.finalizada_em ?? o.updated_at
    if ((agora.getTime() - new Date(ref).getTime()) / 86_400_000 > DIAS_FINALIZADAS_NO_QUADRO) return null
    return { ...base, coluna: 'finalizada' }
  }

  // Travado: algo impede o cartão de andar e tem dono.
  let travado: Trava | null = null
  const comErro = DOCS_FISCAIS.map((t) => docVigente(o.docs, t)).find((d) => d?.status === 'erro')
  if (o.problema) {
    const detalhe = String(o.problema.detalhe ?? 'Outro problema')
    const rotulo = detalhe.split(':')[0].trim()
    travado = { motivo: `Motorista avisou: ${detalhe.slice(0, 120)}`, dono: MOTIVO_PROBLEMA_DONO[rotulo] ?? 'Eduardo' }
  } else if (comErro) {
    travado = { motivo: `${ROTULO_DOC[comErro.tipo]} com erro${comErro.mensagem_erro ? `: ${comErro.mensagem_erro.slice(0, 90)}` : ''}`, dono: donoDoErro(comErro) }
  } else if (o.status === 'devolvida_pelo_fiscal') {
    travado = { motivo: 'Devolvida pelo fiscal', dono: 'Eduardo' }
  } else if (o.status === 'pausada_por_alteracao') {
    travado = { motivo: 'Pausada por alteração do pedido', dono: 'Cliente' }
  }
  if (travado) return { ...base, coluna: 'travado', travado, faltam: faltamSaida }

  if (entregue && canhoto) return { ...base, coluna: 'trava_baixa', faltam: [mdfe ? 'Encerrar o MDF-e' : 'MDF-e não emitido'] }
  if (entregue) return { ...base, coluna: 'aguardando_canhoto' }
  if (STATUS_TRANSITO.has(o.status) || l?.estou_aqui_em || l?.chegou_cliente_em || (l?.carregado_em && !faltamSaida.length)) return { ...base, coluna: 'transito' }
  // Foi carregar antes da nota: o cartão mostra o que falta, e o fiscal recebe a carga assim que a nota entrar.
  if (o.status === 'carregando' || l?.cheguei_em || l?.carregado_em) return { ...base, coluna: 'carregando', faltam: !algumEmitido && o.faltaPreparo?.length ? o.faltaPreparo : faltamSaida }
  if (!faltamSaida.length) return { ...base, coluna: 'liberado' }
  if (esperaAssumir(o)) return { ...base, coluna: 'para_assumir' }
  if (!o.pessoa_alocada_id) return { ...base, coluna: 'sem_motorista' }
  // A passagem para o fiscal: com motorista, carreta e nota do cliente. Depois do primeiro documento ela não volta atrás.
  if (!algumEmitido && o.faltaPreparo?.length) return { ...base, coluna: 'alocado', faltam: o.faltaPreparo }
  if (!algumEmitido && !o.faltaPreparo && !STATUS_FISCAL.has(o.status)) return { ...base, coluna: 'alocado', faltam: faltamSaida }
  return { ...base, coluna: 'trava_saida', faltam: faltamSaida }
}

/** "Deu problema" só conta se for o último toque do motorista (depois dele, cheguei/estou aqui/canhoto resolvem). */
export function problemaAberto(eventos: { tipo: string; detalhe: string | null; criado_em: string }[]): ProblemaOp | null {
  const toques = eventos.filter((e) => ['problema', 'cheguei', 'carregado', 'estou_aqui', 'chegou_cliente', 'descarregado', 'canhoto'].includes(e.tipo)).sort((a, b) => b.criado_em.localeCompare(a.criado_em))
  const ultimo = toques[0]
  return ultimo?.tipo === 'problema' ? { detalhe: ultimo.detalhe, criado_em: ultimo.criado_em } : null
}

/** O que a Operação entrega antes de o fiscal começar. Vazio = a carga passa sozinha para o fiscal. */
export function faltaParaFiscal(o: { pessoa_alocada_id?: string | null; veiculo_id?: string | null; tipoVeiculo?: string | null; carretas: number; notas: number; soNfse?: boolean }): string[] {
  const f: string[] = []
  if (!o.pessoa_alocada_id || !o.veiculo_id) f.push('Motorista e veículo')
  else if (/cavalo/i.test(o.tipoVeiculo ?? '') && o.carretas === 0) f.push('Carreta')
  if (o.notas === 0 && !o.soNfse) f.push('Nota do cliente')
  return f
}

export type FilaFiscal = 'operacao' | 'prontas' | 'emissao' | 'erro' | 'devolvidas' | 'baixa' | 'concluidas' | 'canceladas'
/** Fila do Fiscal pela MESMA posição do Quadro da Operação: as duas telas nunca discordam sobre com quem está a carga. */
export function filaDoFiscal(status: string, pos: PosicaoOperacao | null): FilaFiscal {
  if (status === 'cancelada') return 'canceladas'
  if (!pos) return 'concluidas'
  if (status === 'devolvida_pelo_fiscal') return 'devolvidas'
  switch (pos.coluna) {
    case 'travado': return 'erro'
    case 'para_assumir': case 'sem_motorista': case 'alocado': return 'operacao'
    case 'carregando':
      if (!pos.faltam.length) return 'concluidas'
      if (pos.faltam.includes('Nota do cliente') || pos.faltam.includes('Carreta')) return 'operacao'
      return pos.fiscalConcluidas > 0 ? 'emissao' : 'prontas'
    case 'trava_saida': return pos.fiscalConcluidas > 0 || status === 'em_emissao' ? 'emissao' : 'prontas'
    case 'trava_baixa': return 'baixa'
    default: return 'concluidas'
  }
}

/** Passo da esteira do serviço (0 Cotação, 1 Operação, 2 Fiscal, 3 Liberação, 4 Viagem) pela posição real, não pelo status. */
export function passoDaEsteira(pos: PosicaoOperacao | null): number {
  if (!pos) return 4
  if (pos.coluna === 'liberado') return pos.retomar ? 3 : 4
  if (pos.coluna === 'trava_saida' || (pos.coluna === 'carregando' && pos.faltam.length)) return 2
  if (pos.coluna === 'travado') return pos.fiscalConcluidas > 0 ? 2 : 1
  return ['para_assumir', 'sem_motorista', 'alocado'].includes(pos.coluna) ? 1 : 4
}
