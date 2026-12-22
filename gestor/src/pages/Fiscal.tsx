import XmlsContador from '../components/fiscal/XmlsContador'
import { confirmar } from '../lib/dialogo'
import { Fragment, useCallback, useEffect, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import RegrasFiscais, { type RegraFiscal } from '../components/operacao/RegrasFiscais'
import { supabase } from '@rbr/shared/supabaseClient'
import type { Database } from '@rbr/shared/database.types'
import { formatMoney, formatDateTime, STATUS_OPERACAO_LABEL } from '@rbr/shared/format'
import { PainelSobreposto } from '../components/PainelSobreposto'
import NavegacaoServico from '../components/NavegacaoServico'
import PassosServico from '../components/operacao/PassosServico'
import ContinuarCarga from '../components/operacao/ContinuarCarga'
import EsteiraEmissao, { DesfazerEPrazos, TrocaMotoristaVeiculo } from '../components/operacao/EsteiraEmissao'
import { useNumerosOperacoes } from '../lib/numeroServicoDb'
import { mostrarToast, tituloOperacao } from '../lib/toast'
import { mensagemClara } from '../lib/mensagemClara'
import { plural } from '../lib/plural'
import { JA_COLETOU } from '../lib/situacaoCarga'
import { CelulaColeta, DocsSaida } from '../components/operacao/CelulasCarga'
import { estiloDeteccao, rotuloDocumento } from '@rbr/shared/DocumentoCliente'
import ConferenciaEmissaoModal, { type TipoConferencia } from '../components/operacao/ConferenciaEmissaoModal'
import NfesCliente from '../components/operacao/NfesCliente'
import CiotEfrete from '../components/operacao/CiotEfrete'
import CartaoVpo from '../components/operacao/CartaoVpo'
import { useAoVivo } from '../lib/aoVivo'
import { filaDoFiscal, type FilaFiscal } from '../lib/quadros'
import { carregarPosicoes, type OpBase, type Posicao } from '../lib/posicaoDb'
import FiscalV3Painel from '../components/operacao/FiscalV3Painel'
import CartaoFiscalManual from '../components/operacao/CartaoFiscalManual'
import { FISCAL_V3_HABILITADO } from '../lib/fiscalV3'
import DemoFiscal from '../components/operacao/DemoFiscal'
import { modoDemonstracaoAtivo } from '../lib/modoDemonstracao'
import EventoFiscalModal, { type AcaoEventoFiscal } from '../components/operacao/EventoFiscalModal'
import FinalizarViagem from '../components/operacao/FinalizarViagem'
import CancelarDocumentoModal, {
  type TipoCancelamento,
  urlXmlCancelamento,
} from '../components/operacao/CancelarDocumentoModal'
import BaixarDocumentoFiscal from '../components/operacao/BaixarDocumentoFiscal'
import EmitirNfeProducaoModal from '../components/operacao/EmitirNfeProducaoModal'
import FaixaTeste, { PassoAPassoTeste } from '../components/FaixaTeste'
import { mostrarAvisoAguardandoCte, mostrarOrdemDocumentos, mostrarSeloHomologacao, testeEncerrado } from '../lib/avisos'
import SeloProcessando from '../components/SeloProcessando'
import { estaProcessando, useDocumentosAoVivo } from '../lib/useDocumentosAoVivo'
import { AvisoSompo, LinhaAverbacaoSompo, OrdemDocumentos } from '../components/operacao/AverbacaoSompo'
import { COLUNAS_AVERBACAO_RCV, sompoProcessando, type AverbacaoRcv } from '../lib/averbacaoSompo'

type Operacao = Database['public']['Tables']['operacoes']['Row']
type DocumentacaoOperacao = Pick<
  Database['public']['Tables']['documentacao_operacao']['Row'],
  | 'id'
  | 'operacao_id'
  | 'tipo'
  | 'status'
  | 'referencia'
  | 'numero_documento'
  | 'chave_acesso'
  | 'url_pdf'
  | 'emitido_em'
  | 'disponivel_para_agenciador'
  | 'mensagem_erro'
  | 'atualizado_em'
  | 'provedor'
  | 'ambiente'
  | 'encerrado_em'
  | 'encerramento_origem'
  | 'encerramento_erro'
  | 'exigido'
  | 'dispensa_motivo'
>
type StatusDocumentoFiscal = Database['public']['Enums']['status_documento_fiscal']
type TipoDocumentoFiscal = Database['public']['Enums']['tipo_documento_fiscal']

type OperacaoEnriquecida = Operacao & {
  modo_demonstracao?: boolean | null
  clienteNome?: string | null
  valorTotal?: number | null
  cidadeOrigem?: string | null
  ufOrigem?: string | null
  cidadeDestino?: string | null
  ufDestino?: string | null
  nfChaveAcesso?: string | null
}

// Tipos de documento fiscal exibidos nesta tela — a esteira também grava
// atm/wialon/apolice_seguro em documentacao_operacao, mas esses têm
// telas/fluxos próprios (AT&M/Wialon em monitoramento). Esta tela cobre
// CT-e, MDF-e e CIOT (a integração automatizada desses três ainda não
// existe — por ora eles são emitidos manualmente em portais externos e
// apenas registrados aqui, ver TIPOS_DOC_MANUAL) e NFS-e (emissão
// automatizada via Edge Function).
const TIPOS_EXIBIDOS: TipoDocumentoFiscal[] = ['cte', 'mdfe', 'ciot', 'nfse']

// Tipos que este app ainda não emite automaticamente: o gestor apenas
// registra aqui o que já foi emitido manualmente fora do sistema (site/portal
// do fornecedor), para manter o controle financeiro/documental. Por isso
// entram como ambiente 'producao' (documentos reais), não 'homologacao'.
const TIPOS_DOC_MANUAL: TipoDocumentoFiscal[] = ['cte', 'mdfe', 'ciot']

// Status que fazem sentido para um registro manual: emitido (já saiu do
// fornecedor) ou pendente (já solicitado, aguardando o fornecedor emitir).
// bloqueado/erro/cancelado pertencem ao fluxo automatizado futuro.
const STATUS_DOC_MANUAL_OPCOES: StatusDocumentoFiscal[] = ['emitido', 'pendente']

type DocumentoManualForm = {
  tipo: TipoDocumentoFiscal
  numero_documento: string
  chave_acesso: string
  provedor: string
  url_pdf: string
  emitido_em: string
  referencia: string
  status: StatusDocumentoFiscal
  disponivel_para_agenciador: boolean
}

function criarFormDocumentoManual(tipo: TipoDocumentoFiscal): DocumentoManualForm {
  return {
    tipo,
    numero_documento: '',
    chave_acesso: '',
    provedor: '',
    url_pdf: '',
    emitido_em: new Date().toISOString().slice(0, 10),
    referencia: '',
    status: 'emitido',
    disponivel_para_agenciador: false,
  }
}

const TIPO_DOC_LABEL: Record<TipoDocumentoFiscal, string> = {
  cte: 'CT-e',
  mdfe: 'MDF-e',
  nfse: 'NFS-e',
  ciot: 'CIOT',
  atm: 'Averbação do seguro',
  wialon: 'Rastreamento por satélite',
  apolice_seguro: 'Apólice de seguro',
  vpo: 'Vale-pedágio (VPO)',
  gr: 'Pesquisa GR',
  aet: 'AET (DNIT)',
}

const STATUS_DOC_LABEL: Record<StatusDocumentoFiscal, string> = {
  pendente: 'Pendente',
  emitido: 'Emitido',
  bloqueado: 'Bloqueado',
  erro: 'Erro',
  cancelado: 'Cancelado',
}

function statusDocBackground(status: StatusDocumentoFiscal): string {
  if (status === 'emitido') return 'var(--rbr-positive)'
  if (status === 'erro') return 'var(--rbr-danger)'
  if (status === 'bloqueado') return 'var(--rbr-gold)'
  if (status === 'cancelado') return 'var(--rbr-muted)'
  return 'var(--rbr-navy)' // pendente
}

const cardStyle = {
  borderColor: 'var(--rbr-border)',
  boxShadow: '0 1px 2px rgba(18,23,61,0.03), 0 6px 18px rgba(18,23,61,0.05)',
}

// Resposta das funções emitir-cte / emitir-nfse-intramunicipal.
type RespostaEmissao = {
  sucesso: boolean
  bloqueado?: boolean
  motivos?: string[]
  avisos?: string[]
  regras?: RegraFiscal[]
  erro?: string
  referencia?: string
  status?: string
  aviso?: string
}

type DetalheErro = { erro?: string; motivos?: string[]; avisos?: string[]; regras?: RegraFiscal[] }

// supabase-js, quando a Edge Function responde 4xx/5xx, devolve
// { data: null, error: FunctionsHttpError }. O corpo JSON que a função
// devolveu (com `erro`/`motivos`) não está em `error.message` — está em
// `error.context`, que é o objeto Response cru da chamada (confirmado no
// código-fonte de @supabase/functions-js: `throw new FunctionsHttpError(response)`,
// e a doc oficial lê com `await error.context.json()`). Por segurança,
// qualquer formato inesperado cai no fallback de error.message, sem nunca
// derrubar a tela.
async function extrairDetalheErroInvoke(error: unknown): Promise<DetalheErro> {
  try {
    const context = (error as { context?: unknown } | null | undefined)?.context
    if (context && typeof (context as Response).json === 'function') {
      const body = await (context as Response).json()
      if (body && typeof body === 'object') {
        const b = body as DetalheErro
        if (b.erro || (b.motivos && b.motivos.length > 0)) {
          return { erro: b.erro, motivos: b.motivos, avisos: b.avisos, regras: b.regras }
        }
      }
    } else if (context && typeof context === 'object') {
      const b = context as DetalheErro
      if (b.erro || (b.motivos && b.motivos.length > 0)) {
        return { erro: b.erro, motivos: b.motivos, avisos: b.avisos, regras: b.regras }
      }
    }
  } catch {
    // Corpo não veio como JSON válido (ou o stream já tinha sido consumido) —
    // cai no fallback abaixo em vez de quebrar a tela.
  }
  const mensagem = mensagemClara(error, 'Não consegui falar com o servidor. Tente de novo em instantes.')
  return { erro: mensagem }
}

export default function Fiscal() {
  const [params, setParams] = useSearchParams()
  const [operacoes, setOperacoes] = useState<OperacaoEnriquecida[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [docsPorOperacao, setDocsPorOperacao] = useState<Map<string, DocumentacaoOperacao[]>>(new Map())
  // Averbação RC-V (Sompo) do MDF-e, por operação (operacao_ciot_vpo.averbacao_rcv_*).
  const [rcvPorOperacao, setRcvPorOperacao] = useState<Map<string, AverbacaoRcv>>(new Map())
  const [emAndamento, setEmAndamento] = useState<Set<string>>(new Set())
  const [erroPorOperacao, setErroPorOperacao] = useState<Record<string, DetalheErro | null>>({})
  // Avisos "Regra da RBR" da última emissão que deu certo, por operação.
  const [avisosRbrPorOperacao, setAvisosRbrPorOperacao] = useState<Record<string, RegraFiscal[] | null>>({})
  // Resultado da NF-e de teste (só homologação), por operação.
  const [infoPorOperacao, setInfoPorOperacao] = useState<Record<string, string | null>>({})
  const [ambienteFiscal, setAmbienteFiscal] = useState<string | null>(null)
  // Card de conferência aberto antes de emitir CT-e/MDF-e.
  const [conferencia, setConferencia] = useState<{ op: OperacaoEnriquecida; tipo: TipoConferencia } | null>(null)
  // Eventos fiscais pós-emissão (carta de correção, trocar condutor). Cancelamento usa CancelarDocumentoModal.
  const [evento, setEvento] = useState<{ op: OperacaoEnriquecida; acao: AcaoEventoFiscal } | null>(null)
  // Cancelamento de MDF-e/CT-e/NF-e de teste (cancelar-documento-fiscal).
  const [cancelamento, setCancelamento] = useState<{
    op: OperacaoEnriquecida
    tipo: TipoCancelamento
    ambiente: string | null
    chave: string | null
  } | null>(null)
  // Link do XML de cancelamento devolvido pela Focus, por operação.
  const [xmlCancelamentoPorOperacao, setXmlCancelamentoPorOperacao] = useState<
    Record<string, { tipo: TipoCancelamento; url: string } | null>
  >({})
  const [toast, setToast] = useState<string | null>(null)
  // Resposta crua da Averba (aberta sob demanda), por operação.
  const [respostaAverba, setRespostaAverba] = useState<Record<string, string>>({})
  // NF-e de teste em PRODUÇÃO (emitir-nfe-teste-producao): modal de confirmação aberto e erro/motivos de bloqueio.
  const [nfeProducao, setNfeProducao] = useState<OperacaoEnriquecida | null>(null)
  const [erroNfeProducao, setErroNfeProducao] = useState<DetalheErro | null>(null)
  // NF-e cancelada nesta sessão: a função limpa a chave da cotação, mas o comprovante ainda pode ser baixado.
  const [nfeCanceladaPorOperacao, setNfeCanceladaPorOperacao] = useState<Record<string, boolean>>({})

  // Registro manual de CT-e/MDF-e/CIOT emitidos fora do sistema.
  const [formNovoDocOperacaoId, setFormNovoDocOperacaoId] = useState<string | null>(null)
  const [novoDocForm, setNovoDocForm] = useState<DocumentoManualForm>(criarFormDocumentoManual('cte'))
  const [editandoDocId, setEditandoDocId] = useState<string | null>(null)
  const [editDocForm, setEditDocForm] = useState<DocumentoManualForm>(criarFormDocumentoManual('cte'))
  const [salvandoDoc, setSalvandoDoc] = useState(false)
  const [erroDocPorOperacao, setErroDocPorOperacao] = useState<Record<string, string | null>>({})

  const carregarDocumentos = useCallback(async (operacaoIds: string[]) => {
    if (operacaoIds.length === 0) return
    const { data } = await supabase
      .from('documentacao_operacao')
      .select(
        'id, operacao_id, tipo, status, referencia, numero_documento, chave_acesso, url_pdf, emitido_em, disponivel_para_agenciador, mensagem_erro, atualizado_em, provedor, ambiente, encerrado_em, encerramento_origem, encerramento_erro, exigido, dispensa_motivo',
      )
      .in('operacao_id', operacaoIds)
    const { data: rcvs } = await supabase.from('operacao_ciot_vpo').select(COLUNAS_AVERBACAO_RCV).in('operacao_id', operacaoIds)

    setRcvPorOperacao((prev) => {
      const proximo = new Map(prev)
      for (const id of operacaoIds) proximo.delete(id)
      for (const r of rcvs ?? []) proximo.set(r.operacao_id, r)
      return proximo
    })
    setDocsPorOperacao((prev) => {
      const proximo = new Map(prev)
      for (const id of operacaoIds) proximo.set(id, [])
      for (const doc of data ?? []) {
        const lista = proximo.get(doc.operacao_id) ?? []
        lista.push(doc)
        proximo.set(doc.operacao_id, lista)
      }
      return proximo
    })
  }, [])

  const load = useCallback(async (quieto = false) => {
    if (!quieto) setLoading(true)
    setErrorMsg(null)
    const { data, error } = await supabase
      .from('operacoes')
      .select('*, clientes(razao_social, nome_fantasia), cotacoes(valor_total, cidade_origem, uf_origem, cidade_destino, uf_destino, nf_chave_acesso)')
      .order('created_at', { ascending: false })
      .limit(100)

    if (error) setErrorMsg(mensagemClara(error))

    const mapeadas: OperacaoEnriquecida[] = (data ?? []).map((op) => ({
      ...op,
      clienteNome: (op as any).clientes?.nome_fantasia ?? (op as any).clientes?.razao_social,
      valorTotal: (op as any).cotacoes?.valor_total ?? null,
      cidadeOrigem: (op as any).cotacoes?.cidade_origem ?? null,
      ufOrigem: (op as any).cotacoes?.uf_origem ?? null,
      cidadeDestino: (op as any).cotacoes?.cidade_destino ?? null,
      ufDestino: (op as any).cotacoes?.uf_destino ?? null,
      nfChaveAcesso: (op as any).cotacoes?.nf_chave_acesso ?? null,
    }))
    setOperacoes(mapeadas)
    setLoading(false)
    const { data: pf } = await supabase.from('parametros_fiscais').select('ambiente').eq('ativo', true).maybeSingle()
    setAmbienteFiscal(pf?.ambiente ?? null)
    await carregarDocumentos(mapeadas.map((op) => op.id))
  }, [carregarDocumentos])

  useEffect(() => {
    load()
  }, [load])

  // Status ao vivo: o robô do banco consulta a SEFAZ a cada minuto; a tela relê sozinha (Realtime, e a cada 10 s
  // enquanto houver documento processando). Sem botão "Atualizar status".
  const algumProcessando = Array.from(docsPorOperacao.entries()).some(
    ([opId, lista]) =>
      lista.some(estaProcessando) ||
      sompoProcessando(
        lista.find((d) => d.tipo === 'mdfe'),
        rcvPorOperacao.get(opId),
      ),
  )
  const recarregarDocsListados = useCallback(() => {
    if (operacoes) void carregarDocumentos(operacoes.map((op) => op.id))
  }, [operacoes, carregarDocumentos])
  useDocumentosAoVivo(null, algumProcessando, recarregarDocsListados)

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 4000)
    return () => clearTimeout(t)
  }, [toast])

  function marcarEmAndamento(chave: string, ativo: boolean) {
    setEmAndamento((prev) => {
      const proximo = new Set(prev)
      if (ativo) proximo.add(chave)
      else proximo.delete(chave)
      return proximo
    })
  }

  const NOME_DOC = { cte: 'CT-e', mdfe: 'MDF-e', nfse: 'NFS-e' } as const

  async function emitirDocumento(op: OperacaoEnriquecida, tipo: 'cte' | 'mdfe' | 'nfse') {
    const chave = `${op.id}:${tipo}`
    const funcao = tipo === 'cte' ? 'emitir-cte' : tipo === 'mdfe' ? 'emitir-mdfe' : 'emitir-nfse-intramunicipal'
    marcarEmAndamento(chave, true)
    setErroPorOperacao((prev) => ({ ...prev, [op.id]: null }))
    try {
      const { data, error } = await supabase.functions.invoke<RespostaEmissao>(funcao, {
        body: { operacao_id: op.id },
      })
      if (error) {
        const detalhe = await extrairDetalheErroInvoke(error)
        setErroPorOperacao((prev) => ({ ...prev, [op.id]: detalhe }))
        mostrarToast(`Emitir ${NOME_DOC[tipo]}: não deu certo. ${detalhe?.erro ?? 'Veja o motivo no card da operação.'}`, 'erro')
      } else if (data && data.sucesso === false) {
        setErroPorOperacao((prev) => ({ ...prev, [op.id]: { erro: data.erro, motivos: data.motivos, avisos: data.avisos, regras: data.regras } }))
        mostrarToast(`Emitir ${NOME_DOC[tipo]}: não deu certo. ${data.erro ?? 'Veja o motivo no card da operação.'}`, 'erro')
      } else if (data) {
        // Emitiu, mas com regra da RBR em aberto (ex.: destino de pagamento do motorista): mostra em amarelo.
        const avisosRbr = (data.regras ?? []).filter((r) => r.tipo === 'aviso' && r.origem === 'rbr')
        setAvisosRbrPorOperacao((prev) => ({ ...prev, [op.id]: avisosRbr.length > 0 ? avisosRbr : null }))
        mostrarToast(`${NOME_DOC[tipo]} enviado para autorização. Acompanhe o resultado no card da operação.`, 'sucesso')
      }
    } catch (e) {
      setErroPorOperacao((prev) => ({
        ...prev,
        [op.id]: { erro: mensagemClara(e, 'Não consegui emitir o documento agora. Tente de novo.') },
      }))
      mostrarToast(mensagemClara(e, 'Não consegui emitir o documento agora. Tente de novo.'), 'erro')
    } finally {
      marcarEmAndamento(chave, false)
      await carregarDocumentos([op.id])
    }
  }

  // Averbação do seguro (RCTR-C) na NS Tech/Averba: envia o XML do CT-e autorizado. O robô de status não
  // cuida disso; aqui o gestor vê o resultado e, se a Averba recusar, a resposta crua para diagnóstico.
  async function averbarCte(op: OperacaoEnriquecida) {
    const chave = `${op.id}:averbar`
    marcarEmAndamento(chave, true)
    setErroPorOperacao((prev) => ({ ...prev, [op.id]: null }))
    try {
      const { data, error } = await supabase.functions.invoke<{ sucesso: boolean; erro?: string; motivos?: string[]; numero_averbacao?: string | null }>(
        'enviar-averbacao',
        { body: { operacao_id: op.id } },
      )
      if (error) {
        const detalhe = await extrairDetalheErroInvoke(error)
        setErroPorOperacao((prev) => ({ ...prev, [op.id]: detalhe }))
      } else if (data && data.sucesso === false) {
        setErroPorOperacao((prev) => ({ ...prev, [op.id]: { erro: data.erro, motivos: data.motivos } }))
      } else if (data?.sucesso && !data.numero_averbacao) {
        setToast('Averbação enviada. A Averba não devolveu o número: confira a resposta e digite o número na conferência do MDF-e.')
      } else {
        setToast('CT-e averbado.')
      }
    } catch (e) {
      setErroPorOperacao((prev) => ({
        ...prev,
        [op.id]: { erro: mensagemClara(e, 'Não consegui enviar a averbação agora. Tente de novo.') },
      }))
    } finally {
      marcarEmAndamento(chave, false)
      await carregarDocumentos([op.id])
    }
  }

  async function verRespostaAverba(op: OperacaoEnriquecida) {
    if (respostaAverba[op.id] !== undefined) {
      setRespostaAverba((prev) => {
        const { [op.id]: _descartado, ...resto } = prev
        return resto
      })
      return
    }
    const { data } = await supabase
      .from('documentacao_operacao')
      .select('payload_resposta')
      .eq('operacao_id', op.id)
      .eq('tipo', 'atm')
      .maybeSingle()
    setRespostaAverba((prev) => ({ ...prev, [op.id]: JSON.stringify(data?.payload_resposta ?? null, null, 2) }))
  }

  // NF-e de teste (homologação): a RBR emite uma NF-e com os dados da cotação e, autorizada, a chave vai pra
  // cotação — é a nota que o CT-e de homologação cita (a SEFAZ-SP confere se ela existe).
  // Operação de teste: cancela na ordem exigida (MDF-e -> CT-e -> NF-e) pela cancelar-documento-fiscal.
  async function cancelarTudoTeste(op: OperacaoEnriquecida) {
    if (!op.eh_teste) return
    const docs = docsPorOperacao.get(op.id) ?? []
    const fila: Array<'mdfe' | 'cte' | 'nfe'> = []
    if (docs.find((d) => d.tipo === 'mdfe')?.status === 'emitido') fila.push('mdfe')
    if (docs.find((d) => d.tipo === 'cte')?.status === 'emitido') fila.push('cte')
    if (op.nfChaveAcesso) fila.push('nfe')
    if (fila.length === 0) {
      setInfoPorOperacao((m) => ({ ...m, [op.id]: 'Nada emitido para cancelar nesta operação de teste.' }))
      return
    }
    const nomes = { mdfe: 'MDF-e', cte: 'CT-e', nfe: 'NF-e' }
    if (!(await confirmar(`Cancelar na SEFAZ, nesta ordem: ${fila.map((t) => nomes[t]).join(' → ')}?\n\nA NF-e só cancela até 24 h depois da autorização.`, { sim: 'Cancelar documentos', nao: 'Voltar', perigo: true }))) return
    setErroPorOperacao((m) => ({ ...m, [op.id]: null }))
    const feitos: string[] = []
    for (const tipo of fila) {
      const { data, error } = await supabase.functions.invoke<{ sucesso?: boolean; erro?: string }>('cancelar-documento-fiscal', {
        body: {
          operacao_id: op.id,
          tipo,
          justificativa: 'Cancelamento de operacao de teste do sistema RBR (valor R$ 1,00)',
          confirmar: true,
        },
      })
      if (error || !data?.sucesso) {
        let msg = data?.erro ?? (error ? mensagemClara(error) : 'o servidor não explicou o motivo')
        const ctx = (error as { context?: Response } | null)?.context
        if (ctx && typeof ctx.json === 'function') {
          try { msg = (await ctx.json())?.erro ?? msg } catch { /* mantém msg */ }
        }
        setErroPorOperacao((m) => ({
          ...m,
          [op.id]: { erro: `${feitos.length ? `Cancelados: ${feitos.join(', ')}. ` : ''}Parou no ${nomes[tipo]}: ${msg}` },
        }))
        await load()
        return
      }
      feitos.push(nomes[tipo])
    }
    setInfoPorOperacao((m) => ({ ...m, [op.id]: `Teste cancelado na SEFAZ: ${feitos.join(' → ')}.` }))
    await load()
  }

  async function nfeTeste(op: OperacaoEnriquecida, acao: 'emitir' | 'consultar') {
    const chave = `${op.id}:nfe-teste:${acao}`
    marcarEmAndamento(chave, true)
    setErroPorOperacao((prev) => ({ ...prev, [op.id]: null }))
    setInfoPorOperacao((prev) => ({ ...prev, [op.id]: null }))
    try {
      const { data, error } = await supabase.functions.invoke<{
        sucesso: boolean
        erro?: string
        motivos?: string[]
        status?: string
        mensagem_sefaz?: string
        chave?: string | null
        gravada_na_cotacao?: boolean
        aviso?: string
      }>('emitir-nfe-teste', { body: { operacao_id: op.id, acao } })
      if (error) {
        const detalhe = await extrairDetalheErroInvoke(error)
        setErroPorOperacao((prev) => ({ ...prev, [op.id]: detalhe }))
      } else if (data && data.sucesso === false) {
        setErroPorOperacao((prev) => ({ ...prev, [op.id]: { erro: data.erro, motivos: data.motivos } }))
      } else if (data) {
        const texto =
          acao === 'emitir'
            ? (data.aviso ?? 'NF-e de teste enviada.')
            : data.gravada_na_cotacao
              ? `NF-e de teste autorizada — chave ${data.chave} gravada na cotação. Agora o CT-e pode ser emitido citando ela.`
              : `NF-e de teste: ${data.status ?? 'sem status'}${data.mensagem_sefaz ? ` — ${data.mensagem_sefaz}` : ''}`
        setInfoPorOperacao((prev) => ({ ...prev, [op.id]: texto }))
      }
    } catch (e) {
      setErroPorOperacao((prev) => ({
        ...prev,
        [op.id]: { erro: mensagemClara(e, 'Não consegui emitir a NF-e de teste agora. Tente de novo.') },
      }))
    } finally {
      marcarEmAndamento(chave, false)
    }
  }

  // NF-e de teste em PRODUÇÃO: nota REAL de R$ 1,00 da RBR para ela mesma, para o teste ponta a ponta do CT-e.
  // Autorizada (ao consultar), a função grava a chave em cotacoes.nf_chave_acesso.
  async function nfeTesteProducao(op: OperacaoEnriquecida, acao: 'emitir' | 'consultar') {
    const chave = `${op.id}:nfe-producao:${acao}`
    marcarEmAndamento(chave, true)
    if (acao === 'emitir') setErroNfeProducao(null)
    else setErroPorOperacao((prev) => ({ ...prev, [op.id]: null }))
    setInfoPorOperacao((prev) => ({ ...prev, [op.id]: null }))
    const mostrarErro = (detalhe: DetalheErro) =>
      acao === 'emitir' ? setErroNfeProducao(detalhe) : setErroPorOperacao((prev) => ({ ...prev, [op.id]: detalhe }))
    try {
      const { data, error } = await supabase.functions.invoke<{
        sucesso: boolean
        erro?: string
        motivos?: string[]
        status?: string
        status_sefaz?: string
        mensagem_sefaz?: string
        numero?: string | number | null
        serie?: string | number | null
        chave?: string | null
        gravada_na_cotacao?: boolean
        aviso?: string
      }>('emitir-nfe-teste-producao', {
        body: acao === 'emitir' ? { operacao_id: op.id, acao, confirmar: true } : { operacao_id: op.id, acao },
      })
      if (error) {
        mostrarErro(await extrairDetalheErroInvoke(error))
      } else if (data && data.sucesso === false) {
        mostrarErro({ erro: data.erro, motivos: data.motivos })
      } else if (data) {
        if (acao === 'emitir') {
          setNfeProducao(null)
          setInfoPorOperacao((prev) => ({ ...prev, [op.id]: data.aviso ?? 'NF-e de teste (produção) enviada.' }))
        } else {
          const partes = [
            `NF-e (produção): ${data.status ?? 'sem status'}`,
            data.numero != null ? `nº ${data.numero}` : null,
            data.serie != null ? `série ${data.serie}` : null,
            data.chave ? `chave ${data.chave}` : null,
          ].filter(Boolean)
          const texto = `${partes.join(' — ')}${data.mensagem_sefaz ? ` (${data.mensagem_sefaz})` : ''}${
            data.gravada_na_cotacao ? '. Chave gravada na cotação; o CT-e já pode citar esta nota.' : ''
          }`
          setInfoPorOperacao((prev) => ({ ...prev, [op.id]: texto }))
          if (data.gravada_na_cotacao && data.chave) {
            setOperacoes((prev) => prev?.map((o) => (o.id === op.id ? { ...o, nfChaveAcesso: data.chave } : o)) ?? prev)
            setNfeCanceladaPorOperacao((prev) => ({ ...prev, [op.id]: false }))
          }
        }
      }
    } catch (e) {
      mostrarErro({ erro: mensagemClara(e, 'Não consegui emitir a NF-e de teste agora. Tente de novo.') })
    } finally {
      marcarEmAndamento(chave, false)
    }
  }

  function abrirFormNovoDocumento(opId: string, tipoInicial: TipoDocumentoFiscal) {
    setFormNovoDocOperacaoId(opId)
    setNovoDocForm(criarFormDocumentoManual(tipoInicial))
    setErroDocPorOperacao((prev) => ({ ...prev, [opId]: null }))
  }

  function fecharFormNovoDocumento(opId: string) {
    setFormNovoDocOperacaoId(null)
    setErroDocPorOperacao((prev) => ({ ...prev, [opId]: null }))
  }

  async function salvarNovoDocumento(op: OperacaoEnriquecida) {
    if (!novoDocForm.numero_documento.trim()) {
      setErroDocPorOperacao((prev) => ({ ...prev, [op.id]: 'Informe o número do documento.' }))
      return
    }
    setSalvandoDoc(true)
    setErroDocPorOperacao((prev) => ({ ...prev, [op.id]: null }))
    const { error } = await supabase.from('documentacao_operacao').insert({
      operacao_id: op.id,
      tipo: novoDocForm.tipo,
      numero_documento: novoDocForm.numero_documento.trim(),
      chave_acesso: novoDocForm.chave_acesso.trim() || null,
      provedor: novoDocForm.provedor.trim() || null,
      url_pdf: novoDocForm.url_pdf.trim() || null,
      emitido_em: novoDocForm.emitido_em ? new Date(`${novoDocForm.emitido_em}T00:00:00`).toISOString() : null,
      referencia: novoDocForm.referencia.trim() || null,
      status: novoDocForm.status,
      disponivel_para_agenciador: novoDocForm.disponivel_para_agenciador,
      // Registro manual de um documento real, emitido fora do sistema —
      // nunca 'homologacao' (o default da tabela), que é reservado aos
      // testes do fluxo automatizado.
      ambiente: 'producao',
    })
    setSalvandoDoc(false)
    if (error) {
      setErroDocPorOperacao((prev) => ({ ...prev, [op.id]: mensagemClara(error) }))
      return
    }
    setFormNovoDocOperacaoId(null)
    await carregarDocumentos([op.id])
  }

  function iniciarEdicaoDocumento(doc: DocumentacaoOperacao) {
    setEditandoDocId(doc.id)
    setEditDocForm({
      tipo: doc.tipo,
      numero_documento: doc.numero_documento ?? '',
      chave_acesso: doc.chave_acesso ?? '',
      provedor: doc.provedor ?? '',
      url_pdf: doc.url_pdf ?? '',
      emitido_em: doc.emitido_em ? doc.emitido_em.slice(0, 10) : '',
      referencia: doc.referencia ?? '',
      status: doc.status === 'pendente' ? 'pendente' : 'emitido',
      disponivel_para_agenciador: doc.disponivel_para_agenciador,
    })
    setErroDocPorOperacao((prev) => ({ ...prev, [doc.operacao_id]: null }))
  }

  function cancelarEdicaoDocumento(opId: string) {
    setEditandoDocId(null)
    setErroDocPorOperacao((prev) => ({ ...prev, [opId]: null }))
  }

  async function salvarEdicaoDocumento(op: OperacaoEnriquecida, docId: string) {
    if (!editDocForm.numero_documento.trim()) {
      setErroDocPorOperacao((prev) => ({ ...prev, [op.id]: 'Informe o número do documento.' }))
      return
    }
    setSalvandoDoc(true)
    setErroDocPorOperacao((prev) => ({ ...prev, [op.id]: null }))
    const { error } = await supabase
      .from('documentacao_operacao')
      .update({
        numero_documento: editDocForm.numero_documento.trim(),
        chave_acesso: editDocForm.chave_acesso.trim() || null,
        provedor: editDocForm.provedor.trim() || null,
        url_pdf: editDocForm.url_pdf.trim() || null,
        emitido_em: editDocForm.emitido_em ? new Date(`${editDocForm.emitido_em}T00:00:00`).toISOString() : null,
        referencia: editDocForm.referencia.trim() || null,
        status: editDocForm.status,
        disponivel_para_agenciador: editDocForm.disponivel_para_agenciador,
        atualizado_em: new Date().toISOString(),
      })
      .eq('id', docId)
    setSalvandoDoc(false)
    if (error) {
      setErroDocPorOperacao((prev) => ({ ...prev, [op.id]: mensagemClara(error) }))
      return
    }
    setEditandoDocId(null)
    await carregarDocumentos([op.id])
  }

  async function excluirDocumento(op: OperacaoEnriquecida, docId: string) {
    const confirmado = await confirmar(
      'Excluir este documento registrado manualmente? Esta ação não pode ser desfeita.',
    )
    if (!confirmado) return
    setSalvandoDoc(true)
    setErroDocPorOperacao((prev) => ({ ...prev, [op.id]: null }))
    const { error } = await supabase.from('documentacao_operacao').delete().eq('id', docId)
    setSalvandoDoc(false)
    if (error) {
      setErroDocPorOperacao((prev) => ({ ...prev, [op.id]: mensagemClara(error) }))
      return
    }
    await carregarDocumentos([op.id])
  }

  useAoVivo(() => void load(true))

  const lista = operacoes ?? []
  const numeroDe = useNumerosOperacoes(lista.map((o) => o.id))

  // Fila do Fiscal (visual aprovado): classifica pelo status da operação e pelos documentos já carregados.
  const FILAS_FISCAL: { id: FilaFiscal; rotulo: string }[] = [
    { id: 'prontas', rotulo: 'Prontas para emitir' },
    { id: 'emissao', rotulo: 'Em emissão' },
    { id: 'erro', rotulo: 'Com erro' },
    { id: 'baixa', rotulo: 'Encerrar MDF-e' },
    { id: 'devolvidas', rotulo: 'Devolvidas à operação' },
    { id: 'operacao', rotulo: 'Ainda com a Operação' },
    { id: 'concluidas', rotulo: 'Concluídas' },
  ]
  const [filaFiscal, setFilaFiscal] = useState<FilaFiscal | null>(null)
  // Com quem está cada carga: a mesma conta do Quadro da Operação. Relê quando a lista ou os documentos mudam.
  const [posicoes, setPosicoes] = useState<Map<string, Posicao> | null>(null)
  useEffect(() => {
    if (!operacoes) return
    let vivo = true
    void carregarPosicoes(operacoes as unknown as OpBase[]).then((m) => { if (vivo) setPosicoes(m) })
    return () => { vivo = false }
  }, [operacoes, docsPorOperacao])
  const filaDe = (o: OperacaoEnriquecida) => posicoes ? filaDoFiscal(o.status as string, posicoes.get(o.id)?.pos ?? null) : null
  const contFiscal = (f: FilaFiscal) => lista.filter((o) => filaDe(o) === f).length
  const opAbertaId = params.get('op')
  // Quem o Fiscal resolve vem primeiro; o que espera a Operação e o que terminou ficam no fim.
  const ORDEM_FILA: FilaFiscal[] = ['erro', 'prontas', 'emissao', 'baixa', 'devolvidas', 'operacao', 'concluidas']
  const ordemFila = (o: OperacaoEnriquecida) => { const f = filaDe(o); return f ? ORDEM_FILA.indexOf(f) : ORDEM_FILA.length }
  const listaFiscal = lista.filter((o) => o.id !== opAbertaId && (filaFiscal === null || filaDe(o) === filaFiscal))
    .sort((a, b) => ordemFila(a) - ordemFila(b))
  // Duas vistas da mesma fila, como em Operações: Lista (padrão) ou Quadro.
  const emQuadro = params.get('vista') === 'quadro'
  const verComo = (v: 'lista' | 'quadro') => setParams((p) => { const n = new URLSearchParams(p); if (v === 'quadro') n.set('vista', v); else n.delete('vista'); return n }, { replace: true })
  const abrirNoFiscal = (id: string) => setParams((p) => { const n = new URLSearchParams(p); n.set('op', id); return n }, { replace: true })
  const [nomesMotoristas, setNomesMotoristas] = useState<Map<string, string>>(new Map())
  useEffect(() => {
    const ids = [...new Set((operacoes ?? []).map((o) => o.pessoa_alocada_id).filter((x): x is string => !!x))]
    if (ids.length) void supabase.from('pessoas').select('id, nome').in('id', ids).then(({ data }) => setNomesMotoristas(new Map((data ?? []).map((x) => [x.id, x.nome ?? '']))))
  }, [operacoes])
  // O que importa para quem emite: a próxima ação, os documentos pelo nome e para quando é.
  function dadosFiscal(o: OperacaoEnriquecida) {
    const p = posicoes?.get(o.id), pos = p?.pos ?? null, fila = filaDe(o)
    const docs = docsPorOperacao.get(o.id) ?? []
    const NOME: Record<string, string> = { cte: 'CT-e', vpo: 'Vale-pedágio', ciot: 'CIOT', mdfe: 'MDF-e' }
    const erros = fila === 'erro' ? docs.filter((d) => d.status === 'erro' || d.status === 'bloqueado').map((d) => NOME[d.tipo] ?? '') : []
    const carregando = pos?.coluna === 'carregando'
    const [fazer, cor] =
      fila === 'erro' ? [pos?.travado ? `${pos.travado.motivo} · com ${pos.travado.dono}` : 'Documento com erro', '#b42318']
      : fila === 'prontas' ? [carregando ? 'Urgente: o motorista já está carregando' : 'Pronta para emitir', carregando ? '#b42318' : 'var(--ac-texto)']
      : fila === 'emissao' ? [`${carregando ? 'Urgente, já está carregando. ' : ''}Falta emitir: ${pos?.faltam.join(', ')}`, carregando ? '#b42318' : 'var(--ac-texto)']
      : fila === 'baixa' ? ['Encerrar o MDF-e', 'var(--ac-texto)']
      : fila === 'devolvidas' ? ['Devolvida à Operação', '#8a5a00']
      : fila === 'operacao' ? [`Esperando a Operação: ${(pos?.faltam.length ? pos.faltam.join(', ') : 'motorista').toLowerCase()}`, 'var(--mudo)']
      : [pos?.retomar ? 'Emitida, voltou para a Operação' : 'Concluída', '#1a6b3c']
    const mostraDocs = !!pos && (['prontas', 'emissao', 'erro'].includes(fila ?? '') || pos.retomar)
    return {
      fazer, cor, agir: fila === 'prontas' || fila === 'emissao', motorista: nomesMotoristas.get(o.pessoa_alocada_id ?? '') ?? null, placa: p?.placa ?? 'sem veículo', jaColetou: pos ? JA_COLETOU.has(pos.coluna) : true,
      docs: mostraDocs ? <DocsSaida faltam={pos.faltam} erros={erros} /> : null,
    }
  }
  const cargaFiscal = (o: OperacaoEnriquecida) => (
    <span className="block min-w-0">
      <b className="block text-[14px] truncate" style={{ color: 'var(--tinta)' }}>{o.clienteNome ?? 'Cliente a confirmar'}<span className="ml-1.5 text-[12px] font-normal" style={{ color: 'var(--mudo)' }}>{numeroDe(o.id)}{o.eh_teste ? ' · teste' : ''}</span></b>
      <span className="block text-[13px] truncate" style={{ color: 'var(--mudo)' }}>{o.cidadeOrigem ?? '?'}/{o.ufOrigem ?? '?'} → {o.cidadeDestino ?? '?'}/{o.ufDestino ?? '?'}</span>
    </span>
  )

  // Painel do Fiscal: /fiscal?op=<id> abre a operação por cima da lista (mesmo padrão do painel da Operação).
  const opAberta = opAbertaId ? lista.find((o) => o.id === opAbertaId) ?? null : null
  function fecharPainelFiscal() {
    setParams(
      (prev) => {
        const n = new URLSearchParams(prev)
        n.delete('op')
        return n
      },
      { replace: true },
    )
  }

  // B3: o que é da operação aberta (esteira, devolver, referências) entra DENTRO do card dela, junto dos botões de emitir.
  const renderCard = (op: OperacaoEnriquecida, dentro?: ReactNode) => {
      const docs = docsPorOperacao.get(op.id) ?? []
      // Modo de demonstração (operação de teste + homologação + marca): só CIOT e vale-pedágio, nada do resto da aba.
      if (modoDemonstracaoAtivo(op, docs)) {
        return (
          <div key={op.id} className="bg-white border rounded-[20px] p-[18px]" style={cardStyle}>
            <DemoFiscal operacaoId={op.id} docs={docs.map((d) => ({ tipo: d.tipo, status: d.status, exigido: d.exigido, dispensa_motivo: d.dispensa_motivo, conferencia_status: null }))} resumo={{ cliente: op.clienteNome, frete: op.valorTotal }} onMudou={() => void carregarDocumentos([op.id])} />
          </div>
        )
      }
      const docsExibidos = TIPOS_EXIBIDOS.map((tipo) => docs.find((d) => d.tipo === tipo)).filter(
        (d): d is DocumentacaoOperacao => Boolean(d),
      )
      const docCte = docs.find((d) => d.tipo === 'cte')
      const docMdfe = docs.find((d) => d.tipo === 'mdfe')
      const erroCard = erroPorOperacao[op.id]
      const infoCard = infoPorOperacao[op.id]
      const xmlCancelamento = xmlCancelamentoPorOperacao[op.id]
      const nfeCancelada = nfeCanceladaPorOperacao[op.id] === true
      // Tarefa 6: só o botão do documento detectado pela origem/destino (IBGE).
      const tipoDoc = op.tipo_documento_cliente
      const ofereceCteMdfe = tipoDoc === 'cte_mdfe'
      // Aba Fiscal v3 (flag desligada por padrao): operacao REAL com CIOT/VPO manuais mostra so o cartao manual; DEMO e teste ficam como estao.
      const fiscalManualV3 = FISCAL_V3_HABILITADO && !modoDemonstracaoAtivo(op, docs) && op.eh_teste !== true
      const ofereceNfse = tipoDoc === 'nfse'

      // Aba Fiscal v3 igual a previa aprovada: 4 cartoes clicaveis e uma visao por cartao. Mesmas rotinas de emitir/cancelar/evento da tela (so o desenho muda).
      if (fiscalManualV3 && ofereceCteMdfe) {
        return (
          <div key={op.id} className="bg-white border rounded-[20px] p-[18px]" style={cardStyle}>
            <FiscalV3Painel
              operacaoId={op.id}
              status={op.status as string}
              entregueEm={op.entregue_em ?? null}
              clienteNome={op.clienteNome ?? null}
              valorTotal={op.valorTotal ?? null}
              cidadeOrigem={op.cidadeOrigem} ufOrigem={op.ufOrigem} cidadeDestino={op.cidadeDestino} ufDestino={op.ufDestino}
              rcv={rcvPorOperacao.get(op.id) ?? null}
              respostaAverba={respostaAverba[op.id]}
              ocupado={(chave) => emAndamento.has(chave)}
              onEmitir={(tipo) => setConferencia({ op, tipo })}
              onCancelar={(tipo, ambiente, chave) => setCancelamento({ op, tipo, ambiente: (ambiente ?? 'producao') as never, chave })}
              onCartaCorrecao={() => setEvento({ op, acao: 'carta_correcao_cte' })}
              onTrocarCondutor={() => setEvento({ op, acao: 'incluir_condutor_mdfe' })}
              onAverbar={() => void averbarCte(op)}
              onVerRespostaAverba={() => void verRespostaAverba(op)}
              onMudou={() => void carregarDocumentos([op.id])}
              onDevolvida={() => void load()}
            />
          </div>
        )
      }

      const chaveCte = `${op.id}:cte`
      const chaveMdfe = `${op.id}:mdfe`
      const chaveNfse = `${op.id}:nfse`

      const tiposDisponiveisParaRegistro = TIPOS_DOC_MANUAL.filter(
        (tipo) => !docs.some((d) => d.tipo === tipo),
      )
      const formNovoDocAberto = formNovoDocOperacaoId === op.id
      const erroDoc = erroDocPorOperacao[op.id]

      return (
        <div key={op.id} className="bg-white border rounded-[20px] p-[18px] flex flex-col gap-3" style={cardStyle}>
          {dentro}
          {op.eh_teste && testeEncerrado({ nfeChave: op.nfChaveAcesso, cte: docCte, mdfe: docMdfe }) && (
            <div className="text-xs font-semibold rounded-lg px-3 py-2" style={{ background: 'var(--rbr-muted-bg)', color: 'var(--rbr-muted)' }}>
              Operação de teste · Teste encerrado (documentos cancelados)
            </div>
          )}
          {op.eh_teste && !testeEncerrado({ nfeChave: op.nfChaveAcesso, cte: docCte, mdfe: docMdfe }) && (
            <div className="flex flex-col gap-2 rounded-lg p-2.5 border" style={{ borderColor: 'var(--rbr-danger)' }}>
              <FaixaTeste />
              <PassoAPassoTeste
                nfe={Boolean(op.nfChaveAcesso)}
                cte={docCte?.status ?? null}
                atm={docs.find((d) => d.tipo === 'atm')?.status ?? null}
                mdfe={docMdfe?.status ?? null}
              />
              <div>
                <button
                  onClick={() => void cancelarTudoTeste(op)}
                  className="text-xs font-bold px-3.5 py-2 rounded-lg text-white"
                  style={{ background: 'var(--rbr-danger)' }}
                >
                  Cancelar tudo do teste
                </button>
              </div>
            </div>
          )}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="text-[15px] font-bold">{op.clienteNome ?? 'Cliente a confirmar'}</div>
            {op.valorTotal != null && <div className="text-sm font-bold">{formatMoney(op.valorTotal)}</div>}
          </div>
          <div className="text-xs text-[color:var(--rbr-muted)]">
            {op.cidadeOrigem ?? '?'}/{op.ufOrigem ?? '?'} → {op.cidadeDestino ?? '?'}/{op.ufDestino ?? '?'}
          </div>
          <div className="text-xs rounded-lg px-3 py-2 font-semibold" style={estiloDeteccao(tipoDoc)}>
            Documento ao cliente: {rotuloDocumento(tipoDoc)}
            {op.tipo_documento_aviso ? ` · ${op.tipo_documento_aviso}` : ''}
          </div>

          {ofereceCteMdfe && (
            <div className="flex flex-col gap-1.5">
              {mostrarOrdemDocumentos(docCte, docs.find((d) => d.tipo === 'atm'), docMdfe, rcvPorOperacao.get(op.id)?.averbacao_rcv_status) && (
              <OrdemDocumentos
                cte={docCte}
                atm={docs.find((d) => d.tipo === 'atm')}
                mdfe={docMdfe}
                rcv={rcvPorOperacao.get(op.id)}
              />
              )}
              <AvisoSompo mdfe={docMdfe} rcv={rcvPorOperacao.get(op.id)} />
            </div>
          )}

          {docsExibidos.length > 0 && (
            <div className="flex flex-col gap-2">
              {docsExibidos.map((doc) => {
                const documentoManual = TIPOS_DOC_MANUAL.includes(doc.tipo)
                const emEdicao = editandoDocId === doc.id
                return (
                  <div key={doc.tipo} className="flex flex-col gap-1.5">
                    {emEdicao ? (
                      <div
                        className="flex flex-col gap-2 bg-white rounded-lg p-2.5 border"
                        style={{ borderColor: 'var(--rbr-border)' }}
                      >
                        <div className="text-xs font-bold">{TIPO_DOC_LABEL[doc.tipo]} — editar registro manual</div>
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            placeholder="Número do documento"
                            value={editDocForm.numero_documento}
                            onChange={(e) => setEditDocForm((f) => ({ ...f, numero_documento: e.target.value }))}
                            className="border rounded-lg px-2.5 py-1.5 text-xs outline-none"
                            style={{ borderColor: 'var(--rbr-border)' }}
                          />
                          <input
                            placeholder="Chave de acesso (opcional)"
                            value={editDocForm.chave_acesso}
                            onChange={(e) => setEditDocForm((f) => ({ ...f, chave_acesso: e.target.value }))}
                            className="border rounded-lg px-2.5 py-1.5 text-xs outline-none"
                            style={{ borderColor: 'var(--rbr-border)' }}
                          />
                          <input
                            placeholder="Provedor / portal usado"
                            value={editDocForm.provedor}
                            onChange={(e) => setEditDocForm((f) => ({ ...f, provedor: e.target.value }))}
                            className="border rounded-lg px-2.5 py-1.5 text-xs outline-none"
                            style={{ borderColor: 'var(--rbr-border)' }}
                          />
                          <input
                            placeholder="Link do PDF / comprovante (opcional)"
                            value={editDocForm.url_pdf}
                            onChange={(e) => setEditDocForm((f) => ({ ...f, url_pdf: e.target.value }))}
                            className="border rounded-lg px-2.5 py-1.5 text-xs outline-none"
                            style={{ borderColor: 'var(--rbr-border)' }}
                          />
                          <input
                            type="date"
                            value={editDocForm.emitido_em}
                            onChange={(e) => setEditDocForm((f) => ({ ...f, emitido_em: e.target.value }))}
                            className="border rounded-lg px-2.5 py-1.5 text-xs outline-none"
                            style={{ borderColor: 'var(--rbr-border)' }}
                          />
                          <select
                            value={editDocForm.status}
                            onChange={(e) =>
                              setEditDocForm((f) => ({ ...f, status: e.target.value as StatusDocumentoFiscal }))
                            }
                            className="border rounded-lg px-2.5 py-1.5 text-xs outline-none"
                            style={{ borderColor: 'var(--rbr-border)' }}
                          >
                            {STATUS_DOC_MANUAL_OPCOES.map((s) => (
                              <option key={s} value={s}>
                                {STATUS_DOC_LABEL[s]}
                              </option>
                            ))}
                          </select>
                        </div>
                        <textarea
                          placeholder="Referência / observações (opcional)"
                          value={editDocForm.referencia}
                          onChange={(e) => setEditDocForm((f) => ({ ...f, referencia: e.target.value }))}
                          className="border rounded-lg px-2.5 py-1.5 text-xs outline-none resize-none"
                          style={{ borderColor: 'var(--rbr-border)' }}
                          rows={2}
                        />
                        <label className="flex items-center gap-2 text-[11px] text-[color:var(--rbr-muted)]">
                          <input
                            type="checkbox"
                            checked={editDocForm.disponivel_para_agenciador}
                            onChange={(e) =>
                              setEditDocForm((f) => ({ ...f, disponivel_para_agenciador: e.target.checked }))
                            }
                          />
                          Disponibilizar este documento para o agenciador
                        </label>
                        <div className="flex gap-2 flex-wrap">
                          <button
                            onClick={() => salvarEdicaoDocumento(op, doc.id)}
                            disabled={salvandoDoc}
                            className="text-xs font-bold px-3 py-1.5 rounded-lg disabled:opacity-60"
                            style={{ background: 'var(--rbr-navy)', color: '#fff' }}
                          >
                            {salvandoDoc ? 'Salvando…' : 'Salvar'}
                          </button>
                          <button
                            onClick={() => cancelarEdicaoDocumento(op.id)}
                            disabled={salvandoDoc}
                            className="text-xs font-bold px-3 py-1.5 rounded-lg border disabled:opacity-60"
                            style={{ borderColor: 'var(--rbr-navy)', color: 'var(--rbr-navy)' }}
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold w-14 flex-shrink-0">{TIPO_DOC_LABEL[doc.tipo]}</span>
                          {estaProcessando(doc) ? (
                            <SeloProcessando />
                          ) : (
                            <span
                              className="text-[11px] font-bold uppercase tracking-wide text-white px-2.5 py-1 rounded-full"
                              style={{ background: statusDocBackground(doc.status) }}
                            >
                              {STATUS_DOC_LABEL[doc.status]}
                            </span>
                          )}
                          {doc.numero_documento && (
                            <span className="text-[11px] text-[color:var(--rbr-muted)]">
                              Nº {doc.numero_documento}
                            </span>
                          )}
                          {doc.provedor && (
                            <span className="text-[11px] text-[color:var(--rbr-muted)]">via {doc.provedor}</span>
                          )}
                          {doc.atualizado_em && (
                            <span className="text-[11px] text-[color:var(--rbr-muted)]">
                              atualizado em {formatDateTime(doc.atualizado_em)}
                            </span>
                          )}
                          {mostrarSeloHomologacao(doc) && (
                            <span
                              className="text-[11px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full"
                              style={{ background: 'var(--rbr-warning-bg)', color: 'var(--rbr-navy-dark)' }}
                              title="Emitido no ambiente de testes do provedor — não tem validade fiscal."
                            >
                              Homologação — sem validade fiscal
                            </span>
                          )}
                          {(doc.tipo === 'cte' || doc.tipo === 'mdfe') &&
                            (doc.status === 'emitido' || doc.status === 'cancelado') &&
                            doc.referencia && (
                              <BaixarDocumentoFiscal operacaoId={op.id} tipo={doc.tipo} chave={doc.chave_acesso} />
                            )}
                          {documentoManual && (
                            <span className="flex gap-2 ml-auto">
                              <button
                                onClick={() => iniciarEdicaoDocumento(doc)}
                                className="text-[11px] font-bold underline"
                                style={{ color: 'var(--rbr-navy)' }}
                              >
                                Editar
                              </button>
                              <button
                                onClick={() => excluirDocumento(op, doc.id)}
                                disabled={salvandoDoc}
                                className="text-[11px] font-bold underline disabled:opacity-60"
                                style={{ color: 'var(--rbr-danger)' }}
                              >
                                Excluir
                              </button>
                            </span>
                          )}
                        </div>
                        {(doc.status === 'bloqueado' || doc.status === 'erro') && doc.mensagem_erro && (
                          <div
                            className="text-[11px] rounded-lg px-3 py-2"
                            style={{
                              background: doc.status === 'erro' ? '#FBE9E9' : 'var(--rbr-warning-bg)',
                              color: doc.status === 'erro' ? 'var(--rbr-danger)' : 'var(--rbr-navy-dark)',
                            }}
                          >
                            {doc.mensagem_erro}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )
              })}
            </div>
          )}

          {/* Averbação do seguro (NS Tech/Averba): depende do CT-e autorizado e alimenta o MDF-e. */}
          {docCte && (() => {
            const docAtm = docs.find((d) => d.tipo === 'atm')
            const cteAutorizado = docCte.status === 'emitido'
            const averbado = docAtm?.status === 'emitido'
            const emProducao = docCte.ambiente !== 'homologacao'
            const rotulo = averbado
              ? 'Averbado'
              : !cteAutorizado
                ? 'Aguardando CT-e'
                : docAtm?.status === 'erro'
                  ? 'Erro'
                  : docAtm?.status === 'bloqueado'
                    ? 'Bloqueado'
                    : 'Pendente'
            const cor = averbado ? '#137A45' : docAtm?.status === 'erro' ? 'var(--rbr-danger)' : 'var(--rbr-navy)'
            const ocupado = emAndamento.has(`${op.id}:averbar`)
            return (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold w-14 flex-shrink-0">Averb.</span>
                  <span className="text-[11px] font-bold uppercase tracking-wide text-white px-2.5 py-1 rounded-full" style={{ background: cor }}>
                    {rotulo}
                  </span>
                  {docAtm?.numero_documento && (
                    <span className="text-[11px] text-[color:var(--rbr-muted)]">Nº {docAtm.numero_documento}</span>
                  )}
                  <span className="text-[11px] text-[color:var(--rbr-muted)]">seguro RCTR-C · NS Tech/Averba</span>
                  {docAtm?.atualizado_em && (
                    <span className="text-[11px] text-[color:var(--rbr-muted)]">atualizado em {formatDateTime(docAtm.atualizado_em)}</span>
                  )}
                  {cteAutorizado && !averbado && emProducao && (
                    <button
                      onClick={() => averbarCte(op)}
                      disabled={ocupado}
                      className="text-[11px] font-bold px-3 py-1.5 rounded-lg disabled:opacity-60"
                      style={{ background: 'var(--rbr-navy)', color: '#fff' }}
                    >
                      {ocupado ? 'Enviando…' : docAtm?.status === 'erro' ? 'Tentar averbar de novo' : 'Averbar CT-e'}
                    </button>
                  )}
                  {docAtm && (
                    <button onClick={() => verRespostaAverba(op)} className="text-[11px] font-bold underline" style={{ color: 'var(--rbr-navy)' }}>
                      {respostaAverba[op.id] !== undefined ? 'Ocultar resposta' : 'Ver resposta da Averba'}
                    </button>
                  )}
                </div>
                {cteAutorizado && !emProducao && (
                  <div className="text-[11px] text-[color:var(--rbr-muted)]">CT-e de homologação não é averbado (sem validade fiscal).</div>
                )}
                {mostrarAvisoAguardandoCte(docCte, docAtm) && (
                  <div className="text-[11px] text-[color:var(--rbr-muted)]">A averbação só pode ser enviada depois que o CT-e for autorizado.</div>
                )}
                {docAtm && (docAtm.status === 'bloqueado' || docAtm.status === 'erro') && docAtm.mensagem_erro && (
                  <div
                    className="text-[11px] rounded-lg px-3 py-2"
                    style={{
                      background: docAtm.status === 'erro' ? '#FBE9E9' : 'var(--rbr-warning-bg)',
                      color: docAtm.status === 'erro' ? 'var(--rbr-danger)' : 'var(--rbr-navy-dark)',
                    }}
                  >
                    {docAtm.mensagem_erro}
                  </div>
                )}
                {respostaAverba[op.id] !== undefined && (
                  <pre className="text-[10px] rounded-lg p-2.5 overflow-x-auto" style={{ background: 'var(--rbr-muted-bg)' }}>
                    {respostaAverba[op.id]}
                  </pre>
                )}
              </div>
            )
          })()}

          {/* Averbação RC-V (Sompo) do MDF-e: automática quando o MDF-e é autorizado; aqui só resultado e reenvio. */}
          {docCte && (
            <LinhaAverbacaoSompo
              operacaoId={op.id}
              mdfe={docMdfe}
              rcv={rcvPorOperacao.get(op.id)}
              onMudou={() => void carregarDocumentos([op.id])}
            />
          )}

          {/* NF-e de teste: vive na cotação (nf_chave_acesso), não em documentacao_operacao. */}
          {(op.nfChaveAcesso || nfeCancelada) && (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold w-14 flex-shrink-0">NF-e</span>
              <span
                className="text-[11px] font-bold uppercase tracking-wide text-white px-2.5 py-1 rounded-full"
                style={{ background: statusDocBackground(op.nfChaveAcesso ? 'emitido' : 'cancelado') }}
              >
                {op.nfChaveAcesso ? 'Autorizada' : STATUS_DOC_LABEL.cancelado}
              </span>
              {op.nfChaveAcesso && (
                <span className="text-[11px] text-[color:var(--rbr-muted)] font-mono break-all">{op.nfChaveAcesso}</span>
              )}
              <BaixarDocumentoFiscal operacaoId={op.id} tipo="nfe" chave={op.nfChaveAcesso ?? null} />
            </div>
          )}

          {ambienteFiscal === 'producao' && op.eh_teste && (
            <div
              className="flex flex-col gap-2 rounded-lg p-2.5 border"
              style={{ borderColor: 'var(--rbr-danger)' }}
            >
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold">NF-e de teste (produção)</span>
                <span
                  className="text-[11px] font-extrabold uppercase tracking-wide text-white px-2 py-0.5 rounded-full"
                  style={{ background: 'var(--rbr-danger)' }}
                >
                  Produção
                </span>
              </div>
              <div className="flex gap-2 flex-wrap">
                {!op.nfChaveAcesso && (
                  <button
                    onClick={() => {
                      setErroNfeProducao(null)
                      setNfeProducao(op)
                    }}
                    className="text-xs font-bold px-3.5 py-2 rounded-lg border"
                    style={{ borderColor: 'var(--rbr-danger)', color: 'var(--rbr-danger)' }}
                  >
                    Emitir NF-e de teste (R$ 1,00)
                  </button>
                )}
                <button
                  onClick={() => nfeTesteProducao(op, 'consultar')}
                  disabled={emAndamento.has(`${op.id}:nfe-producao:consultar`)}
                  className="text-xs font-bold px-3.5 py-2 rounded-lg border disabled:opacity-60"
                  style={{ borderColor: 'var(--rbr-navy)', color: 'var(--rbr-navy)' }}
                >
                  {emAndamento.has(`${op.id}:nfe-producao:consultar`) ? 'Consultando…' : 'Consultar NF-e'}
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-col gap-2">
            {!formNovoDocAberto && tiposDisponiveisParaRegistro.length > 0 && (
              <button
                onClick={() => abrirFormNovoDocumento(op.id, tiposDisponiveisParaRegistro[0])}
                className="self-start text-xs font-bold px-3.5 py-2 rounded-lg border"
                style={{ borderColor: 'var(--rbr-navy)', color: 'var(--rbr-navy)' }}
              >
                Registrar documento emitido manualmente
              </button>
            )}

            {formNovoDocAberto && (
              <div
                className="flex flex-col gap-2 bg-white rounded-lg p-2.5 border"
                style={{ borderColor: 'var(--rbr-border)' }}
              >
                <div className="text-xs font-bold">Registrar documento emitido manualmente</div>
                <div className="text-[11px] text-[color:var(--rbr-muted)]">
                  Para CT-e/MDF-e/CIOT já emitidos fora do sistema (portal do fornecedor). Fica registrado como
                  ambiente produção.
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={novoDocForm.tipo}
                    onChange={(e) => setNovoDocForm((f) => ({ ...f, tipo: e.target.value as TipoDocumentoFiscal }))}
                    className="border rounded-lg px-2.5 py-1.5 text-xs outline-none"
                    style={{ borderColor: 'var(--rbr-border)' }}
                  >
                    {tiposDisponiveisParaRegistro.map((tipo) => (
                      <option key={tipo} value={tipo}>
                        {TIPO_DOC_LABEL[tipo]}
                      </option>
                    ))}
                  </select>
                  <select
                    value={novoDocForm.status}
                    onChange={(e) =>
                      setNovoDocForm((f) => ({ ...f, status: e.target.value as StatusDocumentoFiscal }))
                    }
                    className="border rounded-lg px-2.5 py-1.5 text-xs outline-none"
                    style={{ borderColor: 'var(--rbr-border)' }}
                  >
                    {STATUS_DOC_MANUAL_OPCOES.map((s) => (
                      <option key={s} value={s}>
                        {STATUS_DOC_LABEL[s]}
                      </option>
                    ))}
                  </select>
                  <input
                    placeholder="Número do documento"
                    value={novoDocForm.numero_documento}
                    onChange={(e) => setNovoDocForm((f) => ({ ...f, numero_documento: e.target.value }))}
                    className="border rounded-lg px-2.5 py-1.5 text-xs outline-none"
                    style={{ borderColor: 'var(--rbr-border)' }}
                  />
                  <input
                    placeholder="Chave de acesso (opcional)"
                    value={novoDocForm.chave_acesso}
                    onChange={(e) => setNovoDocForm((f) => ({ ...f, chave_acesso: e.target.value }))}
                    className="border rounded-lg px-2.5 py-1.5 text-xs outline-none"
                    style={{ borderColor: 'var(--rbr-border)' }}
                  />
                  <input
                    placeholder="Provedor / portal usado"
                    value={novoDocForm.provedor}
                    onChange={(e) => setNovoDocForm((f) => ({ ...f, provedor: e.target.value }))}
                    className="border rounded-lg px-2.5 py-1.5 text-xs outline-none"
                    style={{ borderColor: 'var(--rbr-border)' }}
                  />
                  <input
                    placeholder="Link do PDF / comprovante (opcional)"
                    value={novoDocForm.url_pdf}
                    onChange={(e) => setNovoDocForm((f) => ({ ...f, url_pdf: e.target.value }))}
                    className="border rounded-lg px-2.5 py-1.5 text-xs outline-none"
                    style={{ borderColor: 'var(--rbr-border)' }}
                  />
                  <input
                    type="date"
                    value={novoDocForm.emitido_em}
                    onChange={(e) => setNovoDocForm((f) => ({ ...f, emitido_em: e.target.value }))}
                    className="border rounded-lg px-2.5 py-1.5 text-xs outline-none"
                    style={{ borderColor: 'var(--rbr-border)' }}
                  />
                </div>
                <textarea
                  placeholder="Referência / observações (opcional)"
                  value={novoDocForm.referencia}
                  onChange={(e) => setNovoDocForm((f) => ({ ...f, referencia: e.target.value }))}
                  className="border rounded-lg px-2.5 py-1.5 text-xs outline-none resize-none"
                  style={{ borderColor: 'var(--rbr-border)' }}
                  rows={2}
                />
                <label className="flex items-center gap-2 text-[11px] text-[color:var(--rbr-muted)]">
                  <input
                    type="checkbox"
                    checked={novoDocForm.disponivel_para_agenciador}
                    onChange={(e) =>
                      setNovoDocForm((f) => ({ ...f, disponivel_para_agenciador: e.target.checked }))
                    }
                  />
                  Disponibilizar este documento para o agenciador
                </label>
                <div className="flex gap-2 flex-wrap">
                  <button
                    onClick={() => salvarNovoDocumento(op)}
                    disabled={salvandoDoc}
                    className="text-xs font-bold px-3 py-1.5 rounded-lg disabled:opacity-60"
                    style={{ background: 'var(--rbr-navy)', color: '#fff' }}
                  >
                    {salvandoDoc ? 'Salvando…' : 'Salvar registro'}
                  </button>
                  <button
                    onClick={() => fecharFormNovoDocumento(op.id)}
                    disabled={salvandoDoc}
                    className="text-xs font-bold px-3 py-1.5 rounded-lg border disabled:opacity-60"
                    style={{ borderColor: 'var(--rbr-navy)', color: 'var(--rbr-navy)' }}
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}

            {erroDoc && (
              <div
                className="text-xs rounded-lg px-3 py-2.5"
                style={{ background: '#FBE9E9', color: 'var(--rbr-danger)' }}
              >
                {erroDoc}
              </div>
            )}
          </div>

          {erroCard && (
            erroCard.motivos && erroCard.motivos.length > 0 ? (
              <RegrasFiscais
                bloqueios={erroCard.motivos}
                avisos={erroCard.avisos}
                regras={erroCard.regras}
                tituloBloqueios="Emissão bloqueada"
              />
            ) : (
              <div className="text-xs rounded-lg px-3 py-2.5" style={{ background: '#FBE9E9', color: 'var(--rbr-danger)' }}>
                {erroCard.erro ?? 'Erro ao processar solicitação.'}
              </div>
            )
          )}

          {avisosRbrPorOperacao[op.id] && (
            <RegrasFiscais
              avisos={avisosRbrPorOperacao[op.id]!.map((r) => r.mensagem)}
              regras={avisosRbrPorOperacao[op.id]!}
            />
          )}

          {infoCard && (
            <div className="text-xs rounded-lg px-3 py-2.5" style={{ background: '#E8F5EC', color: 'var(--rbr-positive)' }}>
              {infoCard}
            </div>
          )}

          {xmlCancelamento && (
            <a
              href={xmlCancelamento.url}
              target="_blank"
              rel="noreferrer"
              className="self-start text-[11px] font-bold underline"
              style={{ color: 'var(--rbr-navy)' }}
            >
              XML de cancelamento ({xmlCancelamento.tipo === 'nfe' ? 'NF-e de teste' : TIPO_DOC_LABEL[xmlCancelamento.tipo]})
            </a>
          )}

          {docMdfe && (
            <FinalizarViagem
              operacaoId={op.id}
              statusOperacao={op.status}
              entregueEm={op.entregue_em}
              mdfe={docMdfe}
              onAtualizado={() => carregarDocumentos([op.id])}
            />
          )}

          {ofereceCteMdfe && <NfesCliente operacaoId={op.id} />}
          {ofereceCteMdfe && fiscalManualV3 && <CartaoFiscalManual operacaoId={op.id} onMudou={() => void carregarDocumentos([op.id])} />}
          {ofereceCteMdfe && !fiscalManualV3 && <CiotEfrete operacaoId={op.id} ehTeste={op.eh_teste === true} docs={docs.map((d) => ({ tipo: d.tipo, status: d.status }))} />}
          {ofereceCteMdfe && !fiscalManualV3 && <CartaoVpo operacaoId={op.id} ehTeste={op.eh_teste === true} />}

          {fiscalManualV3 && <div className="text-[11px] font-extrabold tracking-[0.08em]" style={{ color: 'var(--rbr-muted)' }}>ACOES FISCAIS</div>}
          <div className="flex gap-2 flex-wrap">
            {ofereceCteMdfe && (
            <button
              onClick={() => setConferencia({ op, tipo: 'cte' })}
              disabled={emAndamento.has(chaveCte)}
              className="text-xs font-bold px-3.5 py-2 rounded-lg disabled:opacity-60"
              style={{ background: 'var(--rbr-navy)', color: '#fff' }}
            >
              {emAndamento.has(chaveCte) ? 'Enviando…' : 'Emitir CT-e'}
            </button>
            )}
            {ofereceCteMdfe && (
            <button
              onClick={() => setConferencia({ op, tipo: 'mdfe' })}
              disabled={emAndamento.has(chaveMdfe)}
              className="text-xs font-bold px-3.5 py-2 rounded-lg disabled:opacity-60"
              style={{ background: 'var(--rbr-navy)', color: '#fff' }}
            >
              {emAndamento.has(chaveMdfe) ? 'Enviando…' : 'Emitir MDF-e'}
            </button>
            )}
            {ofereceNfse && (
            <button
              onClick={() => setConferencia({ op, tipo: 'nfse' })}
              disabled={emAndamento.has(chaveNfse)}
              className="text-xs font-bold px-3.5 py-2 rounded-lg disabled:opacity-60"
              style={{ background: 'var(--rbr-navy)', color: '#fff' }}
            >
              {emAndamento.has(chaveNfse) ? 'Enviando…' : 'Emitir NFS-e (intramunicipal)'}
            </button>
            )}
            {ambienteFiscal === 'homologacao' && (
              <>
                <button
                  onClick={() => nfeTeste(op, 'emitir')}
                  disabled={emAndamento.has(`${op.id}:nfe-teste:emitir`)}
                  title="Só homologação: a RBR emite uma NF-e de teste com os dados da cotação, para o CT-e citar uma nota que existe na SEFAZ."
                  className="text-xs font-bold px-3.5 py-2 rounded-lg border disabled:opacity-60"
                  style={{ borderColor: 'var(--rbr-gold)', color: 'var(--rbr-navy-dark)' }}
                >
                  {emAndamento.has(`${op.id}:nfe-teste:emitir`) ? 'Enviando…' : 'Gerar NF-e de teste'}
                </button>
                <button
                  onClick={() => nfeTeste(op, 'consultar')}
                  disabled={emAndamento.has(`${op.id}:nfe-teste:consultar`)}
                  className="text-xs font-bold px-3.5 py-2 rounded-lg border disabled:opacity-60"
                  style={{ borderColor: 'var(--rbr-gold)', color: 'var(--rbr-navy-dark)' }}
                >
                  {emAndamento.has(`${op.id}:nfe-teste:consultar`) ? 'Consultando…' : 'Consultar NF-e de teste'}
                </button>
              </>
            )}
            {docMdfe?.status === 'emitido' && !docMdfe.encerrado_em && (
              <>
                <button
                  onClick={() => setEvento({ op, acao: 'incluir_condutor_mdfe' })}
                  className="text-xs font-bold px-3.5 py-2 rounded-lg border"
                  style={{ borderColor: 'var(--rbr-navy)', color: 'var(--rbr-navy)' }}
                >
                  Trocar condutor
                </button>
              </>
            )}
            {docCte?.status === 'emitido' && (
              <button
                onClick={() => setEvento({ op, acao: 'carta_correcao_cte' })}
                className="text-xs font-bold px-3.5 py-2 rounded-lg border"
                style={{ borderColor: 'var(--rbr-navy)', color: 'var(--rbr-navy)' }}
              >
                Carta de correção CT-e
              </button>
            )}
            {/* Cancelamentos na ordem exigida: MDF-e, depois CT-e, depois NF-e de teste. */}
            {docMdfe?.status === 'emitido' && !docMdfe.encerrado_em && (
              <button
                onClick={() =>
                  setCancelamento({ op, tipo: 'mdfe', ambiente: docMdfe.ambiente, chave: docMdfe.chave_acesso })
                }
                className="text-xs font-bold px-3.5 py-2 rounded-lg border"
                style={{ borderColor: 'var(--rbr-danger)', color: 'var(--rbr-danger)' }}
              >
                Cancelar MDF-e
              </button>
            )}
            {docCte?.status === 'emitido' && (
              <button
                onClick={() =>
                  setCancelamento({ op, tipo: 'cte', ambiente: docCte.ambiente, chave: docCte.chave_acesso })
                }
                className="text-xs font-bold px-3.5 py-2 rounded-lg border"
                style={{ borderColor: 'var(--rbr-danger)', color: 'var(--rbr-danger)' }}
              >
                Cancelar CT-e
              </button>
            )}
            {/* A função só cancela a NF-e de teste da RBR (ref rbr-nfe-teste-/rbr-nfe-prod-<cotação>), no ambiente atual. */}
            {ambienteFiscal && op.nfChaveAcesso && !fiscalManualV3 && (
              <button
                onClick={() =>
                  setCancelamento({ op, tipo: 'nfe', ambiente: ambienteFiscal, chave: op.nfChaveAcesso ?? null })
                }
                className="text-xs font-bold px-3.5 py-2 rounded-lg border"
                style={{ borderColor: 'var(--rbr-danger)', color: 'var(--rbr-danger)' }}
              >
                Cancelar NF-e de teste
              </button>
            )}
          </div>
        </div>
      )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-[20px] leading-tight font-bold text-[color:var(--tinta)]">Fiscal</h1>
          {!loading && (
            <div className="text-[13px] mt-1" style={{ color: 'var(--mudo)' }}>
              <b style={{ color: 'var(--rbr-navy-dark)' }}>{contFiscal('prontas') === 0 ? 'Nenhuma carga esperando emissão.' : plural(contFiscal('prontas'), 'carga pronta para emitir.', 'cargas prontas para emitir.')}</b>
            </div>
          )}
        </div>
        <div className="flex p-1 rounded-xl bg-white border" style={{ borderColor: 'var(--linha)' }} role="group" aria-label="Ver como">
          {(['quadro', 'lista'] as const).map((v) => {
            const on = (v === 'quadro') === emQuadro
            return <button key={v} type="button" aria-pressed={on} onClick={() => verComo(v)} className="text-[13px] font-semibold px-3.5 py-1.5 rounded-lg" style={on ? { background: 'var(--ac-suave)', color: 'var(--ac-texto)' } : { color: 'var(--mudo)' }}>{v === 'quadro' ? 'Quadro' : 'Lista'}</button>
          })}
        </div>
      </div>
      <XmlsContador />
      <div className="flex items-center gap-2 flex-wrap" role="group" aria-label="Filas do Fiscal" hidden={emQuadro}>
        {FILAS_FISCAL.map((f) => (
          <button key={f.id} type="button" onClick={() => setFilaFiscal(filaFiscal === f.id ? null : f.id)} className="text-[13px] font-bold px-3.5 py-1.5 rounded-full border" style={filaFiscal === f.id ? { background: 'var(--ac-suave)', color: 'var(--ac-texto)', borderColor: 'var(--ac)' } : { background: '#fff', color: 'var(--rbr-navy)', borderColor: 'var(--rbr-border)' }}>
            {f.rotulo} · {contFiscal(f.id)}
          </button>
        ))}
        <button type="button" onClick={() => setFilaFiscal(null)} className="text-[13px] font-bold px-3.5 py-1.5 rounded-full border" style={filaFiscal === null ? { background: 'var(--ac-suave)', color: 'var(--ac-texto)', borderColor: 'var(--ac)' } : { background: '#fff', color: 'var(--rbr-navy)', borderColor: 'var(--rbr-border)' }}>
          Todas · {lista.length}
        </button>
      </div>

      {evento && (
        <EventoFiscalModal
          operacaoId={evento.op.id}
          acao={evento.acao}
          contexto={tituloOperacao({ codigo: numeroDe(evento.op.id), cliente: evento.op.clienteNome, cidadeOrigem: evento.op.cidadeOrigem, ufOrigem: evento.op.ufOrigem, cidadeDestino: evento.op.cidadeDestino, ufDestino: evento.op.ufDestino })}
          onFechar={() => setEvento(null)}
          onConcluido={() => carregarDocumentos([evento.op.id])}
        />
      )}
      {cancelamento && (
        <CancelarDocumentoModal
          operacaoId={cancelamento.op.id}
          contexto={tituloOperacao({ codigo: numeroDe(cancelamento.op.id), cliente: cancelamento.op.clienteNome, cidadeOrigem: cancelamento.op.cidadeOrigem, ufOrigem: cancelamento.op.ufOrigem, cidadeDestino: cancelamento.op.cidadeDestino, ufDestino: cancelamento.op.ufDestino })}
          tipo={cancelamento.tipo}
          ambiente={cancelamento.ambiente}
          chave={cancelamento.chave}
          onFechar={() => setCancelamento(null)}
          onCancelado={async (resp) => {
            const { op, tipo, ambiente } = cancelamento
            setCancelamento(null)
            setToast('Documento cancelado')
            setXmlCancelamentoPorOperacao((prev) => ({
              ...prev,
              [op.id]: resp.xml_cancelamento
                ? { tipo, url: urlXmlCancelamento(resp.xml_cancelamento, resp.ambiente ?? ambiente) }
                : null,
            }))
            if (tipo === 'nfe') {
              // A NF-e de teste vive na cotação; a função limpa a chave lá ao cancelar.
              setOperacoes((prev) => prev?.map((o) => (o.id === op.id ? { ...o, nfChaveAcesso: null } : o)) ?? prev)
              setNfeCanceladaPorOperacao((prev) => ({ ...prev, [op.id]: true }))
              setInfoPorOperacao((prev) => ({ ...prev, [op.id]: 'NF-e de teste cancelada.' }))
            } else {
              await carregarDocumentos([op.id])
            }
          }}
        />
      )}
      {nfeProducao && (
        <EmitirNfeProducaoModal
          enviando={emAndamento.has(`${nfeProducao.id}:nfe-producao:emitir`)}
          erro={erroNfeProducao?.erro ?? null}
          motivos={erroNfeProducao?.motivos}
          onFechar={() => {
            setNfeProducao(null)
            setErroNfeProducao(null)
          }}
          onConfirmar={() => nfeTesteProducao(nfeProducao, 'emitir')}
        />
      )}
      {toast && (
        <div
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[60] text-xs font-bold px-4 py-2.5 rounded-lg text-white"
          style={{ background: 'var(--rbr-navy-dark)', boxShadow: '0 6px 18px rgba(18,23,61,0.25)' }}
          role="status"
        >
          {toast}
        </div>
      )}
      {conferencia && (
        <ConferenciaEmissaoModal
          operacaoId={conferencia.op.id}
          tipo={conferencia.tipo}
          titulo={conferencia.tipo === 'cte' ? 'CT-e' : conferencia.tipo === 'mdfe' ? 'MDF-e' : 'NFS-e'}
          contexto={tituloOperacao({ codigo: numeroDe(conferencia.op.id), cliente: conferencia.op.clienteNome, cidadeOrigem: conferencia.op.cidadeOrigem, ufOrigem: conferencia.op.ufOrigem, cidadeDestino: conferencia.op.cidadeDestino, ufDestino: conferencia.op.ufDestino })}
          emitindo={emAndamento.has(`${conferencia.op.id}:${conferencia.tipo}`)}
          onCancelar={() => setConferencia(null)}
          onConfirmar={async () => {
            const { op, tipo } = conferencia
            await emitirDocumento(op, tipo)
            setConferencia(null)
          }}
        />
      )}

      {errorMsg && (
        <div className="text-xs rounded-xl px-3 py-2.5" style={{ background: '#FBE9E9', color: 'var(--rbr-danger)' }}>
          {errorMsg}
        </div>
      )}

      {loading && <div className="text-sm text-[color:var(--rbr-muted)] py-6 text-center">Carregando…</div>}

      {!loading && lista.length === 0 && (
        <div className="text-sm text-[color:var(--rbr-muted)] bg-white border rounded-[20px] p-[18px]" style={cardStyle}>
          Nenhuma operação encontrada.
        </div>
      )}

      {!emQuadro && !loading && listaFiscal.length > 0 && (
        <div className="bg-white border rounded-2xl overflow-hidden" style={{ borderColor: 'var(--linha)' }}>
          <div className="hidden md:flex items-center gap-3 px-4 py-2.5 text-[12px] font-semibold" style={{ background: '#f7f8fa', color: 'var(--mudo)' }}>
            <span className="flex-1">Carga</span>
            <span className="w-[210px] flex-shrink-0">O que fazer</span>
            <span className="w-[230px] flex-shrink-0">Documentos</span>
            <span className="w-[130px] flex-shrink-0">Coleta</span>
            <span className="w-[140px] flex-shrink-0">Motorista</span>
            <span className="w-[80px] flex-shrink-0" />
          </div>
          {listaFiscal.map((o, i) => {
            const d = dadosFiscal(o)
            return (
              <button key={o.id} type="button" onClick={() => abrirNoFiscal(o.id)} className="w-full text-left px-4 py-3 flex flex-col gap-1.5 md:flex-row md:items-center md:gap-3 hover:bg-[#fafbfc]" style={{ borderTop: i ? '1px solid #eef0f5' : undefined }}>
                <span className="min-w-0 w-full md:w-auto md:flex-1">{cargaFiscal(o)}</span>
                <span className="md:w-[210px] flex-shrink-0 text-[13px] font-semibold leading-snug" style={{ color: d.cor }}>{d.fazer}</span>
                <span className="md:w-[230px] flex-shrink-0">{d.docs}</span>
                <span className="md:w-[130px] flex-shrink-0"><CelulaColeta data={o.coleta_prevista} jaColetou={d.jaColetou} /></span>
                <span className="md:w-[140px] flex-shrink-0 text-[13px] min-w-0">{d.motorista ? <><span className="block truncate">{d.motorista}</span><span className="block text-[12px]" style={{ color: 'var(--mudo)' }}>{d.placa}</span></> : <span className="hidden md:inline" style={{ color: 'var(--mudo)' }}>—</span>}</span>
                <span className="md:w-[80px] flex-shrink-0 md:text-right"><span className="inline-block text-[12px] font-semibold px-3.5 py-1.5 rounded-[10px] border" style={d.agir ? { background: 'var(--ac)', borderColor: 'var(--ac)', color: '#fff' } : { background: '#fff', borderColor: 'var(--linha)', color: 'var(--tinta)' }}>{d.agir ? 'Emitir' : 'Abrir'}</span></span>
              </button>
            )
          })}
        </div>
      )}
      {emQuadro && !loading && (
        <div className="flex gap-2.5 overflow-x-auto pb-2 items-start rbr-sem-barra">
          {FILAS_FISCAL.filter((f) => f.id !== 'devolvidas' || contFiscal('devolvidas') > 0).map((f) => {
            const doCol = lista.filter((o) => filaDe(o) === f.id)
            return (
              <section key={f.id} className="w-[250px] flex-shrink-0 xl:flex-1 xl:w-auto xl:min-w-[180px] rounded-2xl p-2 flex flex-col gap-2" style={{ background: '#f0f2f5' }} aria-label={f.rotulo}>
                <h2 className="px-1.5 pt-1 text-[13px] font-semibold flex justify-between gap-2" style={{ color: 'var(--tinta)' }}>{f.rotulo}<span style={{ color: 'var(--mudo)' }}>{doCol.length}</span></h2>
                {doCol.slice(0, 8).map((o) => {
                  const d = dadosFiscal(o)
                  return (
                    <button key={o.id} type="button" onClick={() => abrirNoFiscal(o.id)} className="text-left bg-white rounded-xl px-3 py-2.5 flex flex-col gap-1.5 border border-[#d9dee7] shadow-[0_1px_2px_rgba(31,36,48,.06),0_4px_10px_rgba(31,36,48,.08)] hover:shadow-[0_2px_4px_rgba(31,36,48,.08),0_10px_20px_rgba(31,36,48,.14)] transition-shadow">
                      {cargaFiscal(o)}
                      {d.fazer !== f.rotulo && <span className="text-[12px] font-semibold leading-snug" style={{ color: d.cor }}>{d.fazer}</span>}
                      {d.docs}
                      <CelulaColeta data={o.coleta_prevista} jaColetou={d.jaColetou} />
                    </button>
                  )
                })}
                {doCol.length > 8 && <button type="button" onClick={() => { setFilaFiscal(f.id); verComo('lista') }} className="text-[12px] font-semibold py-1" style={{ color: 'var(--ac-texto)' }}>Ver mais {doCol.length - 8}</button>}
                {doCol.length === 0 && <span className="px-1.5 pb-1 text-[12px]" style={{ color: 'var(--mudo)' }}>Nada aqui</span>}
              </section>
            )
          })}
        </div>
      )}

      {!loading && opAbertaId && !opAberta && (
        <div className="text-xs rounded-xl px-3 py-2.5 flex items-center justify-between gap-2 flex-wrap" style={{ background: 'var(--rbr-warning-bg)', color: 'var(--rbr-navy-dark)' }}>
          <span>Não encontrei essa operação no Fiscal. Ela pode ter sido apagada ou o link está errado.</span>
          <button type="button" onClick={fecharPainelFiscal} className="font-bold underline">
            Ver todas
          </button>
        </div>
      )}

      {!loading && opAberta && (
        <PainelSobreposto
          titulo={numeroDe(opAberta.id)}
          cabecalho={
            <>
            <span className="text-[11px] font-bold uppercase tracking-wide text-white px-2.5 py-1 rounded-full" style={{ background: 'var(--rbr-navy)' }}>
              {STATUS_OPERACAO_LABEL[opAberta.status]}
            </span>
            {modoDemonstracaoAtivo(opAberta, docsPorOperacao.get(opAberta.id)) && (
              <span className="ml-2 text-[11px] font-bold uppercase tracking-wide px-2.5 py-1 rounded-full" style={{ background: '#FDF1DC', color: '#8A5A00' }}>Demonstração</span>
            )}
            </>
          }
          fixo={
            <>
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="text-[26px] leading-tight font-extrabold">{opAberta.clienteNome ?? 'Cliente a confirmar'}</div>
                <PassosServico status={opAberta.status as string} operacaoId={opAberta.id} />
              </div>
              <NavegacaoServico
                atual="fiscal"
                cotacaoId={opAberta.cotacao_id}
                operacaoId={opAberta.id}
                confirmarSaida={() => formNovoDocOperacaoId !== opAberta.id || confirmar('O formulário de documento desta operação está aberto e não foi salvo. Sair mesmo assim?')}
              />
            </>
          }
          onFechar={fecharPainelFiscal}
          largura={modoDemonstracaoAtivo(opAberta, docsPorOperacao.get(opAberta.id)) ? 1200 : 880}
        >
          <Fragment key={opAberta.id}>
            <ContinuarCarga operacaoId={opAberta.id} onMudou={() => void load()} liberarSozinho />
            {renderCard(
              opAberta,
              <>
                <EsteiraEmissao operacaoId={opAberta.id} status={opAberta.status as string} docs={docsPorOperacao.get(opAberta.id) ?? []} onDevolvida={() => void load()} />
                <DesfazerEPrazos />
                <TrocaMotoristaVeiculo />
              </>,
            )}
          </Fragment>
        </PainelSobreposto>
      )}
    </div>
  )
}
