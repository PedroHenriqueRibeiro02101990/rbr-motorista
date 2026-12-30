import CampoMoeda from '../components/campos/CampoMoeda'
import { confirmar } from '../lib/dialogo'
import CampoPeso from '../components/campos/CampoPeso'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, CSSProperties, DragEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { PainelSobreposto } from '../components/PainelSobreposto'
import NavegacaoServico from '../components/NavegacaoServico'
import { numeroServico } from '../lib/numeroServico'
import { supabase } from '@rbr/shared/supabaseClient'
import type { Database, Json } from '@rbr/shared/database.types'
import { formatMoney, STATUS_COTACAO_LABEL, MOTIVO_PERDA_LABEL } from '@rbr/shared/format'
import { diasVencida } from '@rbr/shared/regrasFluxo'
import { IconCheck } from '@rbr/shared/icons'
import { Obrig } from '@rbr/shared/camposObrigatorios'
import { parseNFeXml, type EnderecoNFe } from '@rbr/shared/nfeParser'
import { EnviarCliente, JanelaProposta, type PropostaEmail } from '../components/cotacao/EnviarCliente'
import { subirAnexo } from '../lib/comercialCaixaDb'
import { lerPerfil } from '../lib/comercialPerfil'
import { lerEnvio } from '../lib/prospeccaoTrabDb'
import { avisarMudanca, useAoVivo } from '../lib/aoVivo'
import { AvisoDocumentoCliente } from '@rbr/shared/DocumentoCliente'
import PainelPendencias from '../components/PainelPendencias'
import { Cabecalho } from '../components/Cabecalho'
import { formatarTelefone } from '../lib/prospeccaoTrab'
import FaixaTeste from '../components/FaixaTeste'
import { Aviso, Botao } from '../components/financeiro/ui'
import { useConfirmacao } from '../components/Confirmacao'
import TipoCotacao, { TIPO_LABEL, type TipoCotacaoValor } from '../components/cotacao/TipoCotacao'
import PedagioSugerido from '../components/cotacao/PedagioSugerido'
import CalcularPedagioRepom, { REPOM_FRONT_LIGADO } from '@rbr/shared/CalcularPedagioRepom'
import CalculoCotacaoRota, { type DadosPedagioUsado } from '@rbr/shared/CalculoCotacaoRota'
import { divisorPreco, precoPorLucro } from '../../../supabase/functions/_shared/precoCotacao.ts'
import { CancelarCotacaoModal, ConfirmarConversaoModal, ProgramarOperacoesModal, type ResumoConversao } from '../components/cotacao/ConversaoModais'
import { EditorParcelas, PreviaRegra } from '../components/financeiro/PrazoEditor'
import { type CondicaoPrazo, type RegraPrazo, FORMA_LABEL as FORMA_PAGTO_LABEL, descreverRegra, regraDeCondicao, lerParametro, whatsappLink } from '../lib/financeiro'
import { type GiroParams, type ResultadoGiro, GIRO_PARAMS_PADRAO, calcularGiro, diasTransito, giroParamsDeLinhas } from '../lib/giro'
import type { EmpresaCotacao, CotacaoPdfDados, ItemPrecoCotacao } from '../lib/cotacaoPdf'
import { consultarCnpj, consultarCep, soDigitos, type DadosCnpj } from '@rbr/shared/consultaCadastro'
import { quandoFoiSalvo, removerRascunho, useRascunho } from '../lib/useRascunho'
import { erroTipoCarga } from '../lib/cotacaoValidacao'
import { tituloRota } from '../lib/tituloRota'
import { PrecoCard, PassosCotacao, ValidadeCard, HistoricoCard, ProntoParaEnviarCard, PrecoNoVermelho, QualidadePrecoCard, faixaDaMargem, MARGEM_VERDE_DE, type EventoLinha } from '../components/cotacao/PrecoVisual'
import { avisoRemetenteDiferente, enderecoDoCliente, erroOrigemManual, origemAoTrocarCliente, origemDaCotacao, origemEfetiva, patchOrigem } from '../lib/origemCotacao'
import { useMensagemTemporaria } from '@rbr/shared/useMensagemTemporaria'
import { mostrarToast } from '../lib/toast'
import { escondeTeste } from '../lib/registroTeste'
import { mensagemClara } from '../lib/mensagemClara'

type Cotacao = Database['public']['Tables']['cotacoes']['Row']
type CotacaoUpdate = Database['public']['Tables']['cotacoes']['Update']
type StatusCotacao = Database['public']['Enums']['status_cotacao']
type Cliente = Database['public']['Tables']['clientes']['Row']
type Pessoa = Database['public']['Tables']['pessoas']['Row']
type Projeto = Database['public']['Tables']['projetos']['Row']
type PisoCoeficiente = Database['public']['Tables']['piso_antt_coeficientes']['Row']
type TipoCusto = Database['public']['Tables']['tipos_custo_adicional']['Row']
type CustoAdicionalRow = Database['public']['Tables']['cotacao_custos_adicionais']['Row']
type Fornecedor = Database['public']['Tables']['fornecedores']['Row']

type CotacaoEnriquecida = Cotacao & { clienteNome?: string | null }

// Uma praça lançada na cotação (categoria escolhida + valor daquela tarifa). Guardado em
// cotacoes.pedagio_pracas (jsonb) pra auditoria — não precisa reconsultar o catálogo depois.
interface PracaSelecionada {
  praca_id: string | null
  nome: string
  rodovia: string
  km: number | null
  categoria: string
  valor: number
}

type CotacaoDestinoRow = Database['public']['Tables']['cotacao_destinos']['Row']

// Uma linha de destino numa cotação com vários destinos a partir da mesma origem (ex.: CD
// que despacha pra várias cidades). Cada linha tem sua própria composição de custo completa
// (igual à de rota única): endereço de entrega, veículo (tabela ANTT + tipo de carga + eixos,
// porque destinos diferentes podem usar veículos diferentes), distância, piso ANTT de
// referência, frete do motorista, pedágio e margem — o valor final e o lucro líquido são
// calculados a partir disso (ver calcularCustoDestino). TAG seguro e imposto ficam no nível
// da cotação (dependem do valor da mercadoria, que é um só pra cotação inteira).
interface DestinoLinha {
  key: string
  id?: string
  endereco: string
  tabela: string
  tipo_carga: string
  eixos: string
  distancia_km: string
  frete_motorista: string
  pedagio: string
  margem_pct: string
  cargas?: string // cargas previstas (cotacao_destinos.cargas_previstas)
  // legado — cotações antigas gravadas antes do endereço completo existir
  cidade?: string
  uf?: string
}

function destinoDeLinha(r: CotacaoDestinoRow): DestinoLinha {
  return {
    key: r.id,
    id: r.id,
    endereco: r.endereco_entrega ?? [r.cidade_destino, r.uf_destino].filter(Boolean).join('/'),
    tabela: r.tabela_antt ?? '',
    tipo_carga: r.tipo_carga ?? '',
    eixos: r.eixos != null ? String(r.eixos) : '',
    distancia_km: r.distancia_km != null ? String(r.distancia_km) : '',
    frete_motorista: r.frete_motorista != null ? String(r.frete_motorista) : '',
    pedagio: r.pedagio != null ? String(r.pedagio) : '',
    margem_pct: r.margem_pct != null ? String(round2(r.margem_pct * 100)) : '',
    cargas: String(r.cargas_previstas ?? 1),
    cidade: r.cidade_destino ?? '',
    uf: r.uf_destino ?? '',
  }
}

// Mesma fórmula de calcularComposicao (custo -> valor final -> imposto -> lucro), só que sem
// TAG seguro nem custos adicionais (esses ficam no nível da cotação, não por destino) e com
// margem própria de cada destino em vez do lucro % da cotação inteira.
function calcularCustoDestino(
  d: DestinoLinha,
  aliquota: number,
  custoFin = 0, // custo financeiro do giro desta linha (R$, já com gross-up do IR)
  repasse = 1, // fração do custo financeiro que entra no preço (1 = tudo, 0 = RBR absorve)
): { custo: number; valorFinal: number | null; imposto: number | null; lucro: number | null; erro: string | null } {
  const frete = numOrNull(d.frete_motorista) ?? 0
  const pedagio = numOrNull(d.pedagio) ?? 0
  const custo = round2(frete + pedagio)
  const custoPreco = round2(custo + custoFin * repasse)
  const margemFrac = (numOrNull(d.margem_pct) ?? 0) / 100
  const r = precoPorLucro({ custo, lucroFrac: margemFrac, aliquota, custoPreco, custoFin })
  if (!r.ok) return { custo, valorFinal: null, imposto: null, lucro: null, erro: r.erro }
  return { custo, valorFinal: r.valorFinal, imposto: r.imposto, lucro: r.lucro, erro: null }
}

type FormaCalculo = 'fixo' | 'por_km' | 'por_dia' | 'por_unidade' | 'pct_valor_nf'
type Recebedor = 'motorista' | 'fornecedor' | 'governo' | 'rbr'

// Item de custo adicional em edição. Valores como texto (inputs); pct_valor_nf usa "%" (0.1 = 0,1%).
interface ItemCusto {
  key: string
  tipo_id: string
  descricao: string
  forma_calculo: FormaCalculo
  quantidade: string
  valor_unitario: string
  recebedor: Recebedor
  fornecedor_id: string
}

const FORMA_LABEL: Record<FormaCalculo, { unidade: string; qtd: string }> = {
  fixo: { unidade: 'Valor (R$)', qtd: 'Qtd.' },
  por_km: { unidade: 'R$ por km', qtd: 'Km' },
  por_dia: { unidade: 'R$ por dia', qtd: 'Dias' },
  por_unidade: { unidade: 'R$ por unidade', qtd: 'Qtd.' },
  pct_valor_nf: { unidade: '% da NF', qtd: '' },
}

const RECEBEDOR_LABEL: Record<Recebedor, string> = {
  motorista: 'Motorista',
  fornecedor: 'Fornecedor',
  governo: 'Governo',
  rbr: 'RBR (interno)',
}

const SINAL_LABEL: Record<string, string> = {
  perigosa: 'carga perigosa',
  superdimensionada: 'carga superdimensionada/indivisível',
  seguro_excedido: 'valor acima do teto do seguro',
}

let chaveSeq = 0
function novaChave() {
  chaveSeq += 1
  return `item-${Date.now()}-${chaveSeq}`
}

function itemDeTipo(t: TipoCusto): ItemCusto {
  const forma = t.forma_calculo as FormaCalculo
  return {
    key: novaChave(),
    tipo_id: t.id,
    descricao: '',
    forma_calculo: forma,
    quantidade: '1',
    valor_unitario:
      t.valor_padrao == null ? '' : forma === 'pct_valor_nf' ? String(Number((t.valor_padrao * 100).toFixed(4))) : String(t.valor_padrao),
    recebedor: t.recebedor as Recebedor,
    fornecedor_id: '',
  }
}

function itemDeLinha(r: CustoAdicionalRow): ItemCusto {
  const forma = r.forma_calculo as FormaCalculo
  return {
    key: r.id,
    tipo_id: r.tipo_id,
    descricao: r.descricao ?? '',
    forma_calculo: forma,
    quantidade: String(r.quantidade),
    valor_unitario: forma === 'pct_valor_nf' ? String(Number((r.valor_unitario * 100).toFixed(4))) : String(r.valor_unitario),
    recebedor: r.recebedor as Recebedor,
    fornecedor_id: r.fornecedor_id ?? '',
  }
}

// Mesma regra do gatilho trg_fn_custo_adicional_calcula.
function valorItem(i: ItemCusto, valorNf: number): number {
  const unit = numOrNull(i.valor_unitario) ?? 0
  if (i.forma_calculo === 'pct_valor_nf') return round2(valorNf * (unit / 100))
  return round2(unit * (numOrNull(i.quantidade) ?? 0))
}


const inputClass = 'border rounded-lg px-3 py-2 text-sm outline-none w-full'
const inputStyle = { borderColor: 'var(--rbr-border)', background: '#fff' }
const labelClass = 'text-[11px] font-bold uppercase tracking-wide text-[color:var(--rbr-muted)] mb-1.5 block'
const badgeCalculadoStyle: CSSProperties = {
  fontSize: 9,
  fontWeight: 800,
  textTransform: 'uppercase',
  letterSpacing: '.03em',
  background: 'var(--rbr-positive)',
  color: '#fff',
  padding: '2px 6px',
  borderRadius: 999,
}

const FILTROS: { value: StatusCotacao | 'todas'; label: string }[] = [
  { value: 'todas', label: 'Todas' },
  { value: 'rascunho', label: 'Rascunho' },
  { value: 'enviada', label: 'Enviada' },
  { value: 'convertida', label: 'Fechada' },
  { value: 'perdida', label: 'Perdida' },
]

// Tabelas de piso ANTT — usadas só localmente pra escolher a linha certa em
// piso_antt_coeficientes. `tabela` não é coluna de `cotacoes`, então nunca é salva.
const TABELAS: { value: string; label: string }[] = [
  { value: 'A', label: 'A — Composição veicular completa (veículo + implemento)' },
  { value: 'B', label: 'B — Somente unidade de tração' },
  { value: 'C', label: 'C — Alto desempenho - composição completa' },
  { value: 'D', label: 'D — Alto desempenho - somente unidade de tração' },
]

const TIPOS_CARGA = [
  'Carga Geral',
  'Carga Granel Pressurizada',
  'Conteinerizada',
  'Frigorificada ou Aquecida',
  'Granel liquido',
  'Granel solido',
  'Neogranel',
  'Perigosa (carga geral)',
  'Perigosa (conteinerizada)',
  'Perigosa (frigorificada ou aquecida)',
  'Perigosa (granel liquido)',
  'Perigosa (granel solido)',
]

const FORM_INICIAL = {
  cliente_id: '',
  origem: 'gestor',
  agenciador_id: '',
  projeto_id: '',
  nf_chave_acesso: '',
  nf_remetente_razao_social: '',
  nf_remetente_cnpj: '',
  nf_destinatario_razao_social: '',
  nf_destinatario_cnpj: '',
  nf_numero: '',
  nf_serie: '',
  nf_data_emissao: '',
  nf_produto_predominante: '',
  nf_quantidade_volumes: '',
  nf_remetente_ie: '',
  nf_destinatario_ie: '',
  nf_remetente_endereco: null as EnderecoNFe | null,
  nf_destinatario_endereco: null as EnderecoNFe | null,
  tomador_papel: '' as '' | 'remetente' | 'destinatario' | 'terceiro',
  cidade_origem: '',
  uf_origem: '',
  // Coleta em outro local (lib/origemCotacao.ts): quando true, cidade_origem/uf_origem são as digitadas pelo gestor.
  origem_manual: false,
  origem_cep: '',
  origem_endereco: '',
  cidade_destino: '',
  uf_destino: '',
  endereco_destino: '',
  // Carga que passa por mais de um ponto de coleta antes do destino final (ex.: "carrega na
  // Bosch, depois na Logik, e segue pro destino"). Texto livre, só informativo — não entra no
  // cálculo de rota/preço, mas aparece no PDF da cotação pra avisar o motorista/operação.
  pontos_coleta_adicionais: '',
  peso_bruto_kg: '',
  valor_nf: '',
  natureza_operacao: '',
  ncms_produtos: '',
  tabela: '',
  // Cotação nova já abre com "Carga Geral" (o MDF-e exige o tipo de carga). Cotação antiga vazia continua vazia: o
  // emitir-mdfe (v18) assume Carga geral e avisa.
  tipo_carga: 'Carga Geral',
  eixos: '',
  distancia_km: '',
  checkbox_carga_perigosa_manual: false,
  checkbox_carga_indivisivel_manual: false,
  flag_peso_acima_limiar: false,
  flag_valor_acima_teto_seguro: false,
  // Composição do preço — todos os valores em R$, percentuais em "%" (ex.: "40" = 40%).
  valor_frete_motorista: '',
  pedagio: '',
  faixa_risco_seguro: '',
  taxa_seguro_tag_pct: '',
  aliquota_imposto_pct: '',
  lucro_pct: '',
  preco_modo: 'lucro_pct' as PrecoModo,
  valor_final_manual: '',
  // Capital de giro: o custo financeiro do aporte entra no preço (true) ou a RBR absorve na margem (false).
  giro_repasse_pct: '100', // % do custo financeiro que entra no preço (0–100); o resto a RBR absorve
  // Dias de trânsito (saída do veículo → entrega). Vazio = estimativa pela distância.
  giro_dias_transito: '',
  xml_danfe_url: '',
  // Recebimento do cliente: regra cadastrada ou prazo combinado só nesta negociação.
  prazo_modo: 'regra' as 'regra' | 'personalizado',
  condicao_prazo_id: '',
  prazo_personalizado: null as RegraPrazo | null,
  forma_recebimento: 'boleto',
  // Prazo de validade da proposta (dias corridos a partir da emissão) — editável por cotação,
  // vai pro PDF em "COTAÇÃO Nº/DATA/VALIDADE" e em "Condições gerais".
  validade_dias: '5',
  // Card "Condições comerciais" (aba padrão) — descritivo, não alimenta o motor de parcelas
  // (condicao_prazo_id/prazo_personalizado) usado em "Recebimento do cliente".
  prazo_recebimento: '' as '' | 'a_vista' | '7ddl' | '14ddl' | '15ddl' | '21ddl' | '30ddl' | '2x',
  prazo_entrega: '',
  observacoes: '',
}

const PRAZO_RECEBIMENTO_OPCOES: Array<{ value: Exclude<CotacaoFormState['prazo_recebimento'], ''>; label: string }> = [
  { value: 'a_vista', label: 'À vista' },
  { value: '7ddl', label: '7DDL' },
  { value: '14ddl', label: '14DDL' },
  { value: '15ddl', label: '15DDL' },
  { value: '21ddl', label: '21DDL' },
  { value: '30ddl', label: '30DDL' },
  { value: '2x', label: '2X (parcelado, com data das faturas)' },
]

type PrecoModo = 'lucro_pct' | 'valor_final'
type CotacaoFormState = typeof FORM_INICIAL

interface PisoInfo {
  coeficiente: PisoCoeficiente
  calculado: number
}

interface FaixaSeguro {
  faixa: string
  label: string
  pct: number // fração (0.0015 = 0,15%)
}

// Taxas de 0,10% a 0,90% (fallback só usado se parametros_sistema.tag_seguro_faixas
// não existir — o valor vivo no banco é a fonte de verdade, editável sem deploy).
const FAIXAS_SEGURO_PADRAO: FaixaSeguro[] = [
  { faixa: '010', label: '0,10%', pct: 0.001 },
  { faixa: '020', label: '0,20%', pct: 0.002 },
  { faixa: '030', label: '0,30%', pct: 0.003 },
  { faixa: '040', label: '0,40%', pct: 0.004 },
  { faixa: '050', label: '0,50%', pct: 0.005 },
  { faixa: '060', label: '0,60%', pct: 0.006 },
  { faixa: '070', label: '0,70%', pct: 0.007 },
  { faixa: '080', label: '0,80%', pct: 0.008 },
  { faixa: '090', label: '0,90%', pct: 0.009 },
]

interface RotaCalculada {
  distancia_km: number
  duracao_horas: number
  piso_antt_minimo?: number
  piso_antt_erro?: string
}

function normalizar(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

function numOrNull(s: string): number | null {
  const t = s.trim().replace(',', '.')
  if (!t) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

// Fração → texto em % pra input (0.4 → "40", 0.0015 → "0.15").
function fracToPctStr(v: number | null | undefined): string {
  if (v == null) return ''
  return String(Number((v * 100).toFixed(4)))
}

function formatPct(v: number | null | undefined, casas = 2): string {
  if (v == null) return '—'
  return `${(v * 100).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: casas })}%`
}

interface Composicao {
  frete: number | null
  pedagio: number
  seguroTag: number
  taxaSeguro: number | null
  adicionais: number
  adicionaisMotorista: number
  totalMotorista: number | null
  custo: number | null
  aliquota: number
  imposto: number | null
  custoComImposto: number | null
  custoFinanceiro: number // custo do giro (juros do aporte + IR assumido)
  giro: ResultadoGiro | null
  lucro: number | null
  lucroPct: number | null // lucro ÷ (custo + imposto) — o "% de lucro" que o gestor digita
  margem: number | null // lucro ÷ valor final — base da faixa 26–40%
  valorFinal: number | null
  erro: string | null
}

// Mesma conta do gatilho trg_fn_cotacao_calcula_preco no banco — o banco recalcula ao gravar,
// então o que a tela mostra e o que fica salvo são sempre o mesmo número.
//   custo = frete motorista + pedágio + TAG seguro (valor da mercadoria × taxa) + custos adicionais
//   imposto = alíquota × valor final
//   lucro = lucro% × (custo + imposto)          ← soma o lucro depois do custo total com imposto
//   valor final = custo × (1 + L) / (1 − t × (1 + L))
//   Capital de giro: custo financeiro (juros do aporte ÷ (1 − IR)) soma ao custo na base do preço quando
//   "repassar" está ligado; desligado, o preço não muda e o custo financeiro sai do lucro da RBR.
function calcularComposicao(
  f: CotacaoFormState,
  lucroPadrao: number,
  itens: ItemCusto[],
  giroCtx?: { params: GiroParams; regra: RegraPrazo | null },
): Composicao {
  const frete = numOrNull(f.valor_frete_motorista)
  const pedagio = numOrNull(f.pedagio) ?? 0
  const valorNf = numOrNull(f.valor_nf) ?? 0
  const taxaPct = numOrNull(f.taxa_seguro_tag_pct)
  const taxaSeguro = taxaPct != null ? taxaPct / 100 : null
  const seguroTag = taxaSeguro != null ? round2(valorNf * taxaSeguro) : 0
  const aliquota = (numOrNull(f.aliquota_imposto_pct) ?? 0) / 100
  const adicionais = round2(itens.reduce((s, i) => s + valorItem(i, valorNf), 0))
  const adicionaisMotorista = round2(
    itens.filter((i) => i.recebedor === 'motorista').reduce((s, i) => s + valorItem(i, valorNf), 0),
  )
  const vazio: Composicao = {
    frete,
    pedagio,
    seguroTag,
    taxaSeguro,
    adicionais,
    adicionaisMotorista,
    totalMotorista: frete != null ? round2(frete + adicionaisMotorista) : null,
    custo: null,
    aliquota,
    imposto: null,
    custoComImposto: null,
    custoFinanceiro: 0,
    giro: null,
    lucro: null,
    lucroPct: null,
    margem: null,
    valorFinal: null,
    erro: null,
  }
  if (frete == null) return vazio
  const custo = round2(frete + pedagio + seguroTag + adicionais)
  const giro = giroCtx
    ? calcularGiro(
        custo,
        giroCtx.regra,
        diasTransito(numOrNull(f.giro_dias_transito), numOrNull(f.distancia_km), giroCtx.params),
        giroCtx.params,
      )
    : null
  const custoFinanceiro = giro?.custoFinanceiro ?? 0
  const repasse = Math.min(Math.max(numOrNull(f.giro_repasse_pct) ?? 100, 0), 100) / 100
  const custoPreco = round2(custo + custoFinanceiro * repasse)
  let valorFinal: number
  const manual = numOrNull(f.valor_final_manual)
  if (f.preco_modo === 'valor_final' && manual != null) {
    if (manual <= 0) return { ...vazio, custo, custoFinanceiro, giro, erro: 'Valor final precisa ser maior que zero.' }
    valorFinal = round2(manual)
  } else {
    const lucroFrac = (numOrNull(f.lucro_pct) ?? lucroPadrao * 100) / 100
    if (divisorPreco(aliquota, lucroFrac) <= 0) {
      return { ...vazio, custo, custoFinanceiro, giro, erro: 'Com esse lucro % e essa alíquota não dá pra fechar o valor final — revise os percentuais.' }
    }
    const pr = precoPorLucro({ custo, lucroFrac, aliquota, custoPreco, custoFin: custoFinanceiro })
    valorFinal = pr.ok ? pr.valorFinal : 0
  }
  const imposto = round2(valorFinal * aliquota)
  const custoComImposto = round2(custo + custoFinanceiro + imposto)
  const lucro = round2(valorFinal - custo - custoFinanceiro - imposto)
  return {
    ...vazio,
    custo,
    imposto,
    custoComImposto,
    custoFinanceiro,
    giro,
    lucro,
    lucroPct: custoComImposto > 0 ? lucro / custoComImposto : null,
    margem: valorFinal > 0 ? lucro / valorFinal : null,
    valorFinal,
  }
}

// Selo claro: fundo suave e texto na cor do status.
function statusSelo(status: StatusCotacao): { background: string; color: string } {
  if (status === 'convertida') return { background: '#E7F5EC', color: 'var(--rbr-positive)' }
  if (status === 'perdida') return { background: '#FBE9E9', color: 'var(--rbr-danger)' }
  if (status === 'enviada') return { background: 'var(--ac-suave)', color: 'var(--ac-texto)' }
  return { background: 'var(--rbr-muted-bg)', color: 'var(--rbr-muted)' }
}

/** Uma linha da lista: quem, para onde, quanto e em que pé está. O resto fica na ficha. */
function LinhaCotacao({ c, cliente, gestor, margemMin, onAbrir }: { c: CotacaoEnriquecida; cliente: string; gestor: boolean; margemMin: number; onAbrir: () => void }) {
  const m = gestor ? margemBadge(c.margem_ajustada, margemMin) : qualidadeBadge(c.margem_ajustada)
  const aberta = c.status === 'rascunho' || c.status === 'enviada'
  const venceu = aberta ? diasVencida(new Date(c.created_at).getTime() + Number(c.validade_dias ?? 5) * 86_400_000, Date.now()) : 0
  const nota = c.status === 'perdida' ? (MOTIVO_PERDA_LABEL[c.motivo_perda ?? ''] ?? 'Sem motivo') : venceu > 0 ? `Venceu há ${venceu} ${venceu === 1 ? 'dia' : 'dias'}` : `Criada em ${new Date(c.created_at).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`
  return (
    <button type="button" onClick={onAbrir} className="w-full text-left px-4 py-3 grid gap-x-4 gap-y-1 items-center grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-[minmax(0,1.6fr)_110px_minmax(0,150px)_120px_110px_14px] hover:bg-[#f7f8fa]">
      <span className="min-w-0"><b className="block text-[14px] font-semibold truncate">{cliente}</b><small className="block text-[13px] truncate" style={{ color: 'var(--mudo)' }}>{numeroServico(c.numero_servico)} · {tituloRota(c)}</small></span>
      <b className="text-[14px] font-semibold tabular-nums text-right lg:order-4">{c.valor_total ? formatMoney(c.valor_total) : 'Sem preço'}</b>
      <span className="lg:order-2"><span className="text-[12px] font-semibold px-2.5 py-0.5 rounded-full" style={statusSelo(c.status)}>{STATUS_COTACAO_LABEL[c.status]}</span></span>
      <span className="text-[13px] truncate text-right lg:text-left lg:order-3" style={{ color: venceu > 0 ? '#8a5f14' : 'var(--mudo)' }}>{nota}</span>
      <span className="hidden lg:flex items-center gap-1.5 text-[13px] lg:order-5" style={{ color: 'var(--mudo)' }} title={gestor ? 'Margem líquida' : 'Qualidade do preço'}>{c.margem_ajustada != null && <i aria-hidden className="w-2 h-2 rounded-full" style={{ background: m.color }} />}{c.margem_ajustada != null ? m.label : ''}</span>
      <span aria-hidden className="hidden lg:block lg:order-6" style={{ color: '#b4bac6' }}>›</span>
    </button>
  )
}

function margemBadge(margem: number | null, min: number): { bg: string; color: string; label: string } {
  if (margem == null) return { bg: 'var(--rbr-muted-bg)', color: 'var(--rbr-muted)', label: '—' }
  const label = `${(margem * 100).toFixed(1).replace('.', ',')}%`
  // Padrão da RBR (decisão do Pedro 11/12/2026): verde a partir de 28,6% líquido (40% sobre o custo),
  // amarelo entre o piso e isso, vermelho abaixo do piso. Mesma tolerância do gatilho trg_fn_cotacao_valida_margem.
  const tol = 0.0005
  if (margem < min - tol) return { bg: '#FBE9E9', color: 'var(--rbr-danger)', label }
  if (margem < MARGEM_VERDE_DE - tol) return { bg: 'var(--rbr-warning-bg)', color: '#7a5200', label }
  return { bg: '#E7F5EC', color: 'var(--rbr-positive)', label }
}

// Visão do vendedor: só a qualidade do preço, nunca o número da margem.
function qualidadeBadge(margem: number | null): { bg: string; color: string; label: string } {
  const f = faixaDaMargem(margem)
  const label = f.nome === 'verde' ? 'Bom' : f.nome === 'amarelo' ? 'Médio' : f.nome === 'vermelho' ? 'No limite' : '—'
  return { bg: f.fundo, color: f.cor, label }
}

const CHAVE_RASCUNHO_NOVA = 'cotacao:nova'

export default function Cotacao() {
  const [cotacoes, setCotacoes] = useState<CotacaoEnriquecida[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState<string | null>(null)
  const [filtro, setFiltro] = useState<StatusCotacao | 'todas'>('todas')

  const [clientes, setClientes] = useState<Cliente[]>([])
  const [agenciadores, setAgenciadores] = useState<Pessoa[]>([])
  const [projetos, setProjetos] = useState<Projeto[]>([])
  const [clienteFiltro, setClienteFiltro] = useState('')

  // Praças de pedágio já lançadas em cotações antigas (soma automaticamente pro campo Pedágio).
  // O lançamento manual de novas praças foi removido do formulário — pedágio agora é sempre um
  // campo direto — mas cotações antigas com pedagio_pracas salvo continuam carregando aqui.
  const [pracasPedagio, setPracasPedagio] = useState<PracaSelecionada[]>([])

  // Destinos múltiplos (cotação com vários destinos a partir da mesma origem). Quando há
  // linhas aqui, o valor_total da cotação vira a soma delas — não a composição de preço de
  // rota única acima.
  const [destinos, setDestinos] = useState<DestinoLinha[]>([])
  const [carregandoDestinos, setCarregandoDestinos] = useState(false)
  const [calculandoDestino, setCalculandoDestino] = useState<string | null>(null)
  const [erroDestino, setErroDestino] = useState<{ key: string; msg: string } | null>(null)
  // Tabela inteira de piso_antt_coeficientes (carregada uma vez), só com a versão vigente
  // (data_vigencia mais recente ≤ hoje) por tabela+tipo de carga+eixos — usada pra calcular o
  // piso ANTT de cada destino da lista de vários destinos, já que cada linha pode ter um
  // veículo diferente (ver eixosOpcoesPara / coefPara abaixo).
  const [pisoCoefsTodos, setPisoCoefsTodos] = useState<PisoCoeficiente[]>([])

  const [margemMin, setMargemMin] = useState(0.26)
  const [pesoLimiarKg, setPesoLimiarKg] = useState<number | null>(null)
  // Teto de cobertura por embarque da apólice vigente (Configurações → Dados de emissão).
  const [tetoSeguro, setTetoSeguro] = useState<number | null>(null)
  const [lucroPadrao, setLucroPadrao] = useState(0.4)
  const [aliquotaPadrao, setAliquotaPadrao] = useState<number | null>(null)
  const [giroParams, setGiroParams] = useState<GiroParams>(GIRO_PARAMS_PADRAO)
  const [faixasSeguro, setFaixasSeguro] = useState<FaixaSeguro[]>(FAIXAS_SEGURO_PADRAO)

  // Custos adicionais
  const [tiposCusto, setTiposCusto] = useState<TipoCusto[]>([])
  const [condicoesPrazo, setCondicoesPrazo] = useState<CondicaoPrazo[]>([])
  const [feriados, setFeriados] = useState<Set<string>>(new Set())
  const [fornecedores, setFornecedores] = useState<Fornecedor[]>([])
  const [itens, setItens] = useState<ItemCusto[]>([])
  const [carregandoItens, setCarregandoItens] = useState(false)
  const [tipoParaAdicionar, setTipoParaAdicionar] = useState('')


  // Busca na lista
  const [busca, setBusca] = useState('')
  // Cotações de teste ficam fora da lista, a não ser que o gestor marque "Mostrar testes" (igual a Operações e Quadros).
  const [mostrarTestes, setMostrarTestes] = useState(false)

  // Marcar como perdida
  const [showPerda, setShowPerda] = useState(false)
  const [motivoPerda, setMotivoPerda] = useState('')
  const [detalhePerda, setDetalhePerda] = useState('')

  // Piso já gravado na cotação — usado quando a tela não recalcula (ex.: sem distância).
  const [valorFinalApagado, setValorFinalApagado] = useState(false)
  const [pisoSalvo, setPisoSalvo] = useState<number | null>(null)
  // Cotação antiga (antes da composição de preço): tem valor total salvo mas não tem frete do motorista.
  const [precoLegado, setPrecoLegado] = useState<{ valorTotal: number | null; lucro: number | null } | null>(null)

  const [form, setForm] = useState<CotacaoFormState | null>(null)
  const pedagioRepomRef = useRef<{ valor: string; consultadoEm: string } | null>(null)
  // Ida/volta/ambiente/rodovias do pedágio vindo do cálculo novo (CalculoCotacaoRota); só vão ao banco se o valor do campo continua o usado.
  const pedagioCalculoRef = useRef<{ valor: string; dados: DadosPedagioUsado } | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingStatus, setEditingStatus] = useState<StatusCotacao>('rascunho')
  const [papelUsuario, setPapelUsuario] = useState<string | null>(null)
  useEffect(() => {
    void supabase.rpc('current_papel').then(({ data }) => setPapelUsuario((data as unknown as string) ?? null))
  }, [])
  const ehGestor = papelUsuario === 'gestor_rbr'
  // Operação de teste (cotacoes.eh_teste): liga/desliga direto no banco; o banco preenche RBR nos dois lados.
  const [editingTeste, setEditingTeste] = useState(false)
  const [trocandoTeste, setTrocandoTeste] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useMensagemTemporaria<string>()
  const [emitindoPdf, setEmitindoPdf] = useState(false)
  // Proposta pronta para sair por e-mail: PDF já anexado, a pessoa confere e envia.
  const [proposta, setProposta] = useState<PropostaEmail | null>(null)

  const [eixosOpcoes, setEixosOpcoes] = useState<number[]>([])
  const [pisoInfo, setPisoInfo] = useState<PisoInfo | null>(null)
  const [carregandoPiso, setCarregandoPiso] = useState(false)

  const [showNovoCliente, setShowNovoCliente] = useState(false)
  const [novoClienteTipo, setNovoClienteTipo] = useState<'PJ' | 'PF'>('PJ')
  const [novoClienteRazao, setNovoClienteRazao] = useState('')
  const [novoClienteCnpj, setNovoClienteCnpj] = useState('')
  const [novoClienteDados, setNovoClienteDados] = useState<DadosCnpj | null>(null)
  const [novoClienteContato, setNovoClienteContato] = useState({ nome: '', whatsapp: '', email: '' })
  const [criandoCliente, setCriandoCliente] = useState(false)
  const [erroNovoCliente, setErroNovoCliente] = useState<string | null>(null)

  const [xmlError, setXmlError] = useState<string | null>(null)
  const [xmlArrastando, setXmlArrastando] = useState(false)

  // Duas abas dentro do formulário: "padrão" é exatamente o preview aprovado (cliente/XML,
  // rota, TAG seguro/imposto/carga complexa, composição de preço) — nada a mais nem a menos.
  // "avançada" reúne tudo que o dia a dia às vezes precisa mas não está no preview (origem de
  // agenciador, detalhes fiscais da NF-e, peso bruto/NCMs, vários destinos, custos adicionais,
  // condições de pagamento, ajuste manual de alíquota de imposto).
  // Tipo da cotação (carga única / veículos juntos / várias entregas) e fluxo de conversão.
  const navigate = useNavigate()
  // ?id=<id> (navegação do serviço) ou ?cotacao=<id> (painel "O que fazer agora") abre a cotação direto, uma vez.
  const [params] = useSearchParams()
  const cotacaoDaUrl = params.get('id') ?? params.get('cotacao')
  const abriuCotacaoDaUrl = useRef(false)
  useEffect(() => {
    if (!cotacaoDaUrl || abriuCotacaoDaUrl.current || !cotacoes) return
    abriuCotacaoDaUrl.current = true
    const alvo = cotacoes.find((c) => c.id === cotacaoDaUrl)
    if (alvo) abrirEdicao(alvo)
  }, [cotacaoDaUrl, cotacoes])
  const ganharDaUrl = params.get('ganhar') === '1' // botão "Fechada" do Quadro: abre direto a confirmação
  const voltaAoQuadro = params.get('volta') === 'quadro'
  // Veio de uma conversa: fechar (ou salvar) a cotação volta para ela, que é onde o vendedor estava trabalhando.
  const voltaConversa = params.get('volta') === 'conversas' ? `/conversas?msg=${params.get('msg') ?? ''}` : null
  const abriuGanharDaUrl = useRef(false)
  // ?nova=1 (Quadro, Prospecção, Clientes) abre o formulário de nova cotação, uma vez; &cliente=<id> já vem com o cliente escolhido.
  const novaDaUrl = params.get('nova') === '1'
  const clienteDaUrl = params.get('cliente')
  const obsDaUrl = params.get('obs') // texto vindo de um lead da Prospecção (anotação e conversa)
  const cnpjDaUrl = soDigitos(params.get('cnpj') ?? '') // lead da Prospecção: acha o cliente ou abre o cadastro já preenchido
  const abriuNovaDaUrl = useRef(false)
  useEffect(() => {
    if (!novaDaUrl || abriuNovaDaUrl.current || !cotacoes) return
    abriuNovaDaUrl.current = true
    abrirNovaCotacao()
    if (clienteDaUrl || obsDaUrl) setForm((f) => (f ? { ...f, ...(clienteDaUrl ? { cliente_id: clienteDaUrl } : {}), ...(obsDaUrl ? { observacoes: obsDaUrl.slice(0, 1000) } : {}) } : f))
    if (cnpjDaUrl.length === 14) void clienteDoLead(cnpjDaUrl)
    else if (params.get('novo_cliente') === '1') abrirCadastroDoLead('')
  }, [novaDaUrl, clienteDaUrl, obsDaUrl, cotacoes]) // eslint-disable-line react-hooks/exhaustive-deps
  const { confirmacao, rodar: rodarAcao, ocupado: ocupadoAcao } = useConfirmacao()
  const [tipoCotacao, setTipoCotacao] = useState<TipoCotacaoValor>('carga_unica')
  const [qtdVeiculos, setQtdVeiculos] = useState(2)

  // Rascunho automático do painel (nova cotação ou cotação em edição): sobrevive a fechar sem querer, recarregar a
  // página ou cair a conexão. Some ao salvar com sucesso ou ao descartar de propósito.
  const chaveRascunho = form ? (editingId ? `cotacao:${editingId}` : CHAVE_RASCUNHO_NOVA) : null
  const dadosRascunho = useMemo(
    () => ({ form, itens, destinos, tipoCotacao, qtdVeiculos, pracasPedagio }),
    [form, itens, destinos, tipoCotacao, qtdVeiculos, pracasPedagio],
  )
  const aplicarRascunho = useCallback((d: typeof dadosRascunho) => {
    if (d.form) setForm(d.form)
    setItens(d.itens ?? [])
    setDestinos(d.destinos ?? [])
    setTipoCotacao(d.tipoCotacao ?? 'carga_unica')
    setQtdVeiculos(d.qtdVeiculos ?? 2)
    setPracasPedagio(d.pracasPedagio ?? [])
  }, [])
  const rascunho = useRascunho(chaveRascunho, dadosRascunho, aplicarRascunho)
  const [confirmarConv, setConfirmarConv] = useState(false)
  const [programarAberto, setProgramarAberto] = useState(false)
  const [modalCancel, setModalCancel] = useState<'cancelar' | 'apagar' | null>(null)
  const [bannerConv, setBannerConv] = useState<{ texto: string; opId: string | null } | null>(null)
  const [infoConv, setInfoConv] = useState<{
    ops: { id: string; status: string; grupo_saida_id: string | null }[]
    saldo: { cargas_total: number; cargas_abertas: number } | null
  } | null>(null)
  const [abaCotacao, setAbaCotacao] = useState<'padrao' | 'avancada'>('padrao')
  const [tipoCargaFaltando, setTipoCargaFaltando] = useState(false)
  const tipoCargaRef = useRef<HTMLSelectElement | null>(null)
  const [cargaComplexaAberta, setCargaComplexaAberta] = useState(false)

  const load = useCallback(async (silencioso = false) => {
    if (!silencioso) setLoading(true)
    setListError(null)
    const { data, error } = await supabase
      .from('cotacoes')
      .select('*, clientes(razao_social, nome_fantasia)')
      .order('created_at', { ascending: false })
      .limit(300)
    if (error) setListError(error.message)
    const mapeadas: CotacaoEnriquecida[] = (data ?? []).map((c) => ({
      ...c,
      clienteNome: (c as any).clientes?.nome_fantasia ?? (c as any).clientes?.razao_social ?? null,
    }))
    setCotacoes(mapeadas)
    setLoading(false)
  }, [])

  // Carrega todos (inclusive inativos) pra conseguir mostrar o nome em cotação antiga;
  // o seletor só oferece os ativos (ver clientesFiltrados/agenciadoresAtivos).
  const loadClientes = useCallback(async () => {
    const { data } = await supabase.from('clientes').select('*').order('razao_social', { ascending: true }).limit(1000)
    setClientes(data ?? [])
  }, [])

  const loadAgenciadores = useCallback(async () => {
    const { data } = await supabase
      .from('pessoas')
      .select('*')
      .eq('papel', 'agenciador')
      .order('nome', { ascending: true })
      .limit(300)
    setAgenciadores(data ?? [])
  }, [])

  const loadCatalogoCustos = useCallback(async () => {
    const [{ data: tipos }, { data: forns }] = await Promise.all([
      supabase.from('tipos_custo_adicional').select('*').order('ordem', { ascending: true }),
      supabase.from('fornecedores').select('*').eq('status', 'ativo').order('nome', { ascending: true }).limit(500),
    ])
    setTiposCusto(tipos ?? [])
    setFornecedores(forns ?? [])
  }, [])

  const loadCondicoes = useCallback(async () => {
    const [{ data }, { data: fer }] = await Promise.all([
      supabase.from('condicoes_prazo').select('*').eq('ativa', true).in('aplica_a', ['receber', 'ambos']).order('nome'),
      supabase.from('feriados').select('data'),
    ])
    setCondicoesPrazo(data ?? [])
    setFeriados(new Set((fer ?? []).map((x) => x.data)))
  }, [])

  const loadProjetos = useCallback(async () => {
    const { data } = await supabase.from('projetos').select('*').order('nome', { ascending: true }).limit(300)
    setProjetos(data ?? [])
  }, [])

  // Tabela inteira de piso_antt_coeficientes, carregada uma vez (é pequena — ~140 linhas) e
  // reduzida à versão vigente (maior data_vigencia ≤ hoje) por tabela+tipo_carga+eixos. Usada
  // por eixosOpcoesPara/coefPara pra calcular o piso ANTT de cada destino da lista de vários
  // destinos sem precisar de uma consulta por linha.
  const loadPisoCoeficientesTodos = useCallback(async () => {
    const hojeIso = new Date().toISOString().slice(0, 10)
    const { data } = await supabase.from('piso_antt_coeficientes').select('*').lte('data_vigencia', hojeIso)
    const maisRecentePorChave = new Map<string, PisoCoeficiente>()
    for (const row of data ?? []) {
      const chave = `${row.tabela}|${row.tipo_carga}|${row.eixos}`
      const atual = maisRecentePorChave.get(chave)
      if (!atual || row.data_vigencia > atual.data_vigencia) maisRecentePorChave.set(chave, row)
    }
    setPisoCoefsTodos(Array.from(maisRecentePorChave.values()))
  }, [])

  const loadParametros = useCallback(async () => {
    const { data } = await supabase
      .from('parametros_sistema')
      .select('chave, valor')
      .in('chave', [
        'margem_cotacao_min',
        'margem_cotacao_max',
        'peso_bruto_limiar_eixo2_kg',
        'lucro_cotacao_padrao',
        'aliquota_imposto_cotacao_padrao',
        'tag_seguro_faixas',
        'giro_ativo',
        'giro_faixas',
        'giro_taxa_teto',
        'giro_ir_pct',
        'giro_pct_financiado',
        'giro_dias_compensacao',
        'giro_km_por_dia',
        'giro_dias_carga',
        'giro_dias_mes',
      ])
    // 2026-10-15: capital de giro virou custo FIXO mensal (mútuo do Marcelo, migration 20261015_12) e não entra
    // mais no preço por operação — o giro fica desligado aqui mesmo que o parâmetro giro_ativo volte a true.
    setGiroParams({ ...giroParamsDeLinhas((data ?? []).filter((r) => r.chave.startsWith('giro_'))), ativo: false })
    for (const row of data ?? []) {
      if (row.chave.startsWith('giro_')) continue
      if (row.chave === 'tag_seguro_faixas') {
        if (Array.isArray(row.valor)) {
          const faixas = (row.valor as unknown as FaixaSeguro[]).filter(
            (x) => x && typeof x.pct === 'number' && typeof x.label === 'string',
          )
          if (faixas.length > 0) setFaixasSeguro(faixas)
        }
        continue
      }
      if (row.valor === null) continue
      const valor = typeof row.valor === 'number' ? row.valor : Number(row.valor)
      if (!Number.isFinite(valor)) continue
      if (row.chave === 'margem_cotacao_min') setMargemMin(valor)
      else if (row.chave === 'peso_bruto_limiar_eixo2_kg') setPesoLimiarKg(valor)
      else if (row.chave === 'lucro_cotacao_padrao') setLucroPadrao(valor)
      else if (row.chave === 'aliquota_imposto_cotacao_padrao') setAliquotaPadrao(valor)
    }
  }, [])

  useEffect(() => {
    load()
    loadClientes()
    loadAgenciadores()
    loadProjetos()
    loadParametros()
    loadCatalogoCustos()
    loadCondicoes()
    loadPisoCoeficientesTodos()
  }, [
    load,
    loadClientes,
    loadAgenciadores,
    loadProjetos,
    loadParametros,
    loadCatalogoCustos,
    loadCondicoes,
    loadPisoCoeficientesTodos,
  ])

  // Opções de eixos disponíveis pra combinação tabela+tipo de carga — consultado ao
  // vivo (em vez de fixar a matriz na tela) pra nunca ficar desatualizado se a tabela
  // piso_antt_coeficientes mudar.
  useEffect(() => {
    if (!form || !form.tabela || !form.tipo_carga) {
      setEixosOpcoes([])
      return
    }
    let cancelado = false
    supabase
      .from('piso_antt_coeficientes')
      .select('eixos, cc_fixo, ccd_por_km')
      .eq('tabela', form.tabela)
      .eq('tipo_carga', form.tipo_carga)
      .then(({ data, error }) => {
        if (cancelado || error) return
        const uniq = Array.from(new Set((data ?? []).map((r) => r.eixos))).sort((a, b) => a - b)
        setEixosOpcoes(uniq)
      })
    return () => {
      cancelado = true
    }
  }, [form?.tabela, form?.tipo_carga])

  // Se a combinação mudou e o eixos escolhido não é mais válido, limpa a seleção.
  useEffect(() => {
    if (!form || !form.eixos) return
    if (eixosOpcoes.length > 0 && !eixosOpcoes.includes(Number(form.eixos))) {
      setForm((f) => (f ? { ...f, eixos: '' } : f))
    }
  }, [eixosOpcoes]) // eslint-disable-line react-hooks/exhaustive-deps

  // Enquanto houver praças lançadas, o campo Pedágio é a soma delas (edição manual do campo
  // só volta a valer se a lista for esvaziada).
  useEffect(() => {
    if (pracasPedagio.length === 0) return
    const soma = round2(pracasPedagio.reduce((acc, p) => acc + p.valor, 0))
    setForm((f) => (f && numOrNull(f.pedagio) !== soma ? { ...f, pedagio: String(soma) } : f))
  }, [pracasPedagio])

  // Piso ANTT: cc_fixo + ccd_por_km * distancia_km, pela linha vigente mais recente.
  useEffect(() => {
    if (!form) {
      setPisoInfo(null)
      return
    }
    const { tabela, tipo_carga: tipoCarga } = form
    const eixosNum = numOrNull(form.eixos)
    const distNum = numOrNull(form.distancia_km)
    if (!tabela || !tipoCarga || eixosNum == null || distNum == null) {
      setPisoInfo(null)
      return
    }
    let cancelado = false
    setCarregandoPiso(true)
    supabase
      .from('piso_antt_coeficientes')
      .select('*')
      .eq('tabela', tabela)
      .eq('tipo_carga', tipoCarga)
      .eq('eixos', eixosNum)
      .lte('data_vigencia', new Date().toISOString().slice(0, 10))
      .order('data_vigencia', { ascending: false })
      .limit(1)
      .then(({ data, error }) => {
        if (cancelado) return
        setCarregandoPiso(false)
        if (error || !data || data.length === 0) {
          setPisoInfo(null)
          return
        }
        const coef = data[0]
        setPisoInfo({ coeficiente: coef, calculado: coef.cc_fixo + coef.ccd_por_km * distNum })
      })
    return () => {
      cancelado = true
    }
  }, [form?.tabela, form?.tipo_carga, form?.eixos, form?.distancia_km])

  // Peso acima do limiar (eixo 2) — calculado automaticamente a partir do parâmetro
  // vivo `peso_bruto_limiar_eixo2_kg`. Se o parâmetro não existir, o campo vira um
  // checkbox manual (ver renderização abaixo).
  useEffect(() => {
    if (!form || pesoLimiarKg == null) return
    const auto = form.peso_bruto_kg.trim() !== '' && (numOrNull(form.peso_bruto_kg) ?? 0) >= pesoLimiarKg
    if (auto !== form.flag_peso_acima_limiar) {
      setForm((f) => (f ? { ...f, flag_peso_acima_limiar: auto } : f))
    }
  }, [form?.peso_bruto_kg, pesoLimiarKg]) // eslint-disable-line react-hooks/exhaustive-deps

  // Valor da carga acima do teto da apólice (eixo 3) — automático quando existe apólice vigente.
  useEffect(() => {
    const hojeIso = new Date().toISOString().slice(0, 10)
    supabase
      .from('apolices_seguro')
      .select('teto_cobertura_por_embarque, vigencia_inicio, vigencia_fim')
      .eq('tipo', 'RCTR-C')
      .order('vigencia_inicio', { ascending: false })
      .then(({ data }) => {
        const vigente = (data ?? []).find(
          (a) => (!a.vigencia_inicio || a.vigencia_inicio <= hojeIso) && (!a.vigencia_fim || a.vigencia_fim >= hojeIso),
        )
        setTetoSeguro(vigente?.teto_cobertura_por_embarque ?? null)
      })
  }, [])

  useEffect(() => {
    if (!form || tetoSeguro == null) return
    const auto = (numOrNull(form.valor_nf) ?? 0) > tetoSeguro
    if (auto !== form.flag_valor_acima_teto_seguro) {
      setForm((f) => (f ? { ...f, flag_valor_acima_teto_seguro: auto } : f))
    }
  }, [form?.valor_nf, tetoSeguro]) // eslint-disable-line react-hooks/exhaustive-deps

  // Regra de prazo do cliente (cadastrada ou personalizada) — define o relógio do aporte.
  const regraCliente = useMemo<RegraPrazo | null>(() => {
    if (!form) return null
    if (form.prazo_modo === 'personalizado') return form.prazo_personalizado
    const c = condicoesPrazo.find((x) => x.id === form.condicao_prazo_id) ?? condicoesPrazo.find((x) => x.padrao_receber)
    return c ? regraDeCondicao(c) : null
  }, [form, condicoesPrazo])
  const giroCtx = useMemo(() => ({ params: giroParams, regra: regraCliente }), [giroParams, regraCliente])
  // Custo financeiro de uma linha de destino (trânsito estimado pela distância daquele destino).
  function finDestino(d: DestinoLinha): number {
    const custo = round2((numOrNull(d.frete_motorista) ?? 0) + (numOrNull(d.pedagio) ?? 0))
    return calcularGiro(custo, giroCtx.regra, diasTransito(null, numOrNull(d.distancia_km), giroCtx.params), giroCtx.params)?.custoFinanceiro ?? 0
  }
  const repassarGiro = Math.min(Math.max(numOrNull(form?.giro_repasse_pct ?? '100') ?? 100, 0), 100) / 100
  const composicao = useMemo(() => (form ? calcularComposicao(form, lucroPadrao, itens, giroCtx) : null), [form, lucroPadrao, itens, giroCtx])
  const margemAjustada = composicao?.margem ?? null
  const margem = margemBadge(margemAjustada, margemMin)
  const pisoReferencia = pisoInfo?.calculado ?? pisoSalvo
  const freteAbaixoDoPiso =
    composicao?.frete != null && pisoReferencia != null && composicao.frete < round2(pisoReferencia)

  // Opções de eixos disponíveis pra uma combinação tabela+tipo de carga, a partir da tabela
  // inteira já carregada em memória (pisoCoefsTodos) — cada destino escolhe seu próprio
  // veículo, então isso é chamado por linha, não uma vez só pra cotação inteira.
  function eixosOpcoesPara(tabela: string, tipoCarga: string): number[] {
    if (!tabela || !tipoCarga) return []
    const uniq = new Set(
      pisoCoefsTodos.filter((c) => c.tabela === tabela && c.tipo_carga === tipoCarga).map((c) => c.eixos),
    )
    return Array.from(uniq).sort((a, b) => a - b)
  }

  // Coeficiente vigente (cc_fixo/ccd_por_km) pra uma combinação tabela+tipo de carga+eixos.
  function coefPara(tabela: string, tipoCarga: string, eixos: number): PisoCoeficiente | null {
    return pisoCoefsTodos.find((c) => c.tabela === tabela && c.tipo_carga === tipoCarga && c.eixos === eixos) ?? null
  }

  // Piso ANTT de referência por linha de destino (advisório — não bloqueia salvar, só avisa
  // na tela). Cada destino tem seu próprio veículo (tabela/tipo de carga/eixos).
  function pisoRefDestino(d: DestinoLinha): number | null {
    const eixosNum = numOrNull(d.eixos)
    const distNum = numOrNull(d.distancia_km)
    if (eixosNum == null || distNum == null || !d.tabela || !d.tipo_carga) return null
    const coef = coefPara(d.tabela, d.tipo_carga, eixosNum)
    if (!coef) return null
    return round2(coef.cc_fixo + coef.ccd_por_km * distNum)
  }

  // Alíquota efetiva da cotação (mesma usada na composição de rota única — é um dado da
  // cotação, não do destino) — usada pra fechar o valor final de cada linha de destino.
  const aliquotaDestinos = composicao?.aliquota ?? aliquotaPadrao ?? 0.06

  const somaDestinos = useMemo(
    () =>
      destinos.length > 0
        ? round2(destinos.reduce((acc, d) => acc + (calcularCustoDestino(d, aliquotaDestinos, finDestino(d), repassarGiro).valorFinal ?? 0), 0))
        : null,
    [destinos, aliquotaDestinos, giroCtx, repassarGiro], // eslint-disable-line react-hooks/exhaustive-deps
  )

  // Só clientes ativos podem ser escolhidos — exceto o que já está na cotação (pra não sumir ao reabrir).
  const clientesFiltrados = useMemo(() => {
    const termo = normalizar(clienteFiltro.trim())
    const selecionado = form?.cliente_id ?? ''
    return clientes.filter((c) => {
      if (c.status !== 'ativo' && c.id !== selecionado) return false
      if (c.id !== selecionado && escondeTeste(c, editingTeste || mostrarTestes, clienteFiltro)) return false
      if (!termo) return true
      const digitos = termo.replace(/\D/g, '')
      return (
        normalizar(c.razao_social ?? '').includes(termo) ||
        normalizar(c.nome_fantasia ?? '').includes(termo) ||
        (digitos !== '' && (c.cnpj ?? '').replace(/\D/g, '').includes(digitos)) ||
        (digitos !== '' && (c.cpf ?? '').replace(/\D/g, '').includes(digitos))
      )
    })
  }, [clientes, clienteFiltro, form?.cliente_id, editingTeste, mostrarTestes]) // eslint-disable-line react-hooks/exhaustive-deps

  // Sugestão do tomador: compara o documento do cliente com o do remetente/destinatário da NF.
  const tomadorSugerido = useMemo<'' | 'remetente' | 'destinatario' | 'terceiro'>(() => {
    if (!form?.cliente_id) return ''
    const cli = clientes.find((c) => c.id === form.cliente_id)
    const doc = ((cli?.cnpj ?? cli?.cpf) ?? '').replace(/\D/g, '')
    if (!doc) return ''
    if (doc === form.nf_remetente_cnpj.replace(/\D/g, '')) return 'remetente'
    if (doc === form.nf_destinatario_cnpj.replace(/\D/g, '')) return 'destinatario'
    return 'terceiro'
  }, [form?.cliente_id, form?.nf_remetente_cnpj, form?.nf_destinatario_cnpj, clientes]) // eslint-disable-line react-hooks/exhaustive-deps

  // Cliente selecionado e a origem efetiva da cotação: o endereço cadastrado do cliente ou, se o gestor marcou
  // "Coleta em outro local", o endereço informado à mão (regra em lib/origemCotacao.ts).
  const clienteSelecionado = useMemo(
    () => clientes.find((c) => c.id === form?.cliente_id) ?? null,
    [clientes, form?.cliente_id],
  )
  const enderecoOrigemCliente = useMemo(() => enderecoDoCliente(clienteSelecionado), [clienteSelecionado])
  const origem = useMemo(
    () =>
      origemEfetiva(
        {
          origem_manual: !!form?.origem_manual,
          origem_cep: form?.origem_cep ?? '',
          origem_endereco: form?.origem_endereco ?? '',
          cidade_origem: form?.cidade_origem ?? '',
          uf_origem: form?.uf_origem ?? '',
        },
        clienteSelecionado,
      ),
    [form?.origem_manual, form?.origem_cep, form?.origem_endereco, form?.cidade_origem, form?.uf_origem, clienteSelecionado],
  )
  const avisoColetaRemetente = form ? avisoRemetenteDiferente(form, form.nf_remetente_endereco) : null
  const cepColetaRef = useRef<HTMLInputElement | null>(null)

  const agenciadoresAtivos = useMemo(
    () => agenciadores.filter((a) => a.status === 'ativo' || a.id === form?.agenciador_id),
    [agenciadores, form?.agenciador_id], // eslint-disable-line react-hooks/exhaustive-deps
  )

  // Sinais de carga complexa já marcados na cotação → quais custos o sistema sugere.
  const sinaisAtivos = useMemo(() => {
    if (!form) return [] as string[]
    const s: string[] = []
    if (form.checkbox_carga_perigosa_manual) s.push('perigosa')
    if (form.flag_peso_acima_limiar || form.checkbox_carga_indivisivel_manual) s.push('superdimensionada')
    if (form.flag_valor_acima_teto_seguro) s.push('seguro_excedido')
    return s
  }, [form])

  const tiposAtivos = useMemo(() => tiposCusto.filter((t) => t.ativo), [tiposCusto])

  const sugestoes = useMemo(() => {
    const usados = new Set(itens.map((i) => i.tipo_id))
    return tiposAtivos
      .filter((t) => !usados.has(t.id) && t.sugerir_quando.some((q) => sinaisAtivos.includes(q)))
      .map((t) => ({ tipo: t, motivos: t.sugerir_quando.filter((q) => sinaisAtivos.includes(q)) }))
  }, [tiposAtivos, itens, sinaisAtivos])

  const obrigatoriosFaltando = useMemo(() => {
    const usados = new Set(itens.map((i) => i.tipo_id))
    return tiposAtivos.filter((t) => t.obrigatorio && !usados.has(t.id))
  }, [tiposAtivos, itens])

  const tipoPorId = useMemo(() => new Map(tiposCusto.map((t) => [t.id, t])), [tiposCusto])

  // Custos obrigatórios (ex.: pesquisa GR) entram automaticamente e valem o valor padrão —
  // não precisam do card editável cheio, só aparecem como linha fixa no resumo.
  const itensObrigatorios = useMemo(() => itens.filter((i) => tipoPorId.get(i.tipo_id)?.obrigatorio), [itens, tipoPorId])
  const itensOpcionais = useMemo(() => itens.filter((i) => !tipoPorId.get(i.tipo_id)?.obrigatorio), [itens, tipoPorId])

  const projetosFiltrados = useMemo(() => {
    if (!form || !form.cliente_id) return projetos
    return projetos.filter((p) => !p.cliente_id || p.cliente_id === form.cliente_id)
  }, [projetos, form?.cliente_id]) // eslint-disable-line react-hooks/exhaustive-deps

  function limparAuxiliares() {
    setFormError(null)
    setSuccessMsg(null)
    setXmlError(null)
    setShowNovoCliente(false)
    setClienteFiltro('')
    pedagioCalculoRef.current = null
    setShowPerda(false)
    setMotivoPerda('')
    setDetalhePerda('')
    setTipoParaAdicionar('')
    setPracasPedagio([])
    setDestinos([])
    setTipoCotacao('carga_unica')
    setQtdVeiculos(2)
    setBannerConv(null)
    setInfoConv(null)
    setAbaCotacao('padrao')
    setTipoCargaFaltando(false)
    setCargaComplexaAberta(false)
  }

  function abrirNovaCotacao() {
    setForm({
      ...FORM_INICIAL,
      lucro_pct: fracToPctStr(lucroPadrao),
      aliquota_imposto_pct: fracToPctStr(aliquotaPadrao),
      condicao_prazo_id: condicoesPrazo.find((c) => c.padrao_receber)?.id ?? '',
    })
    setEditingId(null)
    setEditingStatus('rascunho')
    setEditingTeste(false)
    setPisoSalvo(null)
    setPrecoLegado(null)
    // Custos obrigatórios (ex.: pesquisa GR) já entram em toda cotação nova.
    setItens(tiposCusto.filter((t) => t.ativo && t.obrigatorio).map(itemDeTipo))
    limparAuxiliares()
  }

  async function carregarItens(cotacaoId: string) {
    setCarregandoItens(true)
    const { data, error } = await supabase
      .from('cotacao_custos_adicionais')
      .select('*')
      .eq('cotacao_id', cotacaoId)
      .order('created_at', { ascending: true })
    setCarregandoItens(false)
    if (error) {
      setFormError(`Não consegui carregar os custos adicionais: ${error.message}`)
      return
    }
    setItens((data ?? []).map(itemDeLinha))
  }

  async function carregarDestinos(cotacaoId: string) {
    setCarregandoDestinos(true)
    const { data, error } = await supabase
      .from('cotacao_destinos')
      .select('*')
      .eq('cotacao_id', cotacaoId)
      .order('ordem', { ascending: true })
    setCarregandoDestinos(false)
    if (error) {
      setFormError(`Não consegui carregar os destinos: ${error.message}`)
      return
    }
    setDestinos((data ?? []).map(destinoDeLinha))
  }

  async function alternarModoTeste(ligar: boolean) {
    if (!editingId) return
    let temRetrato = true
    if (!ligar) {
      const { data: atual } = await supabase.from('cotacoes').select('dados_antes_teste').eq('id', editingId).maybeSingle()
      temRetrato = atual?.dados_antes_teste != null
    }
    const ok = await confirmar(
      ligar
        ? 'Ligar OPERAÇÃO DE TESTE?\n\nRemetente, destinatário, tomador e cliente passam a ser a própria RBR; NF de R$ 1,00, frete de R$ 1,00 e frete do motorista de R$ 1,00, sem pedágio. GR, CIOT, VPO e averbação deixam de barrar a liberação. Os dados atuais ficam guardados e voltam quando o teste for desligado. Os documentos serão REAIS na SEFAZ e devem ser cancelados no fim.'
        : temRetrato
          ? 'Desligar operação de teste?\n\nOs dados originais da cotação serão restaurados (remetente, destinatário, cliente, valores, pedágio e frete do motorista), e a operação volta ao cliente real.'
          : 'Desligar operação de teste?\n\nATENÇÃO: esta cotação foi marcada como teste antes de existir o retrato dos dados originais, então NADA será restaurado. Revise remetente, destinatário, valores e cliente à mão antes de usar.',
    )
    if (!ok) return
    setTrocandoTeste(true)
    setFormError(null)
    const { error } = await supabase.from('cotacoes').update({ eh_teste: ligar }).eq('id', editingId)
    if (!error) {
      const { data } = await supabase.from('cotacoes').select('*').eq('id', editingId).maybeSingle()
      if (data) abrirEdicao(data as Cotacao)
    } else if (error.code === 'PGRST204' || error.code === '42703' || /eh_teste|dados_antes_teste/.test(error.message)) {
      // Gestor publicado antes da migration 20261014_01 (ordem de deploy: migration primeiro).
      setFormError('O modo teste ainda não está disponível: a atualização do banco (migration 20261014_01) não foi aplicada. Avise o responsável técnico.')
    } else {
      setFormError(error.message)
    }
    setTrocandoTeste(false)
  }

  function abrirEdicao(c: Cotacao) {
    setForm({
      cliente_id: c.cliente_id ?? '',
      origem: c.origem || 'gestor',
      agenciador_id: c.agenciador_id ?? '',
      projeto_id: c.projeto_id ?? '',
      nf_chave_acesso: c.nf_chave_acesso ?? '',
      nf_remetente_razao_social: c.nf_remetente_razao_social ?? '',
      nf_remetente_cnpj: c.nf_remetente_cnpj ?? '',
      nf_destinatario_razao_social: c.nf_destinatario_razao_social ?? '',
      nf_destinatario_cnpj: c.nf_destinatario_cnpj ?? '',
      nf_numero: c.nf_numero ?? '',
      nf_serie: c.nf_serie ?? '',
      nf_data_emissao: c.nf_data_emissao ?? '',
      nf_produto_predominante: c.nf_produto_predominante ?? '',
      nf_quantidade_volumes: c.nf_quantidade_volumes != null ? String(c.nf_quantidade_volumes) : '',
      nf_remetente_ie: c.nf_remetente_ie ?? '',
      nf_destinatario_ie: c.nf_destinatario_ie ?? '',
      nf_remetente_endereco: (c.nf_remetente_endereco as EnderecoNFe | null) ?? null,
      nf_destinatario_endereco: (c.nf_destinatario_endereco as EnderecoNFe | null) ?? null,
      tomador_papel: (c.tomador_papel as CotacaoFormState['tomador_papel']) ?? '',
      cidade_origem: c.cidade_origem ?? '',
      uf_origem: c.uf_origem ?? '',
      ...origemDaCotacao(c),
      cidade_destino: c.cidade_destino ?? '',
      uf_destino: c.uf_destino ?? '',
      endereco_destino: c.endereco_destino ?? '',
      pontos_coleta_adicionais: c.pontos_coleta_adicionais ?? '',
      peso_bruto_kg: c.peso_bruto_kg != null ? String(c.peso_bruto_kg) : '',
      valor_nf: c.valor_nf != null ? String(c.valor_nf) : '',
      natureza_operacao: c.natureza_operacao ?? '',
      ncms_produtos: c.ncms_produtos && c.ncms_produtos.length > 0 ? c.ncms_produtos.join(', ') : '',
      tabela: c.tabela_antt ?? '',
      tipo_carga: c.tipo_carga ?? '',
      eixos: c.eixos != null ? String(c.eixos) : '',
      distancia_km: c.distancia_km != null ? String(c.distancia_km) : '',
      checkbox_carga_perigosa_manual: c.checkbox_carga_perigosa_manual,
      checkbox_carga_indivisivel_manual: c.checkbox_carga_indivisivel_manual,
      flag_peso_acima_limiar: c.flag_peso_acima_limiar,
      flag_valor_acima_teto_seguro: c.flag_valor_acima_teto_seguro,
      valor_frete_motorista: c.valor_frete_motorista != null ? String(c.valor_frete_motorista) : '',
      pedagio: c.pedagio != null ? String(c.pedagio) : '',
      faixa_risco_seguro: c.faixa_risco_seguro ?? '',
      // Cotação antiga só tinha o valor em R$ da TAG — sem a taxa não dá pra reconstruir o %.
      taxa_seguro_tag_pct: fracToPctStr(c.taxa_seguro_tag_pct),
      aliquota_imposto_pct: fracToPctStr(c.aliquota_imposto_pct ?? (c.valor_frete_motorista == null ? aliquotaPadrao : null)),
      lucro_pct: fracToPctStr(c.lucro_pct ?? (c.valor_frete_motorista == null ? lucroPadrao : null)),
      preco_modo: c.preco_modo === 'valor_final' ? 'valor_final' : 'lucro_pct',
      valor_final_manual: c.preco_modo === 'valor_final' && c.valor_total != null ? String(c.valor_total) : '',
      giro_repasse_pct: c.giro_repasse_pct != null ? String(c.giro_repasse_pct) : '100',
      giro_dias_transito: c.giro_dias_transito != null ? String(c.giro_dias_transito) : '',
      xml_danfe_url: c.xml_danfe_url ?? '',
      prazo_modo: c.prazo_personalizado ? 'personalizado' : 'regra',
      condicao_prazo_id: c.condicao_prazo_id ?? '',
      prazo_personalizado: (c.prazo_personalizado as unknown as RegraPrazo | null) ?? null,
      forma_recebimento: c.forma_recebimento ?? 'boleto',
      validade_dias: c.validade_dias != null ? String(c.validade_dias) : '5',
      prazo_recebimento: (c.prazo_recebimento as CotacaoFormState['prazo_recebimento']) ?? '',
      prazo_entrega: c.prazo_entrega ?? '',
      observacoes: c.observacoes ?? '',
    })
    setEditingId(c.id)
    setEditingStatus(c.status)
    setEditingTeste(c.eh_teste === true)
    setPisoInfo(null)
    setPisoSalvo(c.piso_antt_calculado)
    setPrecoLegado(
      c.valor_frete_motorista == null && (c.valor_total != null || c.lucro_rbr != null)
        ? { valorTotal: c.valor_total, lucro: c.lucro_rbr }
        : null,
    )
    limparAuxiliares()
    const pracasSalvas = Array.isArray(c.pedagio_pracas) ? (c.pedagio_pracas as unknown as PracaSelecionada[]) : []
    setPracasPedagio(pracasSalvas)
    setItens([])
    carregarItens(c.id)
    carregarDestinos(c.id)
    setTipoCotacao((c.tipo_cotacao as TipoCotacaoValor | null) ?? 'carga_unica')
    setQtdVeiculos(Math.max(2, c.qtd_veiculos ?? 2))
  }

  // Cliente já negociou antes? Repete o último prazo combinado com ele.
  async function sugerirPrazoDoCliente(clienteId: string) {
    const { data } = await supabase
      .from('cotacoes')
      .select('condicao_prazo_id, prazo_personalizado, forma_recebimento')
      .eq('cliente_id', clienteId)
      .or('condicao_prazo_id.not.is.null,prazo_personalizado.not.is.null')
      .order('created_at', { ascending: false })
      .limit(1)
    const ult = data?.[0]
    if (!ult) return
    setForm((f) =>
      f
        ? {
            ...f,
            prazo_modo: ult.prazo_personalizado ? 'personalizado' : 'regra',
            condicao_prazo_id: ult.condicao_prazo_id ?? f.condicao_prazo_id,
            prazo_personalizado: (ult.prazo_personalizado as unknown as RegraPrazo | null) ?? null,
            forma_recebimento: ult.forma_recebimento ?? f.forma_recebimento,
          }
        : f,
    )
  }

  function fecharForm() {
    setForm(null)
    setEditingId(null)
  }

  // Fechar pelo X, pelo botão do topo ou pelo Esc: com alteração não salva, pede confirmação e, se o gestor
  // descartar, apaga o rascunho. (Clicar no fundo não fecha mais o painel.)
  async function pedirParaFechar() {
    if (rascunho.sujo && !(await confirmar('Descartar o que você preencheu?', { sim: 'Descartar', nao: 'Continuar preenchendo' }))) return
    if (rascunho.sujo) rascunho.limpar()
    fecharForm()
    if (voltaAoQuadro) navigate('/quadros?q=comercial')
    else if (voltaConversa) navigate(voltaConversa)
  }

  async function processXmlFile(file: File) {
    if (!form) return
    setXmlError(null)
    try {
      const texto = await file.text()
      const dados = parseNFeXml(texto)
      if (!dados) {
        setXmlError('Não foi possível ler este arquivo como XML de NF-e. Verifique se é o arquivo correto.')
        return
      }
      // Com "Coleta em outro local", o remetente da NF-e só troca a origem se o gestor confirmar.
      const remetenteMuda =
        !!dados.remetente.cidade && (dados.remetente.cidade !== form?.cidade_origem || (dados.remetente.uf ?? '') !== form?.uf_origem)
      const manterColeta =
        !!form?.origem_manual &&
        remetenteMuda &&
        !(await confirmar(
          `A NF-e tem o remetente em ${dados.remetente.cidade}/${dados.remetente.uf ?? '?'}, mas a coleta foi informada em ${form.cidade_origem}/${form.uf_origem}.\n\nTrocar a origem para o endereço do remetente?`,
          { sim: 'Usar o remetente', nao: 'Manter a coleta' },
        ))
      setForm((f) =>
        f
          ? {
              ...f,
              nf_chave_acesso: dados.chaveAcesso ?? f.nf_chave_acesso,
              nf_remetente_razao_social: dados.remetente.razaoSocial ?? f.nf_remetente_razao_social,
              nf_remetente_cnpj: dados.remetente.cnpj ?? f.nf_remetente_cnpj,
              nf_destinatario_razao_social: dados.destinatario.razaoSocial ?? f.nf_destinatario_razao_social,
              nf_destinatario_cnpj: dados.destinatario.cnpjOuCpf ?? f.nf_destinatario_cnpj,
              nf_numero: dados.numero ?? f.nf_numero,
              nf_serie: dados.serie ?? f.nf_serie,
              nf_data_emissao: dados.dataEmissao ?? f.nf_data_emissao,
              nf_produto_predominante: dados.produtoPredominante ?? f.nf_produto_predominante,
              nf_quantidade_volumes: dados.quantidadeVolumes != null ? String(dados.quantidadeVolumes) : f.nf_quantidade_volumes,
              nf_remetente_ie: dados.remetente.ie ?? f.nf_remetente_ie,
              nf_destinatario_ie: dados.destinatario.ie ?? f.nf_destinatario_ie,
              nf_remetente_endereco: dados.remetente.endereco ?? f.nf_remetente_endereco,
              nf_destinatario_endereco: dados.destinatario.endereco ?? f.nf_destinatario_endereco,
              ...(manterColeta
                ? {}
                : {
                    cidade_origem: dados.remetente.cidade ?? f.cidade_origem,
                    uf_origem: dados.remetente.uf ?? f.uf_origem,
                    ...(f.origem_manual && remetenteMuda ? { origem_manual: false, origem_cep: '', origem_endereco: '' } : {}),
                  }),
              cidade_destino: dados.destinatario.cidade ?? f.cidade_destino,
              uf_destino: dados.destinatario.uf ?? f.uf_destino,
              peso_bruto_kg: dados.pesoBrutoKg != null ? String(dados.pesoBrutoKg) : f.peso_bruto_kg,
              valor_nf: dados.valorNota != null ? String(dados.valorNota) : f.valor_nf,
              natureza_operacao: dados.naturezaOperacao ?? f.natureza_operacao,
              ncms_produtos: dados.ncmsProdutos.length > 0 ? dados.ncmsProdutos.join(', ') : f.ncms_produtos,
            }
          : f,
      )
    } catch {
      setXmlError('Erro ao ler o arquivo selecionado.')
    }
  }

  // Remetente/destinatário: ao sair do CNPJ, completa razão social, IE e endereço (só o que está vazio).
  async function autoParteNf(parte: 'remetente' | 'destinatario', valor: string) {
    if (soDigitos(valor).length !== 14) return
    const r = await consultarCnpj(valor)
    const d = r.dados
    if (!d) return
    const vazio = (x: string | null | undefined) => !x || !x.trim()
    setForm((f) => {
      if (!f) return f
      const rz = parte === 'remetente' ? 'nf_remetente_razao_social' : 'nf_destinatario_razao_social'
      const ie = parte === 'remetente' ? 'nf_remetente_ie' : 'nf_destinatario_ie'
      const en = parte === 'remetente' ? 'nf_remetente_endereco' : 'nf_destinatario_endereco'
      const atual = f[en] ?? { logradouro: null, numero: null, complemento: null, bairro: null, municipio: null, codigo_ibge: null, uf: null, cep: null }
      const pega = (a: string | null, b: string | null) => (vazio(a) ? b : a)
      return {
        ...f,
        [rz]: vazio(f[rz]) ? (d.razao_social ?? '') : f[rz],
        [ie]: vazio(f[ie]) ? (d.inscricao_estadual ?? '') : f[ie],
        [en]: {
          logradouro: pega(atual.logradouro, d.logradouro),
          numero: pega(atual.numero, d.numero_endereco),
          complemento: pega(atual.complemento, d.complemento),
          bairro: pega(atual.bairro, d.bairro),
          municipio: pega(atual.municipio, d.cidade),
          codigo_ibge: pega(atual.codigo_ibge, d.codigo_ibge),
          uf: pega(atual.uf, d.uf),
          cep: pega(atual.cep, d.cep),
          telefone: pega(atual.telefone ?? null, d.telefone),
        },
      }
    })
  }

  async function handleXmlUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    await processXmlFile(file)
  }

  function handleXmlDragOver(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault()
    setXmlArrastando(true)
  }

  function handleXmlDragLeave(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault()
    setXmlArrastando(false)
  }

  async function handleXmlDrop(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault()
    setXmlArrastando(false)
    const file = e.dataTransfer.files?.[0]
    if (!file) return
    await processXmlFile(file)
  }

  // Completa o cadastro rápido com a Receita. O contato que a pessoa já tem vale mais que o da Receita.
  async function puxarReceita(cnpj: string) {
    const { dados } = await consultarCnpj(cnpj)
    if (!dados) return
    setNovoClienteDados(dados)
    setNovoClienteRazao((v) => v.trim() || dados.razao_social || '')
    setNovoClienteContato((c) => ({ ...c, whatsapp: c.whatsapp || formatarTelefone(dados.telefone), email: c.email || (dados.email?.toLowerCase() ?? '') }))
  }
  // Lead da Prospecção: se o CNPJ já é cliente, só escolhe; se não é, abre o cadastro preenchido para conferir.
  async function clienteDoLead(cnpj: string) {
    const { data } = await supabase.from('clientes').select('id').in('cnpj', [cnpj, cnpj.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5')]).is('deleted_at', null).limit(1)
    const ja = data?.[0]?.id
    if (ja) return setForm((f) => (f ? { ...f, cliente_id: ja } : f))
    abrirCadastroDoLead(cnpj)
    await puxarReceita(cnpj)
  }
  function abrirCadastroDoLead(cnpj: string) {
    setNovoClienteTipo('PJ')
    setNovoClienteCnpj(cnpj)
    setNovoClienteRazao(params.get('empresa') ?? '')
    setNovoClienteContato({ nome: params.get('contato') ?? '', whatsapp: formatarTelefone(params.get('fone')), email: params.get('email') ?? '' })
    setShowNovoCliente(true)
  }

  // Mesmas regras do cadastro completo de clientes (Cadastros): PJ exige razão social + CNPJ, PF exige nome + CPF.
  async function criarClienteInline() {
    setErroNovoCliente(null)
    const pf = novoClienteTipo === 'PF'
    if (!novoClienteRazao.trim()) {
      setErroNovoCliente(pf ? 'Informe o nome.' : 'Informe a razão social.')
      return
    }
    if (!novoClienteCnpj.trim()) {
      setErroNovoCliente(pf ? 'Informe o CPF (pessoa física).' : 'Informe o CNPJ (pessoa jurídica).')
      return
    }
    setCriandoCliente(true)
    try {
      const { data, error } = await supabase
        .from('clientes')
        .insert({
          tipo_pessoa_doc: novoClienteTipo,
          razao_social: novoClienteRazao.trim(),
          cnpj: pf ? null : novoClienteCnpj.trim(),
          cpf: pf ? novoClienteCnpj.trim() : null,
          origem: 'gestor',
          ...(!pf && novoClienteDados
            ? {
                nome_fantasia: novoClienteDados.nome_fantasia,
                inscricao_estadual: novoClienteDados.inscricao_estadual,
                cep: novoClienteDados.cep,
                logradouro: novoClienteDados.logradouro,
                numero_endereco: novoClienteDados.numero_endereco,
                complemento: novoClienteDados.complemento,
                bairro: novoClienteDados.bairro,
                cidade: novoClienteDados.cidade,
                uf: novoClienteDados.uf,
              }
            : {}),
          nome_contato_comercial: novoClienteContato.nome.trim() || null,
          celular_whatsapp: novoClienteContato.whatsapp.trim() || null,
          email: novoClienteContato.email.trim().toLowerCase() || null,
        })
        .select()
        .single()
      if (error || !data) throw error ?? new Error('Falha ao criar cliente.')
      await loadClientes()
      setForm((f) => (f ? { ...f, cliente_id: data.id } : f))
      setNovoClienteRazao('')
      setNovoClienteCnpj('')
      setNovoClienteDados(null)
      setNovoClienteContato({ nome: '', whatsapp: '', email: '' })
      setShowNovoCliente(false)
    } catch (e) {
      setErroNovoCliente(e instanceof Error ? e.message : 'Erro ao criar cliente.')
    } finally {
      setCriandoCliente(false)
    }
  }

  function usarPisoComoFrete() {
    if (pisoReferencia == null) return
    setForm((f) => (f ? { ...f, valor_frete_motorista: String(round2(pisoReferencia)) } : f))
  }

  function escolherFaixaSeguro(faixa: string) {
    const encontrada = faixasSeguro.find((x) => x.faixa === faixa)
    setForm((f) =>
      f
        ? {
            ...f,
            faixa_risco_seguro: faixa,
            taxa_seguro_tag_pct: encontrada ? fracToPctStr(encontrada.pct) : f.taxa_seguro_tag_pct,
          }
        : f,
    )
  }

  function editarTaxaSeguro(valor: string) {
    const n = numOrNull(valor)
    const casada = n != null ? faixasSeguro.find((x) => Math.abs(x.pct * 100 - n) < 1e-9) : undefined
    setForm((f) =>
      f ? { ...f, taxa_seguro_tag_pct: valor, faixa_risco_seguro: casada ? casada.faixa : valor.trim() ? 'personalizada' : '' } : f,
    )
  }

  function editarLucroPct(valor: string) {
    setForm((f) => (f ? { ...f, lucro_pct: valor, preco_modo: 'lucro_pct', valor_final_manual: '' } : f))
  }

  function editarValorFinal(valor: string) {
    setForm((f) =>
      f
        ? valor.trim() === ''
          ? { ...f, preco_modo: 'lucro_pct', valor_final_manual: '' }
          : { ...f, preco_modo: 'valor_final', valor_final_manual: valor }
        : f,
    )
  }

  function voltarParaLucroPct() {
    setForm((f) =>
      f
        ? {
            ...f,
            preco_modo: 'lucro_pct',
            valor_final_manual: '',
            lucro_pct: composicao?.lucroPct != null ? fracToPctStr(Number(composicao.lucroPct.toFixed(4))) : f.lucro_pct,
          }
        : f,
    )
  }

  function montarPatch(f: CotacaoFormState): CotacaoUpdate {
    const ncms = f.ncms_produtos
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    const flagPeso = pesoLimiarKg != null ? (f.peso_bruto_kg.trim() !== '' && (numOrNull(f.peso_bruto_kg) ?? 0) >= pesoLimiarKg) : f.flag_peso_acima_limiar
    const comp = calcularComposicao(f, lucroPadrao, itens, giroCtx)
    const taxaPct = numOrNull(f.taxa_seguro_tag_pct)
    const aliqPct = numOrNull(f.aliquota_imposto_pct)
    const lucroPctDigitado = numOrNull(f.lucro_pct)
    const modoValorFinal = f.preco_modo === 'valor_final' && numOrNull(f.valor_final_manual) != null

    // Preço: só mexe nos campos de resultado quando o frete do motorista foi informado. Numa cotação
    // antiga (sem frete do motorista), mantém o valor que já estava salvo até alguém preencher o frete.
    const preco: CotacaoUpdate =
      comp.frete == null && precoLegado
        ? {}
        : {
            valor_total: comp.valorFinal,
            lucro_rbr: comp.lucro,
            valor_imposto: comp.imposto,
            margem_ajustada: comp.margem,
            lucro_pct: modoValorFinal
              ? comp.lucroPct
              : lucroPctDigitado != null
                ? lucroPctDigitado / 100
                : lucroPadrao,
            preco_modo: modoValorFinal ? 'valor_final' : 'lucro_pct',
            // Giro desligado (custo fixo mensal): não regrava custo_financeiro/giro_* — o que já estava salvo fica como histórico.
            ...(giroParams.ativo
              ? {
                  custo_financeiro: comp.custoFinanceiro,
                  giro_repassar: (numOrNull(f.giro_repasse_pct) ?? 100) > 0,
                  giro_repasse_pct: Math.min(Math.max(numOrNull(f.giro_repasse_pct) ?? 100, 0), 100),
                  giro_dias_transito: numOrNull(f.giro_dias_transito),
                  giro_aporte: comp.giro?.aporte ?? null,
                  giro_taxa_efetiva: comp.giro?.taxaEfetiva ?? null,
                }
              : {}),
          }

    // Cotação com múltiplos destinos: o valor final ao cliente é a soma das linhas de destino,
    // não a composição de preço de rota única acima (que fica de fora — não faz sentido com
    // vários destinos e preços diferentes cada um).
    const somaDestinosPatch =
      destinos.length > 0
        ? round2(destinos.reduce((acc, d) => acc + (calcularCustoDestino(d, aliquotaDestinos, finDestino(d), repassarGiro).valorFinal ?? 0), 0))
        : null

    return {
      ...preco,
      ...(somaDestinosPatch != null ? { valor_total: somaDestinosPatch } : {}),
      valor_frete_motorista: comp.frete,
      faixa_risco_seguro: f.faixa_risco_seguro || null,
      taxa_seguro_tag_pct: taxaPct != null ? taxaPct / 100 : null,
      valor_seguro_tag: taxaPct != null ? comp.seguroTag : precoLegado ? undefined : null,
      aliquota_imposto_pct: aliqPct != null ? aliqPct / 100 : null,
      tabela_antt: f.tabela || null,
      cliente_id: f.cliente_id || null,
      origem: f.origem.trim() || 'gestor',
      agenciador_id: f.origem === 'agenciador' ? f.agenciador_id || null : null,
      projeto_id: f.projeto_id || null,
      nf_chave_acesso: f.nf_chave_acesso.trim() || null,
      nf_remetente_razao_social: f.nf_remetente_razao_social.trim() || null,
      nf_remetente_cnpj: f.nf_remetente_cnpj.trim() || null,
      nf_destinatario_razao_social: f.nf_destinatario_razao_social.trim() || null,
      nf_destinatario_cnpj: f.nf_destinatario_cnpj.trim() || null,
      nf_numero: f.nf_numero.trim() || null,
      nf_serie: f.nf_serie.trim() || null,
      nf_data_emissao: f.nf_data_emissao || null,
      nf_produto_predominante: f.nf_produto_predominante.trim() || null,
      nf_quantidade_volumes: numOrNull(f.nf_quantidade_volumes),
      nf_remetente_ie: f.nf_remetente_ie.trim() || null,
      nf_destinatario_ie: f.nf_destinatario_ie.trim() || null,
      nf_remetente_endereco: f.nf_remetente_endereco as unknown as Json,
      nf_destinatario_endereco: f.nf_destinatario_endereco as unknown as Json,
      tomador_papel: f.tomador_papel || null,
      ...patchOrigem(f, clienteSelecionado),
      cidade_destino: f.cidade_destino.trim() || null,
      uf_destino: f.uf_destino.trim().toUpperCase() || null,
      endereco_destino: f.endereco_destino.trim() || null,
      pontos_coleta_adicionais: f.pontos_coleta_adicionais.trim() || null,
      peso_bruto_kg: numOrNull(f.peso_bruto_kg),
      valor_nf: numOrNull(f.valor_nf),
      natureza_operacao: f.natureza_operacao.trim() || null,
      ncms_produtos: ncms.length > 0 ? ncms : null,
      tipo_carga: f.tipo_carga || null,
      eixos: numOrNull(f.eixos),
      distancia_km: numOrNull(f.distancia_km),
      checkbox_carga_perigosa_manual: f.checkbox_carga_perigosa_manual,
      checkbox_carga_indivisivel_manual: f.checkbox_carga_indivisivel_manual,
      flag_peso_acima_limiar: flagPeso,
      flag_valor_acima_teto_seguro: f.flag_valor_acima_teto_seguro,
      pedagio: numOrNull(f.pedagio),
      // Origem do pedágio: repom só se o valor aceito do cálculo automático continua igual ao do campo; senão manual.
      // Só com a flag do Repom ligada (as colunas vêm da migração 20261112-1200; com a flag desligada nada novo é enviado ao banco).
      ...(!REPOM_FRONT_LIGADO
        ? {}
        : pedagioRepomRef.current && pedagioRepomRef.current.valor === String(f.pedagio)
        ? { pedagio_origem: 'repom', pedagio_consultado_em: pedagioRepomRef.current.consultadoEm }
        : { pedagio_origem: numOrNull(f.pedagio) != null ? 'manual' : null, pedagio_consultado_em: null }),
      ...(pedagioCalculoRef.current && pedagioCalculoRef.current.valor === String(f.pedagio)
        ? {
            pedagio_origem: 'repom',
            pedagio_consultado_em: pedagioCalculoRef.current.dados.consultadoEm,
            pedagio_ida: pedagioCalculoRef.current.dados.pedagio_ida,
            pedagio_volta: pedagioCalculoRef.current.dados.pedagio_volta,
            incluir_volta: pedagioCalculoRef.current.dados.incluir_volta,
            pedagio_ambiente: pedagioCalculoRef.current.dados.pedagio_ambiente,
            rota_descricao: pedagioCalculoRef.current.dados.rota_descricao,
          }
        : {}),
      pedagio_pracas: pracasPedagio.length > 0 ? (pracasPedagio as unknown as Json) : null,
      piso_antt_calculado: pisoInfo != null ? round2(pisoInfo.calculado) : pisoSalvo,
      xml_danfe_url: f.xml_danfe_url.trim() || null,
      condicao_prazo_id: f.prazo_modo === 'regra' ? f.condicao_prazo_id || null : null,
      prazo_personalizado: f.prazo_modo === 'personalizado' && f.prazo_personalizado ? (f.prazo_personalizado as unknown as Json) : null,
      forma_recebimento: f.forma_recebimento || 'boleto',
      validade_dias: numOrNull(f.validade_dias) ?? 5,
      prazo_recebimento: f.prazo_recebimento || null,
      prazo_entrega: f.prazo_entrega.trim() || null,
      observacoes: f.observacoes.trim() || null,
    }
  }

  function itensParaBanco() {
    return itens.map((i) => {
      const unit = numOrNull(i.valor_unitario) ?? 0
      return {
        tipo_id: i.tipo_id,
        descricao: i.descricao.trim(),
        forma_calculo: i.forma_calculo,
        quantidade: i.forma_calculo === 'pct_valor_nf' ? 1 : numOrNull(i.quantidade) ?? 0,
        valor_unitario: i.forma_calculo === 'pct_valor_nf' ? unit / 100 : unit,
        recebedor: i.recebedor,
        fornecedor_id: i.recebedor === 'fornecedor' ? i.fornecedor_id : '',
      }
    })
  }

  function validarItens(): string | null {
    for (const i of itens) {
      if (numOrNull(i.valor_unitario) != null && (numOrNull(i.valor_unitario) ?? 0) < 0) return 'Custo adicional com valor negativo.'
      if (i.forma_calculo !== 'pct_valor_nf' && (numOrNull(i.quantidade) ?? 0) < 0) return 'Custo adicional com quantidade negativa.'
    }
    return null
  }

  function validarDestinos(): string | null {
    if (tipoCotacao === 'varias_entregas' && destinos.length === 0) return 'Várias entregas: adicione ao menos um destino.'
    for (const d of destinos) {
      const n = Number(d.cargas ?? '1')
      if (!Number.isInteger(n) || n < 1) return 'Número de cargas de cada destino precisa ser um inteiro maior que zero.'
    }
    for (const d of destinos) {
      if (!d.endereco.trim()) return 'Preencha o endereço de entrega em todo destino lançado.'
      const r = calcularCustoDestino(d, aliquotaDestinos, finDestino(d), repassarGiro)
      if (r.erro) return r.erro
      if (r.valorFinal == null || r.valorFinal <= 0) return 'Todo destino precisa de frete do motorista preenchido, pra calcular o valor final.'
    }
    return null
  }

  // Grava cotação + lista de custos adicionais e devolve a linha final (já recalculada pelo banco).
  async function gravarTudo(extra: CotacaoUpdate = {}): Promise<Cotacao> {
    if (!form) throw new Error('Formulário vazio.')
    if (form.prazo_modo === 'personalizado') {
      const r = form.prazo_personalizado
      if (!r || !r.parcelas.length) throw new Error('Defina ao menos uma parcela no prazo de recebimento.')
      const soma = r.parcelas.reduce((s, p) => s + (Number(p.percentual) || 0), 0)
      if (r.parcelas.some((p) => !(Number(p.percentual) > 0) || !(Number(p.dias) >= 0))) throw new Error('Prazo de recebimento: cada parcela precisa de % maior que zero e dias 0 ou mais.')
      if (Math.abs(soma - 100) > 0.01) throw new Error(`Prazo de recebimento: as parcelas somam ${soma.toLocaleString('pt-BR')}% — precisam somar 100%.`)
      if (r.modo === 'fechamento_mensal' && !r.dia_fixo) throw new Error('Prazo de recebimento: informe o dia do vencimento do fechamento mensal.')
    }
    const patch = montarPatch(form)
    let id = editingId
    if (!id) {
      const { data, error } = await supabase.from('cotacoes').insert(patch).select().single()
      if (error || !data) throw error ?? new Error('Falha ao criar cotação.')
      id = data.id
      setEditingId(data.id)
    } else {
      const { error } = await supabase.from('cotacoes').update(patch).eq('id', id)
      if (error) throw error
    }
    const tipoGrav: TipoCotacaoValor = destinos.length > 0 ? 'varias_entregas' : tipoCotacao
    const { error: errTipo } = await supabase
      .from('cotacoes')
      .update({
        tipo_cotacao: tipoGrav,
        qtd_veiculos: tipoGrav === 'veiculos_juntos' ? qtdVeiculos : 1,
        cargas_total: tipoGrav === 'varias_entregas' ? destinos.reduce((a, d) => a + Math.max(1, Math.floor(Number(d.cargas) || 1)), 0) : tipoGrav === 'veiculos_juntos' ? qtdVeiculos : 1,
      })
      .eq('id', id)
    if (errTipo) throw errTipo
    const { error: errItens } = await supabase.rpc('salvar_custos_adicionais_cotacao', {
      p_cotacao_id: id,
      p_itens: itensParaBanco(),
    })
    if (errItens) throw errItens
    // Destinos: apaga tudo que estava salvo e regrava a lista atual da tela (mesmo padrão
    // simples de "substituir tudo" usado pros custos adicionais, sem RPC porque aqui não tem
    // recálculo de gatilho no banco).
    const { error: errDelDestinos } = await supabase.from('cotacao_destinos').delete().eq('cotacao_id', id)
    if (errDelDestinos) throw errDelDestinos
    if (destinos.length > 0) {
      const { error: errInsDestinos } = await supabase.from('cotacao_destinos').insert(
        destinos.map((d, i) => ({
          cotacao_id: id as string,
          ordem: i,
          cidade_destino: d.cidade?.trim() || null,
          uf_destino: d.uf?.trim().toUpperCase() || null,
          endereco_entrega: d.endereco.trim(),
          tabela_antt: d.tabela || null,
          tipo_carga: d.tipo_carga || null,
          eixos: numOrNull(d.eixos),
          distancia_km: numOrNull(d.distancia_km),
          piso_antt_referencia: pisoRefDestino(d),
          frete_motorista: numOrNull(d.frete_motorista),
          pedagio: numOrNull(d.pedagio),
          margem_pct: (numOrNull(d.margem_pct) ?? 0) / 100,
          valor: calcularCustoDestino(d, aliquotaDestinos, finDestino(d), repassarGiro).valorFinal ?? 0,
          custo_financeiro: finDestino(d),
          cargas_previstas: Math.max(1, Math.floor(Number(d.cargas) || 1)),
        })),
      )
      if (errInsDestinos) throw errInsDestinos
    }
    if (Object.keys(extra).length > 0) {
      const { error } = await supabase.from('cotacoes').update(extra).eq('id', id)
      if (error) throw error
    }
    const { data: final, error: errFinal } = await supabase.from('cotacoes').select('*').eq('id', id).single()
    if (errFinal || !final) throw errFinal ?? new Error('Falha ao reler a cotação.')
    avisarMudanca()
    return final
  }

  async function salvar() {
    if (!form) return
    setFormError(null)
    setSuccessMsg(null)
    if (!form.cliente_id) {
      setFormError('Selecione ou cadastre um cliente antes de salvar.')
      return
    }
    if (!exigirOrigemManual()) return
    if (composicao?.erro) {
      setFormError(composicao.erro)
      return
    }
    const erroItens = validarItens()
    if (erroItens) {
      setFormError(erroItens)
      return
    }
    const erroDestinos = validarDestinos()
    if (erroDestinos) {
      setFormError(erroDestinos)
      return
    }
    setSaving(true)
    try {
      const eraNova = !editingId
      let final = await gravarTudo()
      // Salvou com preço, já conta como enviada (Pedro, 22/12): sem a etapa "Criar cotação" no Quadro.
      const virouEnviada = final.status === 'rascunho' && Number(final.valor_total ?? 0) > 0 && !erroTipoCarga(form.tipo_carga)
      if (virouEnviada) {
        const { error } = await supabase.from('cotacoes').update({ status: 'enviada' }).eq('id', final.id)
        if (error) throw error
        final = { ...final, status: 'enviada' }
        avisarMudanca()
      }
      rascunho.limpar()
      if (eraNova) removerRascunho(CHAVE_RASCUNHO_NOVA)
      setEditingStatus(final.status)
      sincronizarComBanco(final)
      setSuccessMsg(virouEnviada ? 'Cotação salva. No Quadro ela já está em Enviada; se ainda não mandou para o cliente, use "Enviar por e-mail" aqui ao lado.' : eraNova ? 'Cotação criada. Falta o preço para ela ir para Enviada.' : 'Cotação atualizada com sucesso.')
      await load()
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Erro ao salvar cotação.')
    } finally {
      setSaving(false)
    }
  }

  // Depois de gravar, o banco é quem manda: confere que o valor final gravado bate com o da tela.
  function sincronizarComBanco(c: Cotacao) {
    setPisoSalvo(c.piso_antt_calculado)
    if (c.valor_frete_motorista != null) setPrecoLegado(null)
    const telaFinal = composicao?.valorFinal ?? null
    if (c.valor_total != null && telaFinal != null && Math.abs(c.valor_total - telaFinal) >= 0.01) {
      setFormError(
        `Atenção: o valor final gravado no banco (${formatMoney(c.valor_total)}) ficou diferente do mostrado na tela (${formatMoney(telaFinal)}). Reabra a cotação pra conferir.`,
      )
    }
  }

  // Tipo de carga obrigatório para enviar/converter (regra em lib/cotacaoValidacao.ts). Mostra a mensagem, volta para a
  // aba do campo e põe o foco nele. Salvar rascunho não passa por aqui.
  // Coleta em outro local exige CEP, cidade e UF (lib/origemCotacao.ts). Fora desse modo não bloqueia nada.
  function exigirOrigemManual(): boolean {
    const erro = form ? erroOrigemManual(form) : null
    if (!erro) return true
    setFormError(erro)
    setAbaCotacao('padrao')
    setTimeout(() => {
      cepColetaRef.current?.focus()
      cepColetaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 50)
    return false
  }

  function exigirTipoCarga(): boolean {
    const erro = erroTipoCarga(form?.tipo_carga)
    setTipoCargaFaltando(!!erro)
    if (!erro) return true
    setFormError(erro)
    setAbaCotacao('padrao')
    setTimeout(() => {
      tipoCargaRef.current?.focus()
      tipoCargaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 50)
    return false
  }

  // Enviar grava tudo que está na tela (inclusive custos adicionais) e marca como enviada.
  async function enviar(ok = 'Cotação salva e marcada como enviada.') {
    if (!form || !editingId) return
    setFormError(null)
    setSuccessMsg(null)
    if (!exigirTipoCarga()) return
    if (!exigirOrigemManual()) return
    if (composicao?.erro) {
      setFormError(composicao.erro)
      return
    }
    const erroItens = validarItens()
    if (erroItens) {
      setFormError(erroItens)
      return
    }
    const erroDestinos = validarDestinos()
    if (erroDestinos) {
      setFormError(erroDestinos)
      return
    }
    setSaving(true)
    try {
      const final = await gravarTudo({ status: 'enviada' })
      rascunho.limpar()
      sincronizarComBanco(final)
      setEditingStatus('enviada')
      setSuccessMsg(ok)
      await load()
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Erro ao enviar cotação.')
    } finally {
      setSaving(false)
    }
  }


  // Validações antes de converter. Devolve a mensagem de erro ou null.
  function erroParaConverter(): string | null {
    if (!form) return 'Formulário vazio.'
    if (!form.cliente_id) return 'Selecione um cliente antes de converter em operação.'
    const erroTipo = erroTipoCarga(form.tipo_carga)
    if (erroTipo) return erroTipo
    const erroOrigem = erroOrigemManual(form)
    if (erroOrigem) return erroOrigem
    const erroDest = validarDestinos()
    if (erroDest) return erroDest
    if (destinos.length === 0) {
      if (composicao?.frete == null || composicao.valorFinal == null) return 'Preencha o frete do motorista (e o restante da composição do preço) antes de converter em operação.'
      if (composicao.erro) return composicao.erro
      if (freteAbaixoDoPiso) {
        return `O frete do motorista (${formatMoney(composicao.frete)}) está abaixo do piso mínimo ANTT (${formatMoney(pisoReferencia)}). Pela lei o motorista não pode receber menos que o piso — o CIOT é rejeitado. Ajuste antes de converter.`
      }
    }
    if (obrigatoriosFaltando.length > 0) return `Custo obrigatório faltando: ${obrigatoriosFaltando.map((t) => t.nome).join(', ')}.`
    return validarItens()
  }

  const tipoEfetivo: TipoCotacaoValor = destinos.length > 0 ? 'varias_entregas' : tipoCotacao
  const cargasTotalForm =
    tipoEfetivo === 'varias_entregas' ? destinos.reduce((a, d) => a + Math.max(1, Math.floor(Number(d.cargas) || 1)), 0) : tipoEfetivo === 'veiculos_juntos' ? qtdVeiculos : 1

  // Botão "Converter em operação": valida e abre SEMPRE a janela de confirmação.
  function abrirConfirmacaoConversao() {
    setFormError(null)
    setSuccessMsg(null)
    if (!exigirTipoCarga()) return
    if (!exigirOrigemManual()) return
    const erro = erroParaConverter()
    if (erro) {
      setFormError(erro)
      return
    }
    setConfirmarConv(true)
  }

  // Vindo do "Fechada" do Quadro: espera a cotação carregar inteira e abre a confirmação (ou mostra o que falta preencher).
  useEffect(() => {
    if (!ganharDaUrl || abriuGanharDaUrl.current || !editingId || editingId !== cotacaoDaUrl || carregandoItens || carregandoDestinos) return
    abriuGanharDaUrl.current = true
    if (editingStatus !== 'rascunho' && editingStatus !== 'enviada') return
    const falta = erroParaConverter()
    if (falta) mostrarToast('Antes de marcar como ganha, complete a cotação.', 'erro')
    abrirConfirmacaoConversao()
  }, [ganharDaUrl, cotacaoDaUrl, editingId, editingStatus, carregandoItens, carregandoDestinos]) // eslint-disable-line react-hooks/exhaustive-deps

  function resumoConversao(): ResumoConversao {
    const cliente = clienteNomePorId.get(form?.cliente_id ?? '') || 'Cliente a confirmar'
    const origem = `${form?.cidade_origem || '?'}/${form?.uf_origem || '?'}`
    if (destinos.length > 0) {
      const calc = destinos.map((d) => calcularCustoDestino(d, aliquotaDestinos, finDestino(d), repassarGiro))
      const valor = calc.reduce((a, r) => a + (r.valorFinal ?? 0), 0)
      const lucro = calc.reduce((a, r) => a + (r.lucro ?? 0), 0)
      const eixos = Array.from(new Set(destinos.map((d) => d.eixos).filter(Boolean)))
      return {
        cliente,
        rota: `${origem} → ${destinos.length} destino${destinos.length > 1 ? 's' : ''}`,
        veiculo: eixos.length ? `${eixos.join(' / ')} eixos` : 'A definir',
        preco: round2(valor),
        margem: valor > 0 ? formatPct(lucro / valor, 1) : '—',
      }
    }
    return {
      cliente,
      rota: `${origem} → ${form?.cidade_destino || '?'}/${form?.uf_destino || '?'}`,
      veiculo: [form?.tipo_carga, form?.eixos ? `${form.eixos} eixos` : ''].filter(Boolean).join(' · ') || 'A definir',
      preco: composicao?.valorFinal ?? null,
      margem: composicao?.margem != null ? formatPct(composicao.margem, 1) : '—',
    }
  }

  // Alimenta o histórico de pedágio (fonte 'cotacao') quando a cotação é convertida.
  async function registrarPedagioHistorico(cotacaoId: string) {
    if (!form) return
    const linhas: Database['public']['Tables']['pedagio_historico']['Insert'][] = []
    const base = { fonte: 'cotacao', cotacao_id: cotacaoId, cidade_origem: form.cidade_origem.trim(), uf_origem: form.uf_origem.trim().toUpperCase() }
    if (destinos.length === 0) {
      const v = numOrNull(form.pedagio) ?? 0
      const eixos = numOrNull(form.eixos)
      if (v > 0 && eixos && base.cidade_origem && base.uf_origem && form.cidade_destino.trim() && form.uf_destino.trim()) {
        linhas.push({ ...base, cidade_destino: form.cidade_destino.trim(), uf_destino: form.uf_destino.trim().toUpperCase(), eixos, valor: v })
      }
    } else {
      for (const d of destinos) {
        const v = numOrNull(d.pedagio) ?? 0
        const eixos = numOrNull(d.eixos)
        if (v > 0 && eixos && base.cidade_origem && base.uf_origem && d.cidade?.trim() && d.uf?.trim()) {
          linhas.push({ ...base, cidade_destino: d.cidade.trim(), uf_destino: d.uf.trim().toUpperCase(), eixos, valor: v })
        }
      }
    }
    if (linhas.length === 0) return
    // Insere o novo ANTES de apagar o antigo: se a gravação falhar, o histórico anterior continua inteiro.
    const { data: antigas, error: ea } = await supabase.from('pedagio_historico').select('id').eq('cotacao_id', cotacaoId).eq('fonte', 'cotacao')
    if (ea) throw ea
    const { error: ei } = await supabase.from('pedagio_historico').insert(linhas)
    if (ei) throw ei
    const ids = (antigas ?? []).map((a) => a.id)
    if (ids.length) {
      const { error: ed } = await supabase.from('pedagio_historico').delete().in('id', ids)
      if (ed) throw ed
    }
  }

  const recarregarConversao = useCallback(async (cotacaoId: string) => {
    const [o, sd] = await Promise.all([
      supabase.from('operacoes').select('id, status, grupo_saida_id').eq('cotacao_id', cotacaoId).order('created_at', { ascending: true }),
      supabase.from('v_cotacao_saldo').select('cargas_total, cargas_abertas').eq('cotacao_id', cotacaoId).maybeSingle(),
    ])
    if (o.error) return null
    const r = {
      ops: (o.data ?? []) as { id: string; status: string; grupo_saida_id: string | null }[],
      saldo: (sd.data as { cargas_total: number; cargas_abertas: number } | null) ?? null,
    }
    setInfoConv(r)
    return r
  }, [])

  useEffect(() => {
    if (editingId && editingStatus === 'convertida') void recarregarConversao(editingId)
    else setInfoConv(null)
  }, [editingId, editingStatus, recarregarConversao])

  // Executa a conversão (chamado pela janela de confirmação). Erros sobem para o ✗ da janela.
  async function converter() {
    if (!form || !editingId) return
    const erro = erroParaConverter()
    if (erro) throw new Error(erro)
    setSaving(true)
    try {
      const final = await gravarTudo({ status: 'convertida' })
      sincronizarComBanco(final)
      setEditingStatus('convertida')
      try {
        await registrarPedagioHistorico(final.id)
      } catch (e) {
        // histórico de pedágio é auxiliar: não derruba a conversão, mas avisa
        mostrarToast(`Cotação fechada, mas o histórico de pedágio não foi atualizado: ${mensagemClara(e)}`, 'erro')
      }
      const r = await recarregarConversao(final.id)
      const ativas = (r?.ops ?? []).filter((o) => o.status !== 'cancelada')
      setConfirmarConv(false)
      if (tipoEfetivo === 'varias_entregas') {
        setBannerConv({ texto: 'Cotação fechada. Programe quantas operações abrir.', opId: null })
        setProgramarAberto(true)
      } else if (ativas.length === 1) {
        setBannerConv({ texto: 'Enviada para a Operação. Está em "Chegou do Comercial", esperando alguém assumir.', opId: ativas[0].id })
      } else if (ativas.length > 1) {
        setBannerConv({ texto: `${ativas.length} operações enviadas para a Operação (saída conjunta), esperando alguém assumir.`, opId: ativas[0].id })
      } else {
        setBannerConv({ texto: 'Cotação fechada', opId: null })
      }
      await load()
    } finally {
      setSaving(false)
    }
  }

  async function reabrirConvertida() {
    if (!editingId) return
    await rodarAcao('Cotação reaberta; voltou para enviada', async () => {
      const { error } = await supabase.rpc('reabrir_cotacao', { p_cotacao: editingId })
      if (error) throw error
      setEditingStatus('enviada')
      setBannerConv(null)
      await load()
    })
  }

  async function marcarPerdida() {
    if (!editingId) return
    setFormError(null)
    setSuccessMsg(null)
    if (!motivoPerda) {
      setFormError('Escolha o motivo da perda.')
      return
    }
    setSaving(true)
    const { error } = await supabase
      .from('cotacoes')
      .update({ status: 'perdida', motivo_perda: motivoPerda, motivo_perda_detalhe: detalhePerda.trim() || null })
      .eq('id', editingId)
    setSaving(false)
    if (error) {
      setFormError(error.message)
      return
    }
    setEditingStatus('perdida')
    setShowPerda(false)
    setSuccessMsg('Cotação marcada como perdida.')
    await load()
  }

  async function reabrir() {
    if (!editingId) return
    setFormError(null)
    setSuccessMsg(null)
    setSaving(true)
    const { error } = await supabase.from('cotacoes').update({ status: 'rascunho' }).eq('id', editingId)
    setSaving(false)
    if (error) {
      setFormError(error.message)
      return
    }
    setEditingStatus('rascunho')
    setMotivoPerda('')
    setDetalhePerda('')
    setSuccessMsg('Cotação reaberta. Ao salvar com preço, ela volta para Enviada.')
    await load()
  }

  // Apaga a cotação de vez (não é "marcar como perdida" — some da lista). Só permitido pra
  // quem nunca virou operação (rascunho/enviada/perdida) — se já foi convertida, o próprio banco
  // recusa (FK sem cascade em operacoes/faturas/lancamentos_financeiros), então o erro vem de lá
  // como cinto de segurança extra. Destinos e custos adicionais somem sozinhos (cascade).
  async function apagarCotacao() {
    if (!editingId) return
    setModalCancel('apagar')
  }

  // Executado pela janela: apagar de vez (sem operação) ou cancelar mantendo o histórico (motivo obrigatório).
  async function confirmarCancelamento(motivo: string) {
    if (!editingId) return
    if (modalCancel === 'apagar') {
      const { error } = await supabase.from('cotacoes').delete().eq('id', editingId)
      if (error) {
        throw new Error(
          error.code === '23503'
            ? 'Essa cotação já tem operação, fatura ou lançamento financeiro vinculado — não dá pra apagar; cancele mantendo o histórico.'
            : error.message,
        )
      }
      setModalCancel(null)
      fecharForm()
      await load()
      return
    }
    if (!motivo) throw new Error('Informe o motivo do cancelamento.')
    if (editingStatus === 'convertida') {
      const { error: errR } = await supabase.rpc('reabrir_cotacao', { p_cotacao: editingId })
      if (errR) throw errR
    }
    const { error } = await supabase
      .from('cotacoes')
      .update({ status: 'perdida', motivo_perda: 'outro', motivo_perda_detalhe: motivo, cancelada_em: new Date().toISOString(), cancelada_motivo: motivo })
      .eq('id', editingId)
    if (error) throw error
    setEditingStatus('perdida')
    setModalCancel(null)
    await load()
  }

  // Descrição legível do prazo combinado com o cliente, pro PDF (mesma lógica de leitura
  // usada na tela: regra cadastrada ou prazo personalizado desta negociação).
  function textoPrazoPagamento(): string {
    if (!form) return '-'
    let regra: RegraPrazo | null = null
    if (form.prazo_modo === 'personalizado') {
      regra = form.prazo_personalizado
    } else {
      const c = condicoesPrazo.find((x) => x.id === form.condicao_prazo_id)
      regra = c ? regraDeCondicao(c) : null
    }
    return descreverRegra(regra)
  }

  // Gera o PDF da cotação (dados_empresa + composição já calculada em tela) e dispara o
  // download — é o "emitir cotação" que substitui o papel timbrado manual em Word.
  // modo 'whatsapp': em vez de só baixar, tenta compartilhar o PDF já anexado (celular/Windows
  // com Web Share API pra arquivo); sem suporte, abre a conversa no WhatsApp Web e baixa o PDF
  // pra anexar na hora — mesmo padrão já usado no envio de fatura.
  const avisoPisoVisto = useRef<string | null>(null)
  async function emitirPdf(modo: 'baixar' | 'whatsapp' | 'email' = 'baixar') {
    if (!form || !editingId) return
    setFormError(null)
    if (!form.cliente_id) {
      setFormError('Selecione um cliente antes de emitir a cotação.')
      return
    }
    const multiDestino = destinos.length > 0
    if (!multiDestino) {
      if (!composicao || composicao.valorFinal == null) {
        setFormError('Preencha o frete do motorista (e o restante da composição do preço) antes de emitir a cotação.')
        return
      }
      if (composicao.erro) {
        setFormError(composicao.erro)
        return
      }
      // Antes de mandar ao cliente (WhatsApp ou e-mail): origem, destino e frete não podem estar vazios nem abaixo do piso.
      if (modo !== 'baixar') {
        if (!form.cidade_origem.trim() || !form.uf_origem.trim() || !form.cidade_destino.trim() || !form.uf_destino.trim()) {
          setFormError('Preencha cidade e UF de origem e de destino antes de enviar a proposta ao cliente.')
          return
        }
        // Abaixo do piso: aviso forte; só segue no segundo clique (o CIOT será rejeitado se o frete não subir antes de fechar).
        if (freteAbaixoDoPiso && avisoPisoVisto.current !== editingId) {
          avisoPisoVisto.current = editingId
          setFormError(`Atenção: o frete do motorista (${formatMoney(composicao.frete)}) está abaixo do piso mínimo ANTT (${formatMoney(pisoReferencia)}). Para enviar assim mesmo, clique em enviar de novo. A operação só poderá ser criada depois de ajustar o frete.`)
          return
        }
      }
    } else {
      const erroDestinos = validarDestinos()
      if (erroDestinos) {
        setFormError(erroDestinos)
        return
      }
    }
    setEmitindoPdf(true)
    try {
      const cliente = clientes.find((c) => c.id === form.cliente_id)
      const valorNf = numOrNull(form.valor_nf) ?? 0
      // Cotação com múltiplos destinos: uma linha por destino (cidade/UF + valor final daquele
      // trecho), sem detalhar a composição de custo — igual ao modelo antigo (Fretes Cotados).
      // Cotação de rota única: detalha frete/pedágio/seguro/custos como sempre.
      const itensPreco: ItemPrecoCotacao[] = multiDestino
        ? destinos.map((d) => ({
            descricao: d.endereco.trim() || [d.cidade, d.uf].filter(Boolean).join('/'),
            valor: calcularCustoDestino(d, aliquotaDestinos, finDestino(d), repassarGiro).valorFinal ?? 0,
          }))
        : []
      if (!multiDestino && composicao) {
        if (composicao.frete != null) itensPreco.push({ descricao: 'Frete rodoviário', valor: composicao.frete })
        if (composicao.pedagio > 0) {
          const detalhe =
            pracasPedagio.length > 0
              ? pracasPedagio.map((p) => `${p.nome} (${p.rodovia}${p.km != null ? ` km ${p.km}` : ''})`).join(' · ')
              : undefined
          itensPreco.push({ descricao: 'Pedágio', valor: composicao.pedagio, detalhe })
        }
        if (composicao.seguroTag > 0) itensPreco.push({ descricao: 'Seguro (TAG)', valor: composicao.seguroTag })
        for (const i of itens) {
          const valor = valorItem(i, valorNf)
          if (valor !== 0) itensPreco.push({ descricao: i.descricao.trim() || tipoPorId.get(i.tipo_id)?.nome || 'Custo adicional', valor })
        }
      }
      const valorTotalPdf = multiDestino ? (somaDestinos ?? 0) : (composicao?.valorFinal ?? 0)
      const dados: CotacaoPdfDados = {
        numero: (() => { const n = cotacoes?.find((k) => k.id === editingId)?.numero_servico; return n ? numeroServico(n) : editingId.slice(0, 8).toUpperCase() })(),
        dataEmissao: new Date().toISOString(),
        clienteNome: cliente?.nome_fantasia || cliente?.razao_social || '-',
        clienteDocumento: cliente?.cnpj ? `CNPJ ${cliente.cnpj}` : cliente?.cpf ? `CPF ${cliente.cpf}` : null,
        clienteContato: cliente?.nome_contato_comercial || null,
        cidadeOrigem: form.cidade_origem || null,
        ufOrigem: form.uf_origem || null,
        cidadeDestino: multiDestino ? null : form.cidade_destino || null,
        ufDestino: multiDestino ? null : form.uf_destino || null,
        enderecoDestino: multiDestino ? null : form.endereco_destino.trim() || null,
        pontosColetaAdicionais: form.pontos_coleta_adicionais.trim() || null,
        distanciaKm: multiDestino ? null : numOrNull(form.distancia_km),
        tipoCarga: form.tipo_carga || null,
        pesoBrutoKg: numOrNull(form.peso_bruto_kg),
        valorNf: numOrNull(form.valor_nf),
        itensPreco,
        valorTotal: valorTotalPdf,
        prazoPagamento: PRAZO_RECEBIMENTO_OPCOES.find((o) => o.value === form.prazo_recebimento)?.label ?? textoPrazoPagamento(),
        formaPagamento: FORMA_PAGTO_LABEL[form.forma_recebimento] ?? form.forma_recebimento,
        validadeDias: numOrNull(form.validade_dias) ?? 5,
        prazoEntrega: form.prazo_entrega.trim() || null,
        observacoes: form.observacoes.trim() || null,
      }
      const [{ gerarCotacaoPdf }, empresa] = await Promise.all([import('../lib/cotacaoPdf'), lerParametro<EmpresaCotacao>('dados_empresa')])
      const blob = gerarCotacaoPdf(dados, empresa ?? {})
      const nomeArquivo = `cotacao-${dados.numero}-${(dados.clienteNome ?? '').replace(/[^\w]+/g, '-').slice(0, 30)}.pdf`

      if (modo === 'email') {
        // grava antes: o cliente recebe exatamente o que está salvo
        const final = await gravarTudo()
        rascunho.limpar()
        sincronizarComBanco(final)
        const [envio, perfil] = await Promise.all([lerEnvio(), lerPerfil().catch(() => null)])
        if (!perfil) throw new Error('O e-mail pelo sistema ainda não está ligado para você. Use o WhatsApp ou baixe o PDF.')
        const pdf = await subirAnexo(perfil.pessoa_id, new File([blob], nomeArquivo, { type: 'application/pdf' }))
        const nome = (cliente?.nome_contato_comercial ?? '').split(' ')[0]
        const rota = multiDestino ? 'vários destinos' : `${dados.cidadeOrigem ?? '?'} para ${dados.cidadeDestino ?? '?'}`
        setProposta({ para: cliente?.email ?? '', assunto: `Cotação ${dados.numero}: ${rota}`, pdf, envio,
          corpo: `Olá${nome ? `, ${nome}` : ''}! Tudo bem?\n\nSegue a cotação ${dados.numero}, de ${rota}, no valor de ${formatMoney(dados.valorTotal)}. A proposta vale por ${dados.validadeDias} dias e o detalhe está no PDF anexado.\n\nSe estiver tudo certo, é só responder este e-mail que eu já reservo o caminhão.` })
        return
      }
      if (modo === 'whatsapp') {
        if (!cliente?.celular_whatsapp) {
          setFormError('Esse cliente não tem WhatsApp cadastrado — adicione o número em Cadastros antes de enviar.')
          return
        }
        const primeiroNome = (cliente.nome_contato_comercial || dados.clienteNome || '').split(' ')[0]
        const trecho = dados.cidadeDestino ? `${dados.cidadeOrigem ?? '?'}/${dados.ufOrigem ?? '?'} → ${dados.cidadeDestino}/${dados.ufDestino ?? '?'}` : 'vários destinos'
        const texto = `Olá${primeiroNome ? `, ${primeiroNome}` : ''}! Aqui é da RBR Cargo. Segue a cotação nº ${dados.numero} (${trecho}), valor ${formatMoney(dados.valorTotal)}. Já anexo o PDF aqui.`
        const arquivo = new File([blob], nomeArquivo, { type: 'application/pdf' })
        const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean; share?: (d: ShareData) => Promise<void> }
        if (nav.share && nav.canShare?.({ files: [arquivo] })) {
          try {
            await nav.share({ files: [arquivo], text: texto, title: `Cotação ${dados.numero}` })
          } catch (e) {
            if ((e as Error)?.name !== 'AbortError') setFormError(e instanceof Error ? e.message : 'Não consegui compartilhar o PDF.')
          }
          return
        }
        // Sem compartilhamento nativo de arquivo (a maioria dos navegadores em computador):
        // abre a conversa do cliente já logada no WhatsApp Web e baixa o PDF pra anexar na hora.
        window.open(whatsappLink(cliente.celular_whatsapp, texto), '_blank', 'noopener')
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = nomeArquivo
        a.click()
        setTimeout(() => URL.revokeObjectURL(url), 5000)
        setSuccessMsg('PDF baixado — é só anexar na conversa do WhatsApp que abriu.')
        return
      }

      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = nomeArquivo
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 5000)
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Erro ao gerar o PDF da cotação.')
    } finally {
      setEmitindoPdf(false)
    }
  }

  function adicionarItem(tipoId: string) {
    const t = tipoPorId.get(tipoId)
    if (!t) return
    setItens((lista) => [...lista, itemDeTipo(t)])
    setTipoParaAdicionar('')
  }

  function editarItem(key: string, campo: keyof ItemCusto, valor: string) {
    setItens((lista) => lista.map((i) => (i.key === key ? { ...i, [campo]: valor } : i)))
  }

  function removerItem(key: string) {
    setItens((lista) => lista.filter((i) => i.key !== key))
  }

  function adicionarDestino() {
    setDestinos((lista) => [
      ...lista,
      {
        key: novaChave(),
        endereco: '',
        tabela: '',
        tipo_carga: '',
        eixos: '',
        distancia_km: '',
        frete_motorista: '',
        pedagio: '',
        margem_pct: '',
        cargas: '1',
      },
    ])
    // Segundo destino numa carga única: vira "Várias entregas" sozinho.
    setTipoCotacao('varias_entregas')
  }

  function editarDestino(key: string, campo: keyof DestinoLinha, valor: string) {
    setDestinos((lista) =>
      lista.map((d) => {
        if (d.key !== key) return d
        const atualizado = { ...d, [campo]: valor }
        // Trocar tabela ou tipo de carga pode invalidar o eixos escolhido — limpa se a
        // combinação nova não tiver mais essa opção (mesmo comportamento da rota única).
        if (campo === 'tabela' || campo === 'tipo_carga') {
          const opcoes = eixosOpcoesPara(atualizado.tabela, atualizado.tipo_carga)
          if (atualizado.eixos && !opcoes.includes(Number(atualizado.eixos))) atualizado.eixos = ''
        }
        return atualizado
      }),
    )
  }

  function removerDestino(key: string) {
    setDestinos((lista) => lista.filter((d) => d.key !== key))
    setErroDestino((e) => (e?.key === key ? null : e))
  }

  // Botão "Calcular Piso ANTT + Pedágio" de uma linha de destino: usa o endereço completo do
  // cliente (origem) e o endereço de entrega do destino (destino) pra traçar a rota e estimar
  // o piso ANTT — o mesmo edge function da rota única, só que com endereço em vez de cidade/UF.
  // Pedágio segue manual por enquanto: a calculadora ainda não estima praças na rota.
  async function calcularRotaDestino(key: string) {
    const d = destinos.find((x) => x.key === key)
    if (!d) return
    if (!origem.corpoRota) {
      setErroDestino({ key, msg: origem.manual ? 'Informe cidade e UF da coleta antes de calcular.' : 'Selecione um cliente com endereço cadastrado antes de calcular.' })
      return
    }
    if (!d.endereco.trim()) {
      setErroDestino({ key, msg: 'Preencha o endereço de entrega antes de calcular.' })
      return
    }
    setErroDestino(null)
    setCalculandoDestino(key)
    try {
      const { data, error } = await supabase.functions.invoke('calcular-rota-frete', {
        body: {
          ...origem.corpoRota,
          endereco_destino: d.endereco.trim(),
          tipo_carga: d.tipo_carga || undefined,
          eixos: d.eixos ? Number(d.eixos) : undefined,
          tabela: d.tabela || undefined,
        },
      })
      if (error || !data?.sucesso) {
        setErroDestino({ key, msg: data?.erro ?? error?.message ?? 'Não consegui calcular a rota agora.' })
        return
      }
      const resultado = data as RotaCalculada
      setDestinos((lista) =>
        lista.map((x) => (x.key === key ? { ...x, distancia_km: String(resultado.distancia_km) } : x)),
      )
    } catch (e) {
      setErroDestino({ key, msg: e instanceof Error ? e.message : 'Erro ao chamar o cálculo de rota.' })
    } finally {
      setCalculandoDestino(null)
    }
  }

  const clienteNomePorId = useMemo(
    () => new Map(clientes.map((c) => [c.id, c.nome_fantasia ?? c.razao_social ?? ''])),
    [clientes],
  )

  const clientePorId = useMemo(() => new Map(clientes.map((c) => [c.id, c])), [clientes])
  const nomeDoCliente = (c: CotacaoEnriquecida) => c.clienteNome || clienteNomePorId.get(c.cliente_id ?? '') || 'Cliente a confirmar'
  // Outra tela mexeu (Quadro, Conversas) ou passou um minuto: relê a lista, sem piscar e sem tocar no formulário aberto.
  useAoVivo(() => { if (!form) void load(true) })

  const lista = useMemo(() => {
    const termo = normalizar(busca.trim())
    const digitos = termo.replace(/\D/g, '')
    return (cotacoes ?? []).filter((c) => {
      if (filtro !== 'todas' && c.status !== filtro) return false
      if (c.eh_teste && !mostrarTestes) return false
      if (!termo) return true
      const campos = [
        nomeDoCliente(c),
        clientePorId.get(c.cliente_id ?? '')?.razao_social ?? '',
        c.cidade_origem ?? '',
        c.uf_origem ?? '',
        c.cidade_destino ?? '',
        c.uf_destino ?? '',
        numeroServico(c.numero_servico),
        c.nf_remetente_razao_social ?? '',
        c.nf_destinatario_razao_social ?? '',
      ]
      if (campos.some((x) => normalizar(x).includes(termo))) return true
      // Só busca por documento quando o termo é número/CNPJ puro: "S-0012" tem letra e antes casava qualquer chave de NF com "0012" (Muse, 29/12).
      if (digitos.length >= 4 && !/[a-z]/i.test(termo)) {
        const docs = [c.nf_chave_acesso, c.nf_remetente_cnpj, c.nf_destinatario_cnpj].map((x) => (x ?? '').replace(/\D/g, ''))
        if (docs.some((d) => d.includes(digitos))) return true
      }
      return false
    })
  }, [cotacoes, filtro, busca, clientePorId, mostrarTestes]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex flex-col gap-4">
      <Cabecalho titulo="Cotações">
        <input
          type="search"
          aria-label="Buscar cotação"
          placeholder="Cliente, cidade, número ou NF"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          className="border rounded-[10px] px-3 py-2 text-[13px] bg-white w-full sm:w-[270px] order-last sm:order-none"
          style={{ borderColor: 'var(--linha)' }}
        />
        <button type="button" onClick={() => (form ? pedirParaFechar() : abrirNovaCotacao())} className="rounded-[10px] px-4 py-2 text-[13px] font-semibold text-white" style={{ background: 'var(--ac)' }}>
          {form ? 'Fechar formulário' : '+ Nova cotação'}
        </button>
      </Cabecalho>

      <PainelPendencias modulo="cotacoes" />

      {listError && (
        <div className="text-xs rounded-xl px-3 py-2.5" style={{ background: '#FBE9E9', color: 'var(--rbr-danger)' }}>
          {listError}
        </div>
      )}

      {form && (
        <PainelSobreposto
          pagina
          titulo={
            <>
              {editingId ? `Editar cotação ${numeroServico(cotacoes?.find((k) => k.id === editingId)?.numero_servico)}` : 'Nova cotação'}
              {(form.cidade_origem || form.cidade_destino) && <span className="font-normal text-[color:var(--rbr-muted)]"> · {tituloRota({ ...form, tipo_cotacao: tipoCotacao })}</span>}
            </>
          }
          cabecalho={
            editingId ? (
              <span
                className="text-[12px] font-semibold px-2.5 py-0.5 rounded-full"
                style={statusSelo(editingStatus)}
              >
                {STATUS_COTACAO_LABEL[editingStatus]}
              </span>
            ) : undefined
          }
          onFechar={pedirParaFechar}
          rodape={false}
          fixo={
            editingId ? (
              <NavegacaoServico
                key={editingStatus /* fechou: relê as operações e acende o botão Operação */}
                atual="cotacao"
                cotacaoId={editingId}
                operacaoId={null}
                confirmarSaida={() => !rascunho.sujo || confirmar('Há alterações não salvas nesta cotação. Sair mesmo assim? O rascunho fica guardado neste navegador.')}
              />
            ) : undefined
          }
          cartaoProps={{ onPointerDownCapture: rascunho.marcarInteracao, onKeyDownCapture: rascunho.marcarInteracao }}
        >
          {editingTeste && (
            <FaixaTeste detalhe="RBR remetente e destinatária · NF e frete até R$ 5,00 · fora do financeiro e dos relatórios" />
          )}
          {rascunho.pendente && (
            <div className="text-xs rounded-xl px-3 py-2.5 flex items-center justify-between gap-2 flex-wrap" style={{ background: '#FFF6E0', color: 'var(--rbr-navy-dark)' }}>
              <span>
                Retomar rascunho? Há um rascunho não salvo{quandoFoiSalvo(rascunho.pendente.salvoEm) ? ` de ${quandoFoiSalvo(rascunho.pendente.salvoEm)}` : ''}.
              </span>
              <span className="flex gap-2">
                <button type="button" onClick={rascunho.retomar} className="font-bold px-3 py-1.5 rounded-lg" style={{ background: 'var(--rbr-navy)', color: '#fff' }}>
                  Retomar
                </button>
                <button type="button" onClick={rascunho.descartarPendente} className="font-bold px-3 py-1.5 rounded-lg border" style={{ borderColor: 'var(--rbr-border)' }}>
                  Descartar
                </button>
              </span>
            </div>
          )}

          {formError && (
            <div className="text-xs rounded-xl px-3 py-2.5" style={{ background: '#FBE9E9', color: 'var(--rbr-danger)' }}>
              {formError}
            </div>
          )}

          {editingId && <PassosCotacao status={editingStatus} />}

          {/* Formulário à esquerda e resumo (preço, o que falta, validade) fixo à direita. No celular o resumo vem primeiro, só com o preço. */}
          <div className={editingId ? 'grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] items-start' : 'flex flex-col gap-4'}>
            <aside className={editingId ? 'flex flex-col gap-3 min-w-0 lg:order-2 lg:sticky lg:top-0' : 'min-w-0'} aria-label="Resumo da cotação">
            {!ehGestor ? (
              <QualidadePrecoCard valor={composicao?.valorFinal ?? null} margem={composicao?.margem ?? null} />
            ) : (
            <PrecoCard
              emLinha={!editingId}
              linhas={[
                { rotulo: 'Frete do motorista', valor: composicao?.frete ?? null },
                { rotulo: 'Pedágio', dica: 'histórico da rota', valor: composicao?.pedagio ?? null },
                // As linhas abaixo só aparecem quando têm valor, para a soma do cartão fechar com o preço.
                ...((composicao?.seguroTag ?? 0) > 0 ? [{ rotulo: 'Seguro (TAG)', valor: composicao?.seguroTag ?? null }] : []),
                ...((composicao?.adicionais ?? 0) !== 0 ? [{ rotulo: 'Custos adicionais', valor: composicao?.adicionais ?? null }] : []),
                ...((composicao?.custoFinanceiro ?? 0) > 0 ? [{ rotulo: 'Custo financeiro do giro', valor: composicao?.custoFinanceiro ?? null }] : []),
                { rotulo: `Imposto (${((composicao?.aliquota ?? 0) * 100).toFixed(0)}% sobre o valor final)`, valor: composicao?.imposto ?? null },
                { rotulo: 'Lucro da RBR', valor: composicao?.lucro ?? null, verde: true },
              ]}
              valorCliente={composicao?.valorFinal ?? null}
              margem={composicao?.margem ?? null}
              piso={margemMin}
            />
            )}
            {editingId && (
              <EnviarCliente cotacaoId={editingId} rascunho={editingStatus === 'rascunho'} aberta={editingStatus === 'rascunho' || editingStatus === 'enviada'} email={clientePorId.get(form.cliente_id)?.email ?? null}
                temZap={Boolean(clientePorId.get(form.cliente_id)?.celular_whatsapp)} ocupado={saving || emitindoPdf} onEmail={() => void emitirPdf('email')} onZap={() => void emitirPdf('whatsapp')} onPdf={() => void emitirPdf('baixar')} onMarcar={() => void enviar()} />
            )}
            {editingId && (() => {
              const c = (cotacoes ?? []).find((x) => x.id === editingId)
              if (!c) return null
              const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
              const eventos: EventoLinha[] = [{ titulo: 'Cotação criada', detalhe: quando(c.created_at), tom: 'verde' }]
              if (c.updated_at && c.updated_at !== c.created_at) eventos.push({ titulo: 'Última alteração', detalhe: quando(c.updated_at), tom: 'amarelo' })
              if (c.status === 'enviada') eventos.push({ titulo: 'Enviada ao cliente', detalhe: 'aguardando resposta', tom: 'azul' })
              if (c.status === 'convertida') eventos.push({ titulo: 'Aprovada', detalhe: 'virou operação', tom: 'verde' })
              if (c.status === 'perdida') eventos.push({ titulo: 'Perdida', detalhe: c.motivo_perda ? String(c.motivo_perda) : 'sem motivo registrado', tom: 'amarelo' })
              return (
                <div className="hidden lg:flex flex-col gap-3">
                  <ProntoParaEnviarCard
                    itens={[
                      { titulo: 'Cliente e carga', detalhe: c.cliente_id ? (c.nf_chave_acesso ? 'Lido do XML' : 'Cliente escolhido') : 'Falta escolher o cliente', ok: !!c.cliente_id },
                      { titulo: 'Preço dentro da faixa', detalhe: composicao?.margem != null ? (ehGestor ? `Lucro líquido ${(composicao.margem * 100).toFixed(1).replace('.', ',')}%` : `Qualidade do preço: ${qualidadeBadge(composicao.margem).label}`) : 'Sem preço calculado', ok: composicao?.margem != null && composicao.margem >= margemMin },
                      { titulo: 'Dados de quem recebe', detalhe: c.nf_destinatario_cnpj ? 'Vieram do XML da NF-e' : 'Entram com o XML da NF-e', ok: !!(c.nf_destinatario_cnpj && c.nf_destinatario_ie && c.nf_destinatario_endereco) },
                    ]}
                  />
                  <PrecoNoVermelho margem={ehGestor ? (composicao?.margem ?? null) : null} />
                  {(c.status === 'rascunho' || c.status === 'enviada') && <ValidadeCard criadaEm={c.created_at} validadeDias={c.validade_dias ?? 5} />}
                  <HistoricoCard eventos={eventos} />
                </div>
              )
            })()}
            </aside>
            <div className="flex flex-col gap-4 min-w-0">
          {successMsg && (
            <div
              className="text-xs rounded-xl px-3 py-2.5 flex items-center gap-2"
              style={{ background: '#E7F5EC', color: 'var(--rbr-positive)' }}
            >
              <IconCheck width={14} height={14} />
              {successMsg}
            </div>
          )}

          {editingStatus === 'perdida' && (
            <div className="rounded-xl px-3.5 py-3 flex flex-col gap-1" style={{ background: '#FBE9E9' }}>
              <div className="text-xs font-bold" style={{ color: 'var(--rbr-danger)' }}>
                Cotação perdida
              </div>
              <div className="text-xs text-[color:var(--rbr-navy-dark)]">
                Motivo: {MOTIVO_PERDA_LABEL[cotacoes?.find((c) => c.id === editingId)?.motivo_perda ?? ''] ?? '—'}
                {cotacoes?.find((c) => c.id === editingId)?.motivo_perda_detalhe
                  ? ` — ${cotacoes?.find((c) => c.id === editingId)?.motivo_perda_detalhe}`
                  : ''}
                . Use “Reabrir” pra voltar a trabalhar nela.
              </div>
            </div>
          )}

          {confirmacao}

          {editingStatus === 'convertida' && (
            <div className="rounded-xl px-3.5 py-3 flex flex-col gap-2" style={{ background: 'var(--rbr-warning-bg)' }}>
              {bannerConv && (
                <Aviso tipo="ok">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span>✓ {bannerConv.texto}</span>
                    {bannerConv.opId && (
                      <Botao variante="primario" onClick={() => navigate(`/operacoes?op=${bannerConv.opId}`)}>
                        Abrir operação
                      </Botao>
                    )}
                  </div>
                </Aviso>
              )}
              <div className="flex items-center gap-2 flex-wrap">
                <div className="text-xs font-bold text-[color:var(--rbr-navy-dark)]">Cotação fechada · {TIPO_LABEL[tipoEfetivo]}</div>
                {infoConv?.saldo && infoConv.saldo.cargas_total > 1 && (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white" style={{ color: 'var(--rbr-navy)' }}>
                    {infoConv.saldo.cargas_abertas} de {infoConv.saldo.cargas_total} abertas
                  </span>
                )}
              </div>
              {(() => {
                const ativas = (infoConv?.ops ?? []).filter((o) => o.status !== 'cancelada')
                const saldoRest = infoConv?.saldo ? infoConv.saldo.cargas_total - infoConv.saldo.cargas_abertas : 0
                return (
                  <div className="flex items-center gap-2 flex-wrap">
                    {ativas.length > 0 && !bannerConv?.opId && (
                      <Botao variante="primario" onClick={() => navigate(`/operacoes?op=${ativas[0].id}`)}>
                        {ativas.length > 1 ? `Abrir operações (${ativas.length})` : 'Abrir operação'}
                      </Botao>
                    )}
                    {tipoEfetivo === 'varias_entregas' && saldoRest > 0 && (
                      <Botao variante="ouro" onClick={() => setProgramarAberto(true)}>
                        Abrir próximas cargas
                      </Botao>
                    )}
                    {infoConv && ativas.length === 0 && (
                      <>
                        <Botao variante="secundario" disabled={ocupadoAcao} onClick={reabrirConvertida}>
                          {ocupadoAcao ? 'Enviando…' : 'Reabrir cotação'}
                        </Botao>
                        {infoConv.ops.length === 0 ? (
                          <Botao variante="perigo" onClick={() => setModalCancel('apagar')}>
                            Apagar cotação
                          </Botao>
                        ) : (
                          <Botao variante="perigo" onClick={() => setModalCancel('cancelar')}>
                            Cancelar cotação
                          </Botao>
                        )}
                      </>
                    )}
                  </div>
                )
              })()}
              {infoConv && infoConv.ops.some((o) => o.status !== 'cancelada') && (
                <div className="text-[11px] text-[color:var(--rbr-muted)]">Para reabrir ou cancelar a cotação, cancele antes as operações em Operações.</div>
              )}
            </div>
          )}

          <TipoCotacao
            tipo={tipoEfetivo}
            onTipo={(t) => {
              if (t !== 'varias_entregas' && destinos.length > 0) {
                setFormError('Remova os destinos extras (aba avançada) antes de voltar para este tipo.')
                return
              }
              setTipoCotacao(t)
            }}
            qtdVeiculos={qtdVeiculos}
            onQtd={setQtdVeiculos}
            destinos={destinos.map((d, i) => ({ key: d.key, nome: d.endereco || `Destino ${i + 1}`, cargas: d.cargas ?? '1' }))}
            onCargas={(key, v) => setDestinos((l) => l.map((d) => (d.key === key ? { ...d, cargas: v } : d)))}
            onAdicionarDestinos={() => {
              setAbaCotacao('avancada')
              adicionarDestino()
            }}
            travado={editingStatus !== 'rascunho' && editingStatus !== 'enviada'}
          />

          {/* Tarefa 6: documento ao cliente detectado pela origem e destino (IBGE). */}
          <AvisoDocumentoCliente
            origem={{ cidade: form.cidade_origem, uf: form.uf_origem }}
            destinos={destinos.length > 0 ? destinos.map((d) => ({ cidade: d.cidade, uf: d.uf })) : [{ cidade: form.cidade_destino, uf: form.uf_destino }]}
          />

          {/* Cliente e documento fiscal — card com fundo levemente colorido e borda à
              esquerda, pra separar visualmente das outras seções (igual ao preview aprovado). */}
          <div
            className="rounded-2xl border p-4 flex flex-col gap-3"
            style={{ borderColor: 'var(--rbr-border)', background: '#fff' }}
          >
          <div className="text-[11px] font-extrabold tracking-[0.08em] text-[color:var(--rbr-muted)]">CLIENTE E CARGA</div>
          <div className="flex flex-col gap-2">
            <label className={labelClass}>Cliente *</label>
            <div className="flex gap-2 flex-wrap items-start">
              <input
                placeholder="Buscar por razão social, fantasia ou CNPJ…"
                value={clienteFiltro}
                onChange={(e) => setClienteFiltro(e.target.value)}
                className={inputClass}
                style={{ ...inputStyle, maxWidth: 280 }}
              />
              <select
                value={form.cliente_id}
                onChange={(e) => {
                  const id = e.target.value
                  const cli = clientes.find((c) => c.id === id)
                  setForm((f) =>
                    f
                      ? {
                          ...f,
                          cliente_id: id,
                          // Origem segue o cadastro do cliente, a não ser que o gestor tenha informado
                          // "Coleta em outro local" (aí trocar o cliente não apaga a origem manual).
                          ...origemAoTrocarCliente(f, cli ?? null),
                        }
                      : f,
                  )
                  if (id && !editingId) sugerirPrazoDoCliente(id)
                }}
                className={inputClass}
                style={{ ...inputStyle, maxWidth: 320 }}
              >
                <option value="">Selecione um cliente…</option>
                {clientesFiltrados.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome_fantasia ?? c.razao_social ?? c.id} {c.cnpj ? `· ${c.cnpj}` : ''}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setShowNovoCliente((v) => !v)}
                className="text-xs font-bold px-3 py-2 rounded-lg border"
                style={{ borderColor: 'var(--rbr-navy)', color: 'var(--rbr-navy)' }}
              >
                {showNovoCliente ? 'Cancelar' : '+ Novo cliente'}
              </button>
            </div>
            {showNovoCliente && (
              <div className="rounded-lg p-3 flex flex-col gap-2" style={{ background: 'var(--rbr-muted-bg)' }}>
                {erroNovoCliente && (
                  <div className="text-xs rounded-lg px-3 py-2" style={{ background: '#FBE9E9', color: 'var(--rbr-danger)' }}>
                    {erroNovoCliente}
                  </div>
                )}
                <div className="flex gap-2">
                  {(['PJ', 'PF'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setNovoClienteTipo(t)}
                      className="text-xs font-bold px-3 py-1.5 rounded-lg border"
                      style={
                        novoClienteTipo === t
                          ? { background: 'var(--ac-suave)', color: 'var(--ac-texto)', borderColor: 'var(--ac)' }
                          : { background: '#fff', color: 'var(--rbr-navy)', borderColor: 'var(--rbr-border)' }
                      }
                    >
                      {t === 'PJ' ? 'Pessoa jurídica' : 'Pessoa física'}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  <input
                    placeholder={novoClienteTipo === 'PF' ? 'Nome completo *' : 'Razão social *'}
                    value={novoClienteRazao}
                    onChange={(e) => setNovoClienteRazao(e.target.value)}
                    className={inputClass}
                    style={{ ...inputStyle, background: '#fff' }}
                  />
                  <input
                    placeholder={novoClienteTipo === 'PF' ? 'CPF *' : 'CNPJ *'}
                    value={novoClienteCnpj}
                    onChange={(e) => setNovoClienteCnpj(e.target.value)}
                    onBlur={() => { if (novoClienteTipo === 'PJ') void puxarReceita(novoClienteCnpj) }}
                    className={inputClass}
                    style={{ ...inputStyle, background: '#fff' }}
                  />
                  {([['nome', 'Nome do contato', 'text'], ['whatsapp', 'WhatsApp', 'tel'], ['email', 'E-mail para a proposta', 'email']] as const).map(([k, dica, tipo]) => (
                    <input key={k} type={tipo} placeholder={dica} aria-label={dica} value={novoClienteContato[k]} onChange={(e) => setNovoClienteContato((c) => ({ ...c, [k]: e.target.value }))} className={inputClass} style={{ ...inputStyle, background: '#fff' }} />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={criarClienteInline}
                  disabled={criandoCliente}
                  className="self-start text-xs font-bold px-3.5 py-2 rounded-lg disabled:opacity-60"
                  style={{ background: 'var(--rbr-navy)', color: '#fff' }}
                >
                  {criandoCliente ? 'Criando…' : 'Criar cliente'}
                </button>
                <div className="text-[11px] text-[color:var(--rbr-muted)]">
                  {novoClienteDados ? `Receita: ${[novoClienteDados.logradouro, novoClienteDados.cidade && `${novoClienteDados.cidade}/${novoClienteDados.uf ?? ''}`, novoClienteDados.inscricao_estadual && `IE ${novoClienteDados.inscricao_estadual}`].filter(Boolean).join(' · ')}. Confira o contato e crie.` : 'Com o CNPJ, razão social, inscrição estadual e endereço vêm da Receita. Você só confere o contato.'}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
            <div>
              <label className={labelClass}>Origem<Obrig entidade="cotacoes" campo="cidade_origem" /></label>
              {form.origem_manual ? (
                <div className="rounded-lg border px-3 py-2.5 flex flex-col gap-2" style={{ borderColor: 'var(--rbr-border)' }}>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-[color:var(--rbr-navy-dark)]">Coleta em outro local</span>
                    <button
                      type="button"
                      className="text-[11px] font-semibold underline"
                      style={{ color: 'var(--rbr-navy)' }}
                      onClick={() =>
                        setForm((f) =>
                          f
                            ? {
                                ...f,
                                origem_manual: false,
                                origem_cep: '',
                                origem_endereco: '',
                                cidade_origem: clienteSelecionado?.cidade ?? '',
                                uf_origem: clienteSelecionado?.uf ?? '',
                              }
                            : f,
                        )
                      }
                    >
                      Voltar ao endereço do cliente
                    </button>
                  </div>
                  <input
                    aria-label="Endereço da coleta (rua, número, bairro)"
                    placeholder="Endereço (rua, número, bairro)"
                    value={form.origem_endereco}
                    onChange={(e) => setForm((f) => (f ? { ...f, origem_endereco: e.target.value } : f))}
                    className={inputClass}
                    style={inputStyle}
                  />
                  <div className="grid grid-cols-[110px_1fr_64px] gap-2">
                    <input
                      ref={cepColetaRef}
                      aria-label="CEP da coleta (obrigatório)"
                      placeholder="CEP *"
                      inputMode="numeric"
                      value={form.origem_cep}
                      onChange={(e) => setForm((f) => (f ? { ...f, origem_cep: e.target.value } : f))}
                      className={inputClass}
                      style={inputStyle}
                    />
                    <input
                      aria-label="Cidade da coleta"
                      placeholder="Cidade *"
                      value={form.cidade_origem}
                      onChange={(e) => setForm((f) => (f ? { ...f, cidade_origem: e.target.value } : f))}
                      className={inputClass}
                      style={inputStyle}
                    />
                    <input
                      aria-label="UF da coleta"
                      placeholder="UF *"
                      maxLength={2}
                      value={form.uf_origem}
                      onChange={(e) => setForm((f) => (f ? { ...f, uf_origem: e.target.value.toUpperCase() } : f))}
                      className={inputClass}
                      style={inputStyle}
                    />
                  </div>
                  <div className="text-[11px] text-[color:var(--rbr-muted)]">
                    Rota, piso ANTT, pedágio, CT-e e MDF-e passam a usar este local. O CEP vai como local de carregamento do MDF-e.
                  </div>
                </div>
              ) : clienteSelecionado ? (
                <div
                  className="text-xs rounded-lg px-3 py-2.5 border"
                  style={{ borderColor: 'var(--rbr-border)', background: 'var(--rbr-muted-bg)', color: 'var(--rbr-navy-dark)' }}
                >
                  {enderecoOrigemCliente || 'Cliente selecionado não tem endereço cadastrado — complete o cadastro pra calcular a rota.'}
                </div>
              ) : (
                <div className="text-[11px] text-[color:var(--rbr-muted)]">
                  Selecione um cliente acima — a origem vem do endereço cadastrado dele.
                </div>
              )}
              {!form.origem_manual && (
                <button
                  type="button"
                  className="text-[11px] font-semibold underline mt-1.5"
                  style={{ color: 'var(--rbr-navy)' }}
                  onClick={() => {
                    setForm((f) => (f ? { ...f, origem_manual: true, origem_cep: '', origem_endereco: '', cidade_origem: '', uf_origem: '' } : f))
                    setTimeout(() => cepColetaRef.current?.focus(), 50)
                  }}
                >
                  Coleta em outro local
                </button>
              )}
              {avisoColetaRemetente && (
                <div className="text-xs rounded-lg px-3 py-2 mt-2" style={{ background: 'var(--rbr-warning-bg)', color: 'var(--rbr-navy-dark)' }}>
                  {avisoColetaRemetente}
                </div>
              )}
            </div>

            <div>
              <label className={labelClass}>Destino<Obrig entidade="cotacoes" campo="cidade_destino" /></label>
              {destinos.length > 0 ? (
                <div className="text-[11px] text-[color:var(--rbr-muted)]">
                  Cidade/UF destino ficam de fora — essa cotação tem vários destinos (aba avançada, cada um com endereço próprio).
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  <div className="grid grid-cols-[1fr_72px] gap-2">
                    <input
                      placeholder="Cidade destino *"
                      value={form.cidade_destino}
                      onChange={(e) => setForm((f) => (f ? { ...f, cidade_destino: e.target.value } : f))}
                      className={inputClass}
                      style={inputStyle}
                    />
                    <input
                      placeholder="UF *"
                      maxLength={2}
                      value={form.uf_destino}
                      onChange={(e) => setForm((f) => (f ? { ...f, uf_destino: e.target.value.toUpperCase() } : f))}
                      className={inputClass}
                      style={inputStyle}
                    />
                  </div>
                  <input
                    placeholder="Endereço completo do destino (opcional)"
                    value={form.endereco_destino}
                    onChange={(e) => setForm((f) => (f ? { ...f, endereco_destino: e.target.value } : f))}
                    className={inputClass}
                    style={inputStyle}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Pontos de coleta adicionais — carga que passa por mais de um local antes do
              destino final (ex.: carrega na Bosch, depois na Logik). Simples texto livre,
              só informativo: não mexe em rota/preço, mas aparece no PDF da cotação. */}
          <div>
            <label className={labelClass}>Pontos de coleta adicionais (opcional)</label>
            <textarea
              rows={2}
              placeholder="Ex.: carrega na Bosch, depois na Logik, e segue para o destino final"
              value={form.pontos_coleta_adicionais}
              onChange={(e) => setForm((f) => (f ? { ...f, pontos_coleta_adicionais: e.target.value } : f))}
              className={inputClass}
              style={inputStyle}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
            <div>
              <label className={labelClass}>XML / DANFE</label>
              <label
                htmlFor="xml-danfe-upload"
                onDragOver={handleXmlDragOver}
                onDragLeave={handleXmlDragLeave}
                onDrop={handleXmlDrop}
                className="flex flex-col items-center justify-center gap-1 rounded-lg text-center cursor-pointer transition-colors"
                style={{
                  border: `1.5px dashed ${xmlArrastando ? 'var(--rbr-navy)' : 'var(--rbr-border)'}`,
                  background: xmlArrastando ? 'var(--rbr-muted-bg)' : '#fff',
                  padding: '10px 12px',
                }}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--rbr-navy)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 15V3m0 0 4 4m-4-4-4 4" />
                  <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
                </svg>
                <span className="text-xs font-bold text-[color:var(--rbr-navy-dark)]">Arraste o XML ou DANFE aqui</span>
                <span className="text-[11px] text-[color:var(--rbr-muted)]">
                  preenche cliente e valor da mercadoria sozinho (opcional)
                </span>
                <input id="xml-danfe-upload" type="file" accept=".xml,text/xml" onChange={handleXmlUpload} className="hidden" />
              </label>
              {xmlError && (
                <div className="text-xs rounded-lg px-3 py-2 mt-2" style={{ background: '#FBE9E9', color: 'var(--rbr-danger)' }}>
                  {xmlError}
                </div>
              )}
            </div>

            <div>
              <label className={labelClass}>Valor da mercadoria (R$)<Obrig entidade="cotacoes" campo="valor_nf" /></label>
              <CampoMoeda
                value={form.valor_nf}
                onChange={(e) => setForm((f) => (f ? { ...f, valor_nf: e.target.value } : f))}
                placeholder="sem XML — digite"
                className={inputClass}
                style={inputStyle}
              />
              {!numOrNull(form.valor_nf) && (
                <div className="text-[11px] font-semibold mt-2" style={{ color: 'var(--rbr-danger)' }}>
                  Sem XML/DANFE — preencha o valor da mercadoria à mão. A TAG seguro depende dele.
                </div>
              )}
            </div>
          </div>
          </div>

          {/* Duas abas: "Cotação padrão" é exatamente o preview aprovado; "Cotação avançada"
              junta tudo que não está nele (origem de agenciador, NF-e, peso/NCMs, vários
              destinos, custos adicionais, condições de pagamento, ajuste de imposto). */}
          <div className="flex items-center gap-1.5 -mb-1">
            {(
              [
                ['padrao', 'Cotação padrão'],
                ['avancada', 'Cotação avançada'],
              ] as const
            ).map(([k, l]) => (
              <button
                key={k}
                type="button"
                onClick={() => setAbaCotacao(k)}
                className="text-xs font-bold px-3 py-1.5 rounded-full border flex items-center gap-1.5"
                style={
                  abaCotacao === k
                    ? { background: 'var(--ac-suave)', color: 'var(--ac-texto)', borderColor: 'var(--ac)' }
                    : { background: '#fff', color: 'var(--rbr-navy-dark)', borderColor: 'var(--rbr-border)' }
                }
              >
                {l}
                {k === 'avancada' &&
                  Boolean(
                    form.origem === 'agenciador' ||
                      form.projeto_id ||
                      form.nf_chave_acesso ||
                      form.nf_remetente_razao_social ||
                      form.nf_destinatario_razao_social ||
                      form.xml_danfe_url ||
                      form.peso_bruto_kg.trim() ||
                      form.ncms_produtos.trim() ||
                      itens.length > 0 ||
                      destinos.length > 0 ||
                      form.prazo_modo === 'personalizado',
                  ) && (
                    <span
                      className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                      style={{ background: abaCotacao === k ? '#fff' : 'var(--rbr-gold)' }}
                    />
                  )}
              </button>
            ))}
          </div>

          {/* Origem / agenciador / projeto — não está no preview aprovado, então fica só na
              aba avançada. */}
          {abaCotacao === 'avancada' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className={labelClass}>Origem</label>
                <select
                  value={form.origem}
                  onChange={(e) =>
                    setForm((f) => (f ? { ...f, origem: e.target.value, agenciador_id: e.target.value === 'agenciador' ? f.agenciador_id : '' } : f))
                  }
                  className={inputClass}
                  style={inputStyle}
                >
                  <option value="gestor">Gestor (RBR direta)</option>
                  <option value="agenciador">Agenciador</option>
                </select>
              </div>
              {form.origem === 'agenciador' && (
                <div>
                  <label className={labelClass}>Agenciador</label>
                  <select
                    value={form.agenciador_id}
                    onChange={(e) => setForm((f) => (f ? { ...f, agenciador_id: e.target.value } : f))}
                    className={inputClass}
                    style={inputStyle}
                  >
                    <option value="">Selecione…</option>
                    {agenciadoresAtivos.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.nome}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className={labelClass}>Projeto (opcional)</label>
                <select
                  value={form.projeto_id}
                  onChange={(e) => setForm((f) => (f ? { ...f, projeto_id: e.target.value } : f))}
                  className={inputClass}
                  style={inputStyle}
                >
                  <option value="">Nenhum</option>
                  {projetosFiltrados.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Dados fiscais da NF-e — opcional, só usado na emissão de CT-e/MDF-e depois. Não
              está no preview aprovado, então fica só na aba avançada; colapsado por padrão
              dentro dela, abre sozinho se já tiver dado de NF-e salvo. */}
          {abaCotacao === 'avancada' && (
          <details
            className="rounded-xl p-3.5"
            style={{ background: 'var(--rbr-muted-bg)' }}
            open={Boolean(form.nf_chave_acesso || form.nf_remetente_razao_social || form.nf_destinatario_razao_social || form.xml_danfe_url)}
          >
            <summary className="text-[11px] font-bold uppercase tracking-wide text-[color:var(--rbr-muted)] cursor-pointer">
              Detalhes fiscais da NF-e (opcional) — chave, CT-e/MDF-e
            </summary>
            <div className="flex flex-col gap-3 mt-3">
            <div className="text-[11px] text-[color:var(--rbr-muted)]">
              Preenchidos automaticamente ao carregar o XML/DANFE acima — todos continuam editáveis depois.
            </div>

            {/* Dados da NF-e */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Chave de acesso da NF-e<Obrig entidade="cotacoes" campo="nf_chave_acesso" /></label>
              <input
                value={form.nf_chave_acesso}
                onChange={(e) => setForm((f) => (f ? { ...f, nf_chave_acesso: e.target.value } : f))}
                className={inputClass}
                style={inputStyle}
              />
            </div>
            <div>
              <label className={labelClass}>Natureza da operação</label>
              <input
                value={form.natureza_operacao}
                onChange={(e) => setForm((f) => (f ? { ...f, natureza_operacao: e.target.value } : f))}
                className={inputClass}
                style={inputStyle}
              />
            </div>
            <div>
              <label className={labelClass}>Remetente — razão social</label>
              <input
                value={form.nf_remetente_razao_social}
                onChange={(e) => setForm((f) => (f ? { ...f, nf_remetente_razao_social: e.target.value } : f))}
                className={inputClass}
                style={inputStyle}
              />
            </div>
            <div>
              <label className={labelClass}>Remetente — CNPJ<Obrig entidade="cotacoes" campo="nf_remetente_cnpj" /></label>
              <input
                value={form.nf_remetente_cnpj}
                onChange={(e) => setForm((f) => (f ? { ...f, nf_remetente_cnpj: e.target.value } : f))}
                onBlur={() => autoParteNf('remetente', form.nf_remetente_cnpj)}
                className={inputClass}
                style={inputStyle}
              />
            </div>
            <div>
              <label className={labelClass}>Destinatário — razão social</label>
              <input
                value={form.nf_destinatario_razao_social}
                onChange={(e) => setForm((f) => (f ? { ...f, nf_destinatario_razao_social: e.target.value } : f))}
                className={inputClass}
                style={inputStyle}
              />
            </div>
            <div>
              <label className={labelClass}>Destinatário — CNPJ/CPF<Obrig entidade="cotacoes" campo="nf_destinatario_cnpj" /></label>
              <input
                value={form.nf_destinatario_cnpj}
                onChange={(e) => setForm((f) => (f ? { ...f, nf_destinatario_cnpj: e.target.value } : f))}
                onBlur={() => autoParteNf('destinatario', form.nf_destinatario_cnpj)}
                className={inputClass}
                style={inputStyle}
              />
            </div>
          </div>

          {/* Dados complementares da NF (vão pra ficha da assessoria: CT-e/MDF-e) */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div>
              <label className={labelClass}>Nº da NF</label>
              <input value={form.nf_numero} onChange={(e) => setForm((f) => (f ? { ...f, nf_numero: e.target.value } : f))} className={inputClass} style={inputStyle} />
            </div>
            <div>
              <label className={labelClass}>Série</label>
              <input value={form.nf_serie} onChange={(e) => setForm((f) => (f ? { ...f, nf_serie: e.target.value } : f))} className={inputClass} style={inputStyle} />
            </div>
            <div>
              <label className={labelClass}>Emissão da NF</label>
              <input type="date" value={form.nf_data_emissao} onChange={(e) => setForm((f) => (f ? { ...f, nf_data_emissao: e.target.value } : f))} className={inputClass} style={inputStyle} />
            </div>
            <div>
              <label className={labelClass}>Volumes</label>
              <input inputMode="decimal" value={form.nf_quantidade_volumes} onChange={(e) => setForm((f) => (f ? { ...f, nf_quantidade_volumes: e.target.value } : f))} className={inputClass} style={inputStyle} />
            </div>
            <div className="col-span-2">
              <label className={labelClass}>Produto predominante<Obrig entidade="cotacoes" campo="nf_produto_predominante" /></label>
              <input value={form.nf_produto_predominante} onChange={(e) => setForm((f) => (f ? { ...f, nf_produto_predominante: e.target.value } : f))} className={inputClass} style={inputStyle} />
            </div>
            <div>
              <label className={labelClass}>IE remetente</label>
              <input value={form.nf_remetente_ie} onChange={(e) => setForm((f) => (f ? { ...f, nf_remetente_ie: e.target.value } : f))} className={inputClass} style={inputStyle} placeholder="ou ISENTO" />
            </div>
            <div>
              <label className={labelClass}>IE destinatário</label>
              <input value={form.nf_destinatario_ie} onChange={(e) => setForm((f) => (f ? { ...f, nf_destinatario_ie: e.target.value } : f))} className={inputClass} style={inputStyle} placeholder="ou ISENTO" />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {(['remetente', 'destinatario'] as const).map((parte) => {
              const campo = parte === 'remetente' ? 'nf_remetente_endereco' : 'nf_destinatario_endereco'
              const end = form[campo] ?? {
                logradouro: null, numero: null, complemento: null, bairro: null, municipio: null, codigo_ibge: null, uf: null, cep: null,
              }
              const set = (k: keyof EnderecoNFe, v: string) =>
                setForm((f) => (f ? { ...f, [campo]: { ...(f[campo] ?? end), [k]: v.trim() === '' ? null : v } } : f))
              return (
                <div key={parte} className="rounded-lg border p-2.5 flex flex-col gap-2" style={{ borderColor: 'var(--rbr-border)' }}>
                  <div className="text-[11px] font-bold uppercase tracking-wide text-[color:var(--rbr-muted)]">
                    Endereço do {parte === 'remetente' ? 'remetente' : 'destinatário'}
                    {parte === 'remetente' && <Obrig entidade="cotacoes" campo="nf_remetente_endereco" />}
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    <input placeholder="Logradouro" value={end.logradouro ?? ''} onChange={(e) => set('logradouro', e.target.value)} className={`${inputClass} col-span-3`} style={inputStyle} />
                    <input placeholder="Nº" value={end.numero ?? ''} onChange={(e) => set('numero', e.target.value)} className={inputClass} style={inputStyle} />
                    <input placeholder="Complemento" value={end.complemento ?? ''} onChange={(e) => set('complemento', e.target.value)} className={`${inputClass} col-span-2`} style={inputStyle} />
                    <input placeholder="Bairro" value={end.bairro ?? ''} onChange={(e) => set('bairro', e.target.value)} className={`${inputClass} col-span-2`} style={inputStyle} />
                    <input placeholder="Município" value={end.municipio ?? ''} onChange={(e) => set('municipio', e.target.value)} className={`${inputClass} col-span-2`} style={inputStyle} />
                    <input placeholder="UF" maxLength={2} value={end.uf ?? ''} onChange={(e) => set('uf', e.target.value.toUpperCase())} className={inputClass} style={inputStyle} />
                    <input
                      placeholder="CEP"
                      value={end.cep ?? ''}
                      onChange={(e) => set('cep', e.target.value)}
                      onBlur={async () => {
                        const d = await consultarCep(end.cep ?? '')
                        if (!d) return
                        setForm((f) => {
                          if (!f) return f
                          const a = f[campo] ?? end
                          const pega = (x: string | null, y: string | null) => (x && x.trim() ? x : y)
                          return { ...f, [campo]: { ...a, logradouro: pega(a.logradouro, d.logradouro), bairro: pega(a.bairro, d.bairro), municipio: pega(a.municipio, d.cidade), uf: pega(a.uf, d.uf), codigo_ibge: pega(a.codigo_ibge, d.codigo_ibge) } }
                        })
                      }}
                      className={inputClass}
                      style={inputStyle}
                    />
                    <input
                      placeholder="Telefone (obrigatório no CT-e)"
                      value={end.telefone ?? ''}
                      onChange={(e) => set('telefone', e.target.value)}
                      className={`${inputClass} col-span-2`}
                      style={inputStyle}
                    />
                  </div>
                </div>
              )
            })}
          </div>

          <div>
            <label className={labelClass}>Quem paga o frete (tomador do CT-e)<Obrig entidade="cotacoes" campo="tomador_papel" /></label>
            <div className="flex items-center gap-2 flex-wrap">
              <select
                value={form.tomador_papel}
                onChange={(e) => setForm((f) => (f ? { ...f, tomador_papel: e.target.value as CotacaoFormState['tomador_papel'] } : f))}
                className={inputClass}
                style={{ ...inputStyle, maxWidth: 320 }}
              >
                <option value="">Selecione…</option>
                <option value="remetente">Remetente (quem envia)</option>
                <option value="destinatario">Destinatário (quem recebe)</option>
                <option value="terceiro">Terceiro — o cliente desta cotação</option>
              </select>
              {!form.tomador_papel && tomadorSugerido && (
                <button
                  type="button"
                  onClick={() => setForm((f) => (f ? { ...f, tomador_papel: tomadorSugerido } : f))}
                  className="text-[11px] underline font-semibold"
                >
                  usar sugestão: {tomadorSugerido === 'remetente' ? 'remetente' : tomadorSugerido === 'destinatario' ? 'destinatário' : 'terceiro (cliente)'}
                </button>
              )}
            </div>
            </div>
            </div>
          </details>
          )}

          {/* Rota (origem/destino/valor da mercadoria) já aparece em "Cliente e documento
              fiscal", acima do seletor de abas — vale pras duas abas. */}

          {/* Destinos múltiplos — cotação com vários destinos a partir da mesma origem (ex.: CD
              que despacha pra várias cidades), cada um com seu preço final ao cliente. Não está
              no preview aprovado, então fica só na aba avançada. */}
          {abaCotacao === 'avancada' && (
          <details open={destinos.length > 0}>
            <summary
              className="text-sm font-bold text-[color:var(--rbr-navy-dark)] cursor-pointer flex items-center justify-between gap-2 flex-wrap"
            >
              <span>
                Vários destinos (opcional) {carregandoDestinos && '· carregando…'}
                {destinos.length > 0 && ` — ${destinos.length} destino${destinos.length > 1 ? 's' : ''}`}
              </span>
              {somaDestinos != null && <span className="text-sm font-bold tabular-nums">{formatMoney(somaDestinos)}</span>}
            </summary>
            <div className="flex flex-col gap-2.5 mt-3">
              <div className="text-[11px] text-[color:var(--rbr-muted)]">
                Pra cotação com um CD ou origem única distribuindo pra várias cidades — cada linha é um destino com o valor final
                cobrado do cliente naquele trecho. Ao usar essa lista, o valor total da cotação vira a soma das linhas (a composição de
                preço de rota única abaixo fica de fora). Ao converter, você programa quantas operações abrir por destino.
              </div>

              {destinos.map((d) => {
                const opcoesEixos = eixosOpcoesPara(d.tabela, d.tipo_carga)
                const ref = pisoRefDestino(d)
                const custoDestino = calcularCustoDestino(d, aliquotaDestinos, finDestino(d), repassarGiro)
                const freteNum = numOrNull(d.frete_motorista)
                const abaixo = ref != null && freteNum != null && freteNum < round2(ref)
                const calculando = calculandoDestino === d.key
                const erro = erroDestino?.key === d.key ? erroDestino.msg : null
                const badgeStyle: CSSProperties = {
                  fontSize: 9,
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  letterSpacing: '.03em',
                  background: 'var(--rbr-positive)',
                  color: '#fff',
                  padding: '2px 6px',
                  borderRadius: 999,
                }
                return (
                  <div key={d.key} className="rounded-lg border p-3 flex flex-col gap-2.5" style={{ borderColor: 'var(--rbr-border)' }}>
                    <div>
                      <label className={labelClass}>Endereço de entrega completo</label>
                      <input
                        placeholder="Rua, número, bairro, cidade/UF"
                        value={d.endereco}
                        onChange={(e) => editarDestino(d.key, 'endereco', e.target.value)}
                        className={inputClass}
                        style={inputStyle}
                      />
                    </div>
                    {/* Cidade e UF do trecho: definem CT-e+MDF-e ou NFS-e (Tarefa 6) e o histórico de pedágio. */}
                    <div className="grid grid-cols-[1fr_72px] gap-2">
                      <div>
                        <label className={labelClass}>Cidade do destino</label>
                        <input value={d.cidade ?? ''} onChange={(e) => editarDestino(d.key, 'cidade', e.target.value)} className={inputClass} style={inputStyle} />
                      </div>
                      <div>
                        <label className={labelClass}>UF</label>
                        <input
                          maxLength={2}
                          value={d.uf ?? ''}
                          onChange={(e) => editarDestino(d.key, 'uf', e.target.value.toUpperCase())}
                          className={inputClass}
                          style={inputStyle}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                      <select
                        value={d.tabela}
                        onChange={(e) => editarDestino(d.key, 'tabela', e.target.value)}
                        className={inputClass}
                        style={inputStyle}
                      >
                        <option value="">Tabela ANTT</option>
                        {TABELAS.map((t) => (
                          <option key={t.value} value={t.value}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                      <select
                        value={d.tipo_carga}
                        onChange={(e) => editarDestino(d.key, 'tipo_carga', e.target.value)}
                        className={inputClass}
                        style={inputStyle}
                      >
                        <option value="">Tipo de carga</option>
                        {TIPOS_CARGA.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                      <select
                        value={d.eixos}
                        onChange={(e) => editarDestino(d.key, 'eixos', e.target.value)}
                        disabled={opcoesEixos.length === 0}
                        className={inputClass}
                        style={inputStyle}
                      >
                        <option value="">{opcoesEixos.length === 0 ? 'Escolha tabela e tipo' : 'Eixos'}</option>
                        {opcoesEixos.map((n) => (
                          <option key={n} value={n}>
                            {n} eixos
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center gap-2.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => calcularRotaDestino(d.key)}
                        disabled={calculando}
                        className="text-xs font-bold px-3 py-2 rounded-lg disabled:opacity-60"
                        style={{ background: 'var(--rbr-navy)', color: '#fff' }}
                      >
                        {calculando ? 'Calculando…' : 'Calcular Piso ANTT + Pedágio'}
                      </button>
                      <span className="text-[11px] text-[color:var(--rbr-muted)]">
                        Usa o endereço do cliente (origem) e o de entrega acima. Pedágio ainda é estimado manualmente — confira antes de emitir.
                      </span>
                    </div>
                    {erro && (
                      <div className="text-[11px] font-semibold rounded-lg px-2.5 py-1.5" style={{ background: '#FBE9E9', color: 'var(--rbr-danger)' }}>
                        {erro}
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2 rounded-lg p-2.5" style={{ background: 'var(--rbr-muted-bg)' }}>
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className={labelClass} style={{ marginBottom: 0 }}>
                            Distância (km)
                          </label>
                          {d.distancia_km && <span style={badgeStyle}>calculado</span>}
                        </div>
                        <input
                          type="number"
                          min={0}
                          value={d.distancia_km}
                          onChange={(e) => editarDestino(d.key, 'distancia_km', e.target.value)}
                          className={inputClass}
                          style={{ ...inputStyle, background: '#fff' }}
                        />
                      </div>
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className={labelClass} style={{ marginBottom: 0 }}>
                            Piso ANTT (R$)
                          </label>
                          {ref != null && <span style={badgeStyle}>calculado</span>}
                        </div>
                        <input readOnly value={ref != null ? formatMoney(ref) : '—'} className={inputClass} style={{ ...inputStyle, background: '#fbfbfd' }} />
                      </div>
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className={labelClass} style={{ marginBottom: 0 }}>
                            Pedágio (R$)
                          </label>
                        </div>
                        <CampoMoeda
                          value={d.pedagio}
                          onChange={(e) => editarDestino(d.key, 'pedagio', e.target.value)}
                          className={inputClass}
                          style={{ ...inputStyle, background: '#fff' }}
                        />
                        <PedagioSugerido
                          cidadeOrigem={form.cidade_origem}
                          ufOrigem={form.uf_origem}
                          cidadeDestino={d.cidade ?? ''}
                          ufDestino={d.uf ?? ''}
                          eixos={d.eixos}
                          pedagioAtual={d.pedagio}
                          onUsar={(v) => editarDestino(d.key, 'pedagio', String(v))}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      <div>
                        <label className={labelClass}>Frete motorista (R$)</label>
                        <CampoMoeda
                          value={d.frete_motorista}
                          onChange={(e) => editarDestino(d.key, 'frete_motorista', e.target.value)}
                          className={inputClass}
                          style={{ ...inputStyle, borderColor: abaixo ? 'var(--rbr-danger)' : 'var(--rbr-border)', fontWeight: 700 }}
                        />
                        {abaixo && ref != null && (
                          <div className="text-[11px] font-semibold mt-1" style={{ color: 'var(--rbr-danger)' }}>
                            Abaixo do piso ANTT de referência ({formatMoney(ref)}).
                          </div>
                        )}
                      </div>
                      {ehGestor && (
                      <div>
                        <label className={labelClass}>Margem (%)</label>
                        <input
                          type="number"
                          step="0.1"
                          value={d.margem_pct}
                          onChange={(e) => editarDestino(d.key, 'margem_pct', e.target.value)}
                          className={inputClass}
                          style={inputStyle}
                        />
                      </div>
                      )}
                    </div>

                    {custoDestino.erro && (
                      <div className="text-[11px] font-semibold rounded-lg px-2.5 py-1.5" style={{ background: '#FBE9E9', color: 'var(--rbr-danger)' }}>
                        {custoDestino.erro}
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-3 flex-wrap pt-1 border-t" style={{ borderColor: 'var(--rbr-border)' }}>
                      {ehGestor ? (
                      <div className="flex items-center gap-4 text-[11px] text-[color:var(--rbr-muted)]">
                        <span>
                          Custo: <strong className="text-[color:var(--rbr-navy-dark)]">{formatMoney(custoDestino.custo)}</strong>
                        </span>
                        {custoDestino.lucro != null && (
                          <span>
                            Lucro líquido: <strong className="text-[color:var(--rbr-navy-dark)]">{formatMoney(custoDestino.lucro)}</strong>
                          </span>
                        )}
                      </div>
                      ) : (
                        <span />
                      )}
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-extrabold tabular-nums text-[color:var(--rbr-navy-dark)]">
                          {custoDestino.valorFinal != null ? formatMoney(custoDestino.valorFinal) : '—'}
                        </span>
                        <button type="button" onClick={() => removerDestino(d.key)} className="text-[11px] font-semibold underline" style={{ color: 'var(--rbr-danger)' }}>
                          remover
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })}

              <button
                type="button"
                onClick={adicionarDestino}
                className="self-start text-[11px] font-bold px-2.5 py-1.5 rounded-lg border"
                style={{ borderColor: 'var(--rbr-navy)', color: 'var(--rbr-navy)' }}
              >
                + Adicionar destino
              </button>
            </div>
          </details>
          )}

          {/* Carga — peso bruto e NCMs não aparecem no preview aprovado. Não está no preview
              aprovado, então fica só na aba avançada. */}
          {abaCotacao === 'avancada' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Peso bruto (kg)<Obrig entidade="cotacoes" campo="peso_bruto_kg" /></label>
                <CampoPeso rotulo="Peso bruto"
                  value={form.peso_bruto_kg}
                  onChange={(e) => setForm((f) => (f ? { ...f, peso_bruto_kg: e.target.value } : f))}
                  className={inputClass}
                  style={inputStyle}
                />
              </div>
              <div>
                <label className={labelClass}>NCMs dos produtos<Obrig entidade="cotacoes" campo="ncms_produtos" /></label>
                <input
                  placeholder="separados por vírgula"
                  value={form.ncms_produtos}
                  onChange={(e) => setForm((f) => (f ? { ...f, ncms_produtos: e.target.value } : f))}
                  className={inputClass}
                  style={inputStyle}
                />
              </div>
            </div>
          )}

          {/* TAG seguro / Imposto / Carga complexa — é o preview aprovado, então fica só na
              aba padrão. Imposto fica sempre travado aqui; ajustar a alíquota é uma opção da
              aba avançada. */}
          {abaCotacao === 'padrao' && (
          <div
            className="rounded-2xl border p-4 flex flex-col gap-3"
            style={{ borderColor: 'var(--rbr-border)', background: '#fff' }}
          >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-start">
            <div>
              <label className={labelClass}>TAG seguro — faixa de risco</label>
              <div className="flex gap-2">
                <select
                  value={form.faixa_risco_seguro}
                  onChange={(e) => escolherFaixaSeguro(e.target.value)}
                  className={inputClass}
                  style={inputStyle}
                >
                  <option value="">Selecione…</option>
                  {faixasSeguro.map((x) => (
                    <option key={x.faixa} value={x.faixa}>
                      {x.label} — {formatPct(x.pct)}
                    </option>
                  ))}
                  {ehGestor && <option value="personalizada">Personalizada</option>}
                </select>
                <div className="relative" style={{ maxWidth: 110 }}>
                  <input
                    inputMode="decimal"
                    placeholder="%"
                    value={form.taxa_seguro_tag_pct}
                    onChange={(e) => editarTaxaSeguro(e.target.value)}
                    readOnly={!ehGestor}
                    className={inputClass}
                    style={{ ...inputStyle, paddingRight: 24, ...(!ehGestor ? { background: 'var(--rbr-muted-bg)' } : {}) }}
                  />
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-[color:var(--rbr-muted)]">%</span>
                </div>
              </div>
              <div className="text-[11px] mt-1 text-[color:var(--rbr-muted)]">
                {composicao?.taxaSeguro != null
                  ? numOrNull(form.valor_nf) != null
                    ? `${formatPct(composicao.taxaSeguro)} × valor da NF (${formatMoney(numOrNull(form.valor_nf))}) = ${formatMoney(composicao.seguroTag)}`
                    : 'Informe o valor da mercadoria acima — a TAG é calculada sobre ele.'
                  : '% sobre o valor da mercadoria.'}
              </div>
            </div>
            <div>
              <label className={labelClass}>Imposto (travado)</label>
              <div className="text-sm rounded-lg px-3 py-2 border" style={{ borderColor: 'var(--rbr-border)', background: 'var(--rbr-muted-bg)', color: 'var(--rbr-navy-dark)' }}>
                {form.aliquota_imposto_pct.trim() ? `${form.aliquota_imposto_pct}% · calculado sobre o valor final` : 'sem alíquota definida'}
              </div>
              <div className="text-[11px] mt-1 text-[color:var(--rbr-muted)]">
                Pra ajustar a alíquota, use a aba avançada.
              </div>
            </div>
            <div>
              <label className="flex items-center gap-2 text-xs font-bold text-[color:var(--rbr-navy-dark)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={cargaComplexaAberta || sinaisAtivos.length > 0}
                  onChange={(e) => setCargaComplexaAberta(e.target.checked)}
                />
                Carga complexa (opcional)
                {sinaisAtivos.length > 0 && (
                  <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-full" style={{ background: '#FBE9E9', color: 'var(--rbr-danger)' }}>
                    {sinaisAtivos.length}
                  </span>
                )}
              </label>
              <div className="text-[11px] mt-1 text-[color:var(--rbr-muted)]">Escolta, AET, balsa, carga perigosa…</div>
            </div>
          </div>

          {(cargaComplexaAberta || sinaisAtivos.length > 0) && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <label className="flex items-center gap-2 text-xs font-semibold">
              <input
                type="checkbox"
                checked={form.checkbox_carga_perigosa_manual}
                onChange={(e) => setForm((f) => (f ? { ...f, checkbox_carga_perigosa_manual: e.target.checked } : f))}
              />
              Carga perigosa
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold">
              <input
                type="checkbox"
                checked={form.checkbox_carga_indivisivel_manual}
                onChange={(e) => setForm((f) => (f ? { ...f, checkbox_carga_indivisivel_manual: e.target.checked } : f))}
              />
              Carga indivisível
            </label>
            {pesoLimiarKg != null ? (
              <div className="col-span-2 flex flex-col justify-center">
                {/* Selo só quando acionável (acima do limiar); dentro do limiar fica só a linha de referência. */}
                {form.flag_peso_acima_limiar && (
                  <div className="text-xs font-semibold flex items-center gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full" style={{ background: '#FBE9E9', color: 'var(--rbr-danger)' }}>
                      Peso acima do limiar
                    </span>
                  </div>
                )}
                <div className="text-[11px] text-[color:var(--rbr-muted)] mt-1">
                  Calculado automaticamente (limiar atual: {pesoLimiarKg.toLocaleString('pt-BR')} kg).
                </div>
              </div>
            ) : (
              <label className="flex items-center gap-2 text-xs font-semibold col-span-2">
                <input
                  type="checkbox"
                  checked={form.flag_peso_acima_limiar}
                  onChange={(e) => setForm((f) => (f ? { ...f, flag_peso_acima_limiar: e.target.checked } : f))}
                />
                Peso acima do limiar de risco (sem parâmetro cadastrado — marcação manual)
              </label>
            )}
            {tetoSeguro != null ? (
              <div className="col-span-2 md:col-span-4 flex items-center gap-2 text-xs font-semibold">
                {form.flag_valor_acima_teto_seguro && (
                  <span className="text-[11px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full" style={{ background: '#FBE9E9', color: 'var(--rbr-danger)' }}>
                    Valor acima do teto do seguro
                  </span>
                )}
                <span className="text-[11px] font-normal text-[color:var(--rbr-muted)]">
                  Automático — teto da apólice vigente: {formatMoney(tetoSeguro)} por embarque.
                </span>
              </div>
            ) : (
              <label className="flex items-center gap-2 text-xs font-semibold col-span-2 md:col-span-4">
                <input
                  type="checkbox"
                  checked={form.flag_valor_acima_teto_seguro}
                  onChange={(e) => setForm((f) => (f ? { ...f, flag_valor_acima_teto_seguro: e.target.checked } : f))}
                />
                Valor acima do teto de seguro (marcação manual — cadastre a apólice em Configurações → Dados de emissão pra ficar automático)
              </label>
            )}
            </div>
          )}
          </div>
          )}

          {/* Composição do preço — inclui a referência de piso ANTT/pedágio como primeiro
              bloco, no mesmo padrão visual do card "Destino" usado em Vários destinos. É o
              preview aprovado, então fica só na aba padrão (o item "Custos adicionais" que
              não está no preview foi movido pra aba avançada). */}
          {abaCotacao === 'padrao' && (
          <div
            className="rounded-xl border p-3.5 flex flex-col gap-4"
            style={{ borderColor: 'var(--rbr-border)', borderTop: '3px solid var(--rbr-navy)' }}
          >
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="text-sm font-bold text-[color:var(--rbr-navy-dark)]">Composição do preço</div>
              <div className="text-[11px] text-[color:var(--rbr-muted)]">
                Pedágio e distância: consultar no Qualp. O valor final atualiza conforme os campos são preenchidos.
              </div>
            </div>

            {destinos.length > 0 && (
              <div className="text-xs rounded-lg px-3 py-2.5" style={{ background: 'var(--rbr-warning-bg)', color: 'var(--rbr-navy-dark)' }}>
                Essa cotação tem vários destinos (seção acima) — o valor total ao cliente é a soma dos destinos, não a composição
                abaixo. Preencha esses campos só se fizer sentido pra referência interna.
              </div>
            )}

            {precoLegado && composicao?.frete == null && (
              <div className="text-xs rounded-lg px-3 py-2.5" style={{ background: 'var(--rbr-warning-bg)', color: 'var(--rbr-navy-dark)' }}>
                Cotação criada antes da composição de preço (valor salvo: {formatMoney(precoLegado.valorTotal)}, lucro{' '}
                {formatMoney(precoLegado.lucro)}). Preencha o frete do motorista pra recalcular — enquanto isso, o valor antigo
                fica como está.
              </div>
            )}

            {/* Cidade/UF destino já são preenchidos em "Cliente e documento fiscal", acima
                do seletor de abas — não repete aqui. */}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              <select
                value={form.tabela}
                onChange={(e) => setForm((f) => (f ? { ...f, tabela: e.target.value, eixos: '' } : f))}
                className={inputClass}
                style={{ ...inputStyle, background: '#fff' }}
              >
                <option value="">Tabela ANTT</option>
                {TABELAS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
              <select
                ref={tipoCargaRef}
                value={form.tipo_carga}
                onChange={(e) => {
                  if (e.target.value) setTipoCargaFaltando(false)
                  setForm((f) => (f ? { ...f, tipo_carga: e.target.value, eixos: '' } : f))
                }}
                aria-label="Tipo de carga (obrigatório para enviar ou converter)"
                aria-invalid={tipoCargaFaltando}
                aria-describedby={tipoCargaFaltando ? 'tipo-carga-erro' : undefined}
                className={inputClass}
                style={{ ...inputStyle, background: '#fff', ...(tipoCargaFaltando ? { borderColor: 'var(--rbr-danger)', boxShadow: '0 0 0 2px #FBE9E9' } : {}) }}
              >
                <option value="">Tipo de carga *</option>
                {TIPOS_CARGA.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <select
                value={form.eixos}
                onChange={(e) => setForm((f) => (f ? { ...f, eixos: e.target.value } : f))}
                disabled={eixosOpcoes.length === 0}
                className={inputClass}
                style={{ ...inputStyle, background: '#fff' }}
              >
                <option value="">{eixosOpcoes.length === 0 ? 'Escolha tabela e tipo' : 'Eixos'}</option>
                {eixosOpcoes.map((n) => (
                  <option key={n} value={n}>
                    {n} eixos
                  </option>
                ))}
              </select>
            </div>
            {tipoCargaFaltando && (
              <div id="tipo-carga-erro" role="alert" className="text-xs font-semibold" style={{ color: 'var(--rbr-danger)' }}>
                Escolha o tipo de carga: ele vai no MDF-e e define o piso ANTT.
              </div>
            )}

            <CalculoCotacaoRota
              cidadeOrigem={origem.cidade}
              ufOrigem={origem.uf}
              cidadeDestino={form.cidade_destino.trim()}
              ufDestino={form.uf_destino.trim().toUpperCase()}
              tipoCarga={form.tipo_carga}
              eixos={form.eixos}
              tabela={form.tabela || 'A'}
              onUsarKm={(km) => setForm((f) => (f ? { ...f, distancia_km: String(km) } : f))}
              onUsarPiso={(v) => setPisoSalvo(round2(v))}
              onUsarPedagio={(total, dados) => {
                pedagioRepomRef.current = { valor: String(total), consultadoEm: dados.consultadoEm }
                pedagioCalculoRef.current = { valor: String(total), dados }
                setForm((f) => (f ? { ...f, pedagio: String(total) } : f))
              }}
            />

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2 rounded-lg p-2.5" style={{ background: 'var(--rbr-muted-bg)' }}>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className={labelClass} style={{ marginBottom: 0 }}>
                    Distância (km)
                  </label>
                  {form.distancia_km && <span style={badgeCalculadoStyle}>calculado</span>}
                </div>
                <input
                  type="number"
                  min={0}
                  value={form.distancia_km}
                  onChange={(e) => setForm((f) => (f ? { ...f, distancia_km: e.target.value } : f))}
                  className={inputClass}
                  style={{ ...inputStyle, background: '#fff' }}
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className={labelClass} style={{ marginBottom: 0 }}>
                    Piso ANTT (R$)
                  </label>
                  {pisoInfo != null && <span style={badgeCalculadoStyle}>calculado</span>}
                </div>
                {pisoInfo != null || carregandoPiso ? (
                  <input
                    readOnly
                    value={carregandoPiso ? 'calculando…' : formatMoney(pisoInfo!.calculado)}
                    className={inputClass}
                    style={{ ...inputStyle, background: '#fbfbfd' }}
                  />
                ) : (
                  <CampoMoeda
                    value={pisoSalvo}
                    onChange={(e) => setPisoSalvo(numOrNull(e.target.value))}
                    placeholder="lançar manualmente"
                    className={inputClass}
                    style={{ ...inputStyle, background: '#fff' }}
                  />
                )}
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className={labelClass} style={{ marginBottom: 0 }}>
                    Pedágio (R$)
                  </label>
                  {pracasPedagio.length > 0 && <span style={badgeCalculadoStyle}>calculado</span>}
                </div>
                <CampoMoeda
                  value={form.pedagio}
                  disabled={pracasPedagio.length > 0}
                  onChange={(e) => setForm((f) => (f ? { ...f, pedagio: e.target.value } : f))}
                  className={inputClass}
                  style={{ ...inputStyle, background: '#fff', opacity: pracasPedagio.length > 0 ? 0.6 : 1 }}
                />
                {pracasPedagio.length === 0 && (
                  <PedagioSugerido
                    cidadeOrigem={form.cidade_origem}
                    ufOrigem={form.uf_origem}
                    cidadeDestino={form.cidade_destino}
                    ufDestino={form.uf_destino}
                    eixos={form.eixos}
                    pedagioAtual={form.pedagio}
                    onUsar={(v) => setForm((f) => (f ? { ...f, pedagio: String(v) } : f))}
                  />
                )}
                {pracasPedagio.length === 0 && (
                  <CalcularPedagioRepom cotacaoId={editingId} onAceitar={(v, em) => { pedagioRepomRef.current = { valor: String(v), consultadoEm: em }; setForm((f) => (f ? { ...f, pedagio: String(v) } : f)) }} />
                )}
              </div>
            </div>
            {!carregandoPiso && !pisoInfo && (
              <span className="text-[11px] text-[color:var(--rbr-muted)] -mt-2">
                Preencha tabela, tipo de carga, eixos e distância pra calcular automaticamente, ou lance o piso ANTT à mão ao lado.
              </span>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Frete do motorista (R$) *</label>
                <CampoMoeda
                  value={form.valor_frete_motorista}
                  onChange={(e) => setForm((f) => (f ? { ...f, valor_frete_motorista: e.target.value } : f))}
                  className={inputClass}
                  style={{ ...inputStyle, borderColor: freteAbaixoDoPiso ? 'var(--rbr-danger)' : 'var(--rbr-border)' }}
                />
                {freteAbaixoDoPiso ? (
                  <div className="text-[11px] mt-1 font-semibold" style={{ color: 'var(--rbr-danger)' }}>
                    Abaixo do piso ANTT ({formatMoney(pisoReferencia)}) — o motorista não pode receber menos que o piso.
                  </div>
                ) : pisoReferencia != null ? (
                  <div className="text-[11px] mt-1 text-[color:var(--rbr-muted)] flex items-center gap-2 flex-wrap">
                    Piso ANTT de referência: {formatMoney(pisoReferencia)}
                    <button type="button" onClick={usarPisoComoFrete} className="underline font-semibold">
                      usar o piso
                    </button>
                  </div>
                ) : null}
              </div>
              {ehGestor && (
              <div>
                <label className={labelClass}>Lucro RBR — Margem (% sobre o custo com imposto)</label>
                <div className="relative" style={{ maxWidth: 160 }}>
                  <input
                    inputMode="decimal"
                    value={
                      form.preco_modo === 'valor_final' && numOrNull(form.valor_final_manual) != null
                        ? composicao?.lucroPct != null
                          ? fracToPctStr(Number(composicao.lucroPct.toFixed(4)))
                          : ''
                        : form.lucro_pct
                    }
                    onChange={(e) => editarLucroPct(e.target.value)}
                    className={inputClass}
                    style={{ ...inputStyle, paddingRight: 24 }}
                  />
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-[color:var(--rbr-muted)]">%</span>
                </div>
                <div className="text-[11px] mt-1 text-[color:var(--rbr-muted)]">
                  Padrão {formatPct(lucroPadrao, 0)} sobre o custo — somado depois de frete + pedágio + TAG + imposto (dá {((lucroPadrao / (1 + lucroPadrao)) * 100).toFixed(1).replace('.', ',')}% de lucro líquido).
                </div>
              </div>
              )}

              {pracasPedagio.length > 0 && (
                <div className="col-span-1 md:col-span-2 rounded-lg border p-2.5 flex flex-col gap-2" style={{ borderColor: 'var(--rbr-border)' }}>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="text-[11px] font-bold uppercase tracking-wide text-[color:var(--rbr-muted)]">
                      Pedágio detalhado (lançado antes por praças)
                    </div>
                    <div className="text-xs font-bold tabular-nums">{formatMoney(pracasPedagio.reduce((acc, p) => acc + p.valor, 0))}</div>
                  </div>
                  {pracasPedagio.map((p, i) => (
                    <div key={`${p.praca_id}-${i}`} className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-[color:var(--rbr-navy-dark)]">
                        {p.nome} · {p.rodovia}
                        {p.km != null ? ` km ${p.km}` : ''} · cat. {p.categoria}
                      </span>
                      <span className="tabular-nums font-semibold">{formatMoney(p.valor)}</span>
                    </div>
                  ))}
                  <button type="button" onClick={() => setPracasPedagio([])} className="self-start text-[11px] font-semibold underline" style={{ color: 'var(--rbr-danger)' }}>
                    limpar detalhamento e editar o pedágio direto
                  </button>
                </div>
              )}

              <div className="md:col-span-2">
                <label className={labelClass}>Valor final ao cliente (R$)<Obrig entidade="cotacoes" campo="valor_total" /></label>
                {/* apagou tudo: fica vazio até sair do campo; só aí volta a mostrar o valor calculado */}
                <div onBlur={() => setValorFinalApagado(false)}>
                  <CampoMoeda
                    aria-label="Valor final ao cliente"
                    value={
                      valorFinalApagado
                        ? ''
                        : form.preco_modo === 'valor_final' && form.valor_final_manual.trim() !== ''
                          ? form.valor_final_manual
                          : composicao?.valorFinal
                    }
                    onChange={(e) => {
                      setValorFinalApagado(e.target.value === '')
                      editarValorFinal(e.target.value)
                    }}
                    disabled={!ehGestor}
                    placeholder="calculado automaticamente"
                    className={inputClass}
                    style={{ ...inputStyle, fontWeight: 700, ...(!ehGestor ? { background: 'var(--rbr-muted-bg)' } : {}) }}
                  />
                </div>
                <div className="text-[11px] mt-1 text-[color:var(--rbr-muted)] flex items-center gap-2 flex-wrap">
                  {!ehGestor ? (
                    'Calculado pelo sistema a partir do frete do motorista e do pedágio. Se precisar de outro valor, fale com o gestor.'
                  ) : form.preco_modo === 'valor_final' && numOrNull(form.valor_final_manual) != null ? (
                    <>
                      Valor final fixado à mão — o lucro % é recalculado a partir dele.
                      <button type="button" onClick={voltarParaLucroPct} className="underline font-semibold">
                        voltar a calcular pelo % de lucro
                      </button>
                    </>
                  ) : (
                    'Pode digitar um valor pra negociar (arredondar, por ex.) — o lucro % se ajusta.'
                  )}
                </div>
              </div>
            </div>

            {/* Custos adicionais foram movidos pra aba avançada (não estão no preview aprovado) —
                ver mais abaixo, fora deste card. O resumo abaixo continua mostrando o total. */}

            {composicao?.erro && (
              <div className="text-xs rounded-lg px-3 py-2" style={{ background: '#FBE9E9', color: 'var(--rbr-danger)' }}>
                {composicao.erro}
              </div>
            )}

            {/* Condições comerciais — mesmos campos de forma/prazo de recebimento e validade
                que existem em "Recebimento do cliente" (aba avançada), só que resumidos aqui
                pra quem só usa a aba padrão. Ficam nos dois lugares, gravando no mesmo campo. */}
            <div className="rounded-2xl border p-4 flex flex-col gap-3 bg-white" style={{ borderColor: 'var(--rbr-border)' }}>
              <div className="text-[11px] font-extrabold tracking-[0.08em] text-[color:var(--rbr-muted)]">PRAZO DE PAGAMENTO E VALIDADE</div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className={labelClass} style={{ marginBottom: 0 }}>Forma de recebimento</label>
                  <select
                    value={form.forma_recebimento === 'boleto' ? 'boleto' : 'transferencia'}
                    onChange={(e) => setForm((f) => (f ? { ...f, forma_recebimento: e.target.value } : f))}
                    className={inputClass}
                    style={inputStyle}
                  >
                    <option value="boleto">Boleto</option>
                    <option value="transferencia">Transferência/Pix</option>
                  </select>
                </div>
                <div>
                  <label className={labelClass} style={{ marginBottom: 0 }}>Prazo de recebimento</label>
                  <select
                    value={form.prazo_recebimento}
                    onChange={(e) =>
                      setForm((f) => (f ? { ...f, prazo_recebimento: e.target.value as CotacaoFormState['prazo_recebimento'] } : f))
                    }
                    className={inputClass}
                    style={inputStyle}
                  >
                    <option value="">Selecione…</option>
                    {PRAZO_RECEBIMENTO_OPCOES.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelClass} style={{ marginBottom: 0 }}>Validade da proposta (dias)</label>
                  <input
                    type="number"
                    min={0}
                    value={form.validade_dias}
                    onChange={(e) => setForm((f) => (f ? { ...f, validade_dias: e.target.value.replace(/[^\d]/g, '') } : f))}
                    className={inputClass}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label className={labelClass} style={{ marginBottom: 0 }}>Prazo de entrega</label>
                  <input
                    placeholder="ex.: 2 dias úteis"
                    value={form.prazo_entrega}
                    onChange={(e) => setForm((f) => (f ? { ...f, prazo_entrega: e.target.value } : f))}
                    className={inputClass}
                    style={inputStyle}
                  />
                </div>
              </div>
              <div>
                <label className={labelClass} style={{ marginBottom: 0 }}>Observações</label>
                <textarea
                  rows={2}
                  placeholder="Observações da cotação (aparece no PDF)…"
                  value={form.observacoes}
                  onChange={(e) => setForm((f) => (f ? { ...f, observacoes: e.target.value } : f))}
                  className={inputClass}
                  style={{ ...inputStyle, resize: 'vertical' }}
                />
              </div>
            </div>

            {/* Capital de giro — custo do aporte do investidor. Entra no preço por padrão; a chave
                abaixo deixa a RBR absorver o custo na margem (o preço ao cliente não muda). */}
            {giroParams.ativo && (
              <div className="rounded-lg border p-3.5 flex flex-col gap-2" style={{ borderColor: 'var(--rbr-border)' }}>
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <span className="text-sm font-bold text-[color:var(--rbr-navy-dark)]">Capital de giro (aporte do investidor)</span>
                  <label className="flex items-center gap-2 text-xs">
                    Repassar ao cliente
                    <input
                      inputMode="numeric"
                      value={form.giro_repasse_pct}
                      onChange={(e) => setForm((f) => (f ? { ...f, giro_repasse_pct: e.target.value.replace(/\D/g, '').slice(0, 3) } : f))}
                      className={inputClass}
                      style={{ ...inputStyle, width: 64 }}
                    />
                    %
                  </label>
                </div>
                <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))' }}>
                  <div>
                    <label className={labelClass} style={{ marginBottom: 0 }}>Dias de trânsito</label>
                    <input
                      inputMode="numeric"
                      placeholder={`auto (${diasTransito(null, numOrNull(form.distancia_km), giroParams)})`}
                      value={form.giro_dias_transito}
                      onChange={(e) => setForm((f) => (f ? { ...f, giro_dias_transito: e.target.value.replace(/\D/g, '') } : f))}
                      className={inputClass}
                      style={inputStyle}
                    />
                  </div>
                </div>
                {!ehGestor && composicao?.giro ? null : composicao?.giro ? (
                  <div className="text-xs text-[color:var(--rbr-muted)] flex flex-col gap-0.5">
                    <span>
                      Aporte {formatMoney(composicao.giro.aporte)} · relógio médio {composicao.giro.diasMedios} dias (saída do veículo até o
                      pagamento compensar) · taxa {formatPct(composicao.giro.taxaEfetiva, 2)} sobre o aporte
                    </span>
                    <span>
                      Juros ao investidor {formatMoney(composicao.giro.jurosLimpos)} + IR assumido pela RBR ={' '}
                      <strong className="text-[color:var(--rbr-navy-dark)]">{formatMoney(composicao.custoFinanceiro)}</strong> de custo financeiro
                      {repassarGiro >= 1
                        ? ' (entra todo no valor final)'
                        : repassarGiro <= 0
                          ? ' (sai todo do lucro — valor final não muda)'
                          : ` — cliente paga ${formatMoney(round2(composicao.custoFinanceiro * repassarGiro))}, RBR absorve ${formatMoney(round2(composicao.custoFinanceiro * (1 - repassarGiro)))}`}
                    </span>
                  </div>
                ) : (
                  <span className="text-xs text-[color:var(--rbr-muted)]">Preencha o frete do motorista pra calcular o custo do giro.</span>
                )}
              </div>
            )}

            {/* Resumo — abre com os 3 números principais (mesmo padrão do card "Destino" em
                Vários destinos), detalhamento completo logo abaixo. */}
            <div className="rounded-lg p-3.5 flex flex-col gap-1.5" style={{ background: 'var(--rbr-muted-bg)' }}>
              <div className="flex items-center justify-between gap-3 flex-wrap pb-2 mb-1 border-b" style={{ borderColor: 'var(--rbr-border)' }}>
                {ehGestor ? (
                <div className="flex items-center gap-4 text-[11px] text-[color:var(--rbr-muted)]">
                  <span>
                    Custo: <strong className="text-[color:var(--rbr-navy-dark)]">{formatMoney(composicao?.custoComImposto ?? null)}</strong>
                  </span>
                  {composicao?.lucro != null && (
                    <span>
                      Lucro líquido: <strong className="text-[color:var(--rbr-navy-dark)]">{formatMoney(composicao.lucro)}</strong>
                    </span>
                  )}
                </div>
                ) : (
                  <span className="text-[11px] text-[color:var(--rbr-muted)]">Preço para o cliente</span>
                )}
                <span className="text-sm font-extrabold tabular-nums text-[color:var(--rbr-navy-dark)]">
                  {composicao?.valorFinal != null ? formatMoney(composicao.valorFinal) : '—'}
                </span>
              </div>
              {ehGestor && (<>
              {[
                { label: 'Frete do motorista', valor: composicao?.frete ?? null },
                { label: 'Pedágio', valor: composicao?.frete != null ? composicao.pedagio : null },
                {
                  label: `TAG seguro${composicao?.taxaSeguro != null ? ` (${formatPct(composicao.taxaSeguro)} da NF)` : ''}`,
                  valor: composicao?.frete != null ? composicao.seguroTag : null,
                },
                ...(itens.length > 0
                  ? [{ label: `Custos adicionais (${itens.length})`, valor: composicao?.frete != null ? composicao.adicionais : null }]
                  : []),
                ...(composicao?.giro
                  ? [
                      {
                        label: `Custo financeiro do giro${repassarGiro >= 1 ? '' : repassarGiro <= 0 ? ' (absorvido pela RBR)' : ` (cliente paga ${formatPct(repassarGiro)})`}`,
                        valor: composicao.custoFinanceiro,
                      },
                    ]
                  : []),
              ].map((linha) => (
                <div key={linha.label} className="flex justify-between text-xs">
                  <span className="text-[color:var(--rbr-navy-dark)]">{linha.label}</span>
                  <span className="tabular-nums">{formatMoney(linha.valor)}</span>
                </div>
              ))}
              <div className="flex justify-between text-xs">
                <span>Imposto ({formatPct(composicao?.aliquota ?? 0)} do valor final)</span>
                <span className="tabular-nums">{formatMoney(composicao?.imposto ?? null)}</span>
              </div>
              <div className="flex justify-between text-xs font-bold border-t pt-1.5" style={{ borderColor: 'var(--rbr-border)' }}>
                <span>Custo total com imposto</span>
                <span className="tabular-nums">{formatMoney(composicao?.custoComImposto ?? null)}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span>+ Lucro RBR ({formatPct(composicao?.lucroPct ?? null, 1)} sobre o custo com imposto)</span>
                <span className="tabular-nums" style={{ color: (composicao?.lucro ?? 0) < 0 ? 'var(--rbr-danger)' : undefined }}>
                  {formatMoney(composicao?.lucro ?? null)}
                </span>
              </div>
              </>)}
              <div
                className="flex justify-between items-center text-sm font-bold border-t pt-2 mt-0.5 text-[color:var(--rbr-navy-dark)]"
                style={{ borderColor: 'var(--rbr-border)' }}
              >
                <span>Valor final ao cliente</span>
                <span className="tabular-nums text-base">{formatMoney(composicao?.valorFinal ?? null)}</span>
              </div>
              {ehGestor && (<>
              {composicao?.totalMotorista != null && (
                <div className="flex justify-between text-[11px] text-[color:var(--rbr-muted)] pt-1">
                  <span>
                    Total a pagar ao motorista (frete{composicao.adicionaisMotorista > 0 ? ' + adicionais dele' : ''})
                  </span>
                  <span className="tabular-nums font-semibold">{formatMoney(composicao.totalMotorista)}</span>
                </div>
              )}
              <div className="flex items-center gap-2 flex-wrap pt-1">
                <span className="text-[11px] font-semibold text-[color:var(--rbr-navy-dark)]">Lucro líquido (sobre o valor final):</span>
                <span
                  className="text-[11px] font-bold uppercase tracking-wide px-2.5 py-1 rounded-full"
                  style={{ background: margem.bg, color: margem.color }}
                >
                  {margem.label}
                </span>
                <span className="text-[11px] text-[color:var(--rbr-muted)]">
                  piso {(margemMin * 100).toFixed(0)}% de lucro líquido · o padrão de {formatPct(lucroPadrao, 0)} sobre o custo dá {((lucroPadrao / (1 + lucroPadrao)) * 100).toFixed(1).replace('.', ',')}% (abaixo do piso a gravação continua
                  permitida, mas fica registrada no log de auditoria)
                </span>
              </div>
              </>)}
              {!ehGestor && (
                <div className="flex items-center gap-2 flex-wrap pt-1">
                  <span className="text-[11px] font-semibold text-[color:var(--rbr-navy-dark)]">Qualidade do preço:</span>
                  <span className="text-[11px] font-bold uppercase tracking-wide px-2.5 py-1 rounded-full" style={{ background: qualidadeBadge(composicao?.margem ?? null).bg, color: qualidadeBadge(composicao?.margem ?? null).color }}>
                    {qualidadeBadge(composicao?.margem ?? null).label}
                  </span>
                </div>
              )}
            </div>
          </div>
          )}

          {/* Custos adicionais — não está no preview aprovado, então fica na aba avançada. Abre
              sozinho se já tiver custo lançado, sugestão ou obrigatório pendente. */}
          {abaCotacao === 'avancada' && ehGestor && (
            <div className="rounded-xl border p-3.5 flex flex-col gap-2.5" style={{ borderColor: 'var(--rbr-border)' }}>
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="text-[11px] font-bold uppercase tracking-wide text-[color:var(--rbr-muted)]">
                  Custos adicionais {carregandoItens && '· carregando…'}
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={tipoParaAdicionar}
                    onChange={(e) => adicionarItem(e.target.value)}
                    className="border rounded-lg px-2.5 py-1.5 text-xs outline-none"
                    style={{ borderColor: 'var(--rbr-border)' }}
                  >
                    <option value="">+ Adicionar custo…</option>
                    {tiposAtivos.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nome}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {sugestoes.length > 0 && (
                <div className="rounded-lg px-3 py-2.5 flex flex-col gap-2" style={{ background: 'var(--rbr-warning-bg)' }}>
                  <div className="text-xs font-semibold text-[color:var(--rbr-navy-dark)]">
                    Sugerido por causa de {Array.from(new Set(sugestoes.flatMap((x) => x.motivos))).map((m) => SINAL_LABEL[m] ?? m).join(', ')}:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {sugestoes.map(({ tipo }) => (
                      <button
                        key={tipo.id}
                        type="button"
                        onClick={() => adicionarItem(tipo.id)}
                        className="text-[11px] font-bold px-2.5 py-1 rounded-full border bg-white"
                        style={{ borderColor: 'var(--rbr-navy)', color: 'var(--rbr-navy)' }}
                      >
                        + {tipo.nome}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {obrigatoriosFaltando.length > 0 && (
                <div className="text-xs rounded-lg px-3 py-2 flex items-center gap-2 flex-wrap" style={{ background: '#FBE9E9', color: 'var(--rbr-danger)' }}>
                  Obrigatório em toda carga: {obrigatoriosFaltando.map((t) => t.nome).join(', ')}.
                  {obrigatoriosFaltando.map((t) => (
                    <button key={t.id} type="button" onClick={() => adicionarItem(t.id)} className="underline font-semibold">
                      adicionar {t.nome}
                    </button>
                  ))}
                </div>
              )}

              {itensObrigatorios.length > 0 && (
                <div className="flex flex-col gap-1 text-[11px]">
                  {itensObrigatorios.map((i) => {
                    const tipo = tipoPorId.get(i.tipo_id)
                    const valor = valorItem(i, numOrNull(form.valor_nf) ?? 0)
                    return (
                      <div key={i.key} className="flex items-center justify-between gap-2 text-[color:var(--rbr-muted)]">
                        <span>
                          {tipo?.nome ?? 'Custo'} <span className="font-semibold">(obrigatório em toda carga)</span>
                        </span>
                        <span className="tabular-nums font-semibold">{formatMoney(valor)}</span>
                      </div>
                    )
                  })}
                </div>
              )}

              {itensOpcionais.length === 0 && !carregandoItens && (
                <div className="text-[11px] text-[color:var(--rbr-muted)]">Nenhum custo adicional opcional nesta cotação.</div>
              )}

              {itensOpcionais.map((i) => {
                const tipo = tipoPorId.get(i.tipo_id)
                const rotulo = FORMA_LABEL[i.forma_calculo]
                const valor = valorItem(i, numOrNull(form.valor_nf) ?? 0)
                const semValor = numOrNull(i.valor_unitario) == null
                return (
                  <div key={i.key} className="rounded-lg border p-2.5 flex flex-col gap-2" style={{ borderColor: 'var(--rbr-border)' }}>
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="text-xs font-bold text-[color:var(--rbr-navy-dark)] flex items-center gap-2">
                        {tipo?.nome ?? 'Custo'}
                        {tipo?.obrigatorio && (
                          <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded" style={{ background: 'var(--rbr-muted-bg)' }}>
                            obrigatório
                          </span>
                        )}
                        <span className="text-[10px] font-semibold text-[color:var(--rbr-muted)]">→ {RECEBEDOR_LABEL[i.recebedor]}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-bold tabular-nums">{formatMoney(valor)}</span>
                        <button
                          type="button"
                          onClick={() => removerItem(i.key)}
                          disabled={tipo?.obrigatorio === true && itens.filter((x) => x.tipo_id === i.tipo_id).length === 1}
                          className="text-[11px] font-semibold underline disabled:opacity-40 disabled:no-underline"
                          style={{ color: 'var(--rbr-danger)' }}
                          title={tipo?.obrigatorio ? 'Custo obrigatório em toda carga' : undefined}
                        >
                          remover
                        </button>
                      </div>
                    </div>
                    {tipo?.descricao && <div className="text-[11px] text-[color:var(--rbr-muted)]">{tipo.descricao}</div>}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                      <div>
                        <label className={labelClass}>Cálculo</label>
                        <select
                          value={i.forma_calculo}
                          onChange={(e) => editarItem(i.key, 'forma_calculo', e.target.value)}
                          className={inputClass}
                          style={inputStyle}
                        >
                          <option value="fixo">Valor fixo</option>
                          <option value="por_km">Por km</option>
                          <option value="por_dia">Por dia</option>
                          <option value="por_unidade">Por unidade</option>
                          <option value="pct_valor_nf">% do valor da NF</option>
                        </select>
                      </div>
                      <div>
                        <label className={labelClass}>{rotulo.unidade}</label>
                        <input
                          inputMode="decimal"
                          value={i.valor_unitario}
                          onChange={(e) => editarItem(i.key, 'valor_unitario', e.target.value)}
                          className={inputClass}
                          style={{ ...inputStyle, borderColor: semValor ? 'var(--rbr-gold)' : 'var(--rbr-border)' }}
                          placeholder={semValor ? 'informar' : undefined}
                        />
                      </div>
                      {i.forma_calculo !== 'pct_valor_nf' ? (
                        <div>
                          <label className={labelClass}>{rotulo.qtd}</label>
                          <input
                            inputMode="decimal"
                            value={i.quantidade}
                            onChange={(e) => editarItem(i.key, 'quantidade', e.target.value)}
                            className={inputClass}
                            style={inputStyle}
                          />
                          {i.forma_calculo === 'por_km' && numOrNull(form.distancia_km) != null && numOrNull(i.quantidade) !== numOrNull(form.distancia_km) && (
                            <button
                              type="button"
                              onClick={() => editarItem(i.key, 'quantidade', form.distancia_km)}
                              className="text-[11px] underline font-semibold mt-1"
                            >
                              usar distância da rota ({form.distancia_km} km)
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="flex items-end text-[11px] text-[color:var(--rbr-muted)] pb-2">
                          sobre {formatMoney(numOrNull(form.valor_nf))}
                        </div>
                      )}
                      <div>
                        <label className={labelClass}>Quem recebe</label>
                        <select
                          value={i.recebedor}
                          onChange={(e) => editarItem(i.key, 'recebedor', e.target.value)}
                          className={inputClass}
                          style={inputStyle}
                        >
                          {(Object.keys(RECEBEDOR_LABEL) as Recebedor[]).map((r) => (
                            <option key={r} value={r}>
                              {RECEBEDOR_LABEL[r]}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {i.recebedor === 'fornecedor' && (
                        <select
                          value={i.fornecedor_id}
                          onChange={(e) => editarItem(i.key, 'fornecedor_id', e.target.value)}
                          className={inputClass}
                          style={inputStyle}
                        >
                          <option value="">Fornecedor (opcional — pode definir depois)</option>
                          {fornecedores.map((fo) => (
                            <option key={fo.id} value={fo.id}>
                              {fo.nome ?? fo.razao_social ?? fo.id}
                            </option>
                          ))}
                        </select>
                      )}
                      <input
                        placeholder="Observação (opcional)"
                        value={i.descricao}
                        onChange={(e) => editarItem(i.key, 'descricao', e.target.value)}
                        className={inputClass}
                        style={inputStyle}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {/* Recebimento do cliente / condições de pagamento e ajuste de alíquota de imposto —
              não aparecem no preview aprovado, então ficam só na aba avançada. */}
          {abaCotacao === 'avancada' && ehGestor && (
          <div className="rounded-xl p-3.5 flex flex-col gap-3 border" style={{ borderColor: 'var(--rbr-border)' }}>
            <div className="text-sm font-bold text-[color:var(--rbr-navy-dark)]">Imposto — ajustar alíquota</div>
            <div className="relative" style={{ maxWidth: 160 }}>
              <input
                inputMode="decimal"
                placeholder="ex.: 6"
                value={form.aliquota_imposto_pct}
                onChange={(e) => setForm((f) => (f ? { ...f, aliquota_imposto_pct: e.target.value } : f))}
                className={inputClass}
                style={{ ...inputStyle, paddingRight: 24 }}
              />
              <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-[color:var(--rbr-muted)]">%</span>
            </div>
            <div className="text-[11px] -mt-1 text-[color:var(--rbr-muted)]">
              Calculado sobre o valor final (já entra na conta, não precisa estimar em R$).
              {!form.aliquota_imposto_pct.trim() && ' Sem alíquota, o imposto fica em R$ 0.'}
            </div>
          </div>
          )}

          {abaCotacao === 'avancada' && (
          <div className="rounded-xl p-3.5 flex flex-col gap-3 border" style={{ borderColor: 'var(--rbr-border)' }}>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="text-sm font-bold text-[color:var(--rbr-navy-dark)]">Recebimento do cliente</div>
              <div className="flex gap-1.5">
                {(
                  [
                    ['regra', 'Regra cadastrada'],
                    ['personalizado', 'Prazo desta negociação'],
                  ] as const
                ).map(([k, l]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() =>
                      setForm((f) =>
                        f
                          ? {
                              ...f,
                              prazo_modo: k,
                              prazo_personalizado:
                                k === 'personalizado' && !f.prazo_personalizado
                                  ? (() => {
                                      const c = condicoesPrazo.find((x) => x.id === f.condicao_prazo_id)
                                      return c ? regraDeCondicao(c) : { base: 'entrega', modo: 'dias' as const, parcelas: [{ dias: 30, percentual: 100 }], ajustar_dia_util: true }
                                    })()
                                  : f.prazo_personalizado,
                            }
                          : f,
                      )
                    }
                    className="text-[11px] font-bold px-2.5 py-1 rounded-full border"
                    style={{
                      borderColor: form.prazo_modo === k ? 'var(--rbr-navy)' : 'var(--rbr-border)',
                      background: form.prazo_modo === k ? 'var(--rbr-navy)' : '#fff',
                      color: form.prazo_modo === k ? '#fff' : 'var(--rbr-navy-dark)',
                    }}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {form.prazo_modo === 'regra' && (
                <div className="md:col-span-2">
                  <label className={labelClass}>Condição de pagamento</label>
                  <select
                    value={form.condicao_prazo_id}
                    onChange={(e) => setForm((f) => (f ? { ...f, condicao_prazo_id: e.target.value } : f))}
                    className={inputClass}
                    style={{ ...inputStyle, background: '#fff' }}
                  >
                    <option value="">Padrão ({condicoesPrazo.find((c) => c.padrao_receber)?.nome ?? '30 dias após a entrega'})</option>
                    {condicoesPrazo.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className={form.prazo_modo === 'regra' ? '' : 'md:col-span-3 md:max-w-xs'}>
                <label className={labelClass}>Forma de recebimento</label>
                <select
                  value={form.forma_recebimento}
                  onChange={(e) => setForm((f) => (f ? { ...f, forma_recebimento: e.target.value } : f))}
                  className={inputClass}
                  style={{ ...inputStyle, background: '#fff' }}
                >
                  {['boleto', 'pix', 'transferencia', 'dinheiro', 'cartao', 'outro'].map((k) => (
                    <option key={k} value={k}>
                      {FORMA_PAGTO_LABEL[k]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="md:max-w-[160px]">
                <label className={labelClass}>Validade da proposta (dias)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={form.validade_dias}
                  onChange={(e) => setForm((f) => (f ? { ...f, validade_dias: e.target.value.replace(/[^\d]/g, '') } : f))}
                  className={inputClass}
                  style={{ ...inputStyle, background: '#fff' }}
                  placeholder="5"
                />
              </div>
              <div className="md:col-span-2 flex items-end">
                <span className="text-[11px] text-[color:var(--rbr-muted)] pb-2">
                  Depois desse prazo a proposta é considerada expirada. Vale a partir da data de emissão do PDF.
                </span>
              </div>
            </div>
            {form.prazo_modo === 'personalizado' && form.prazo_personalizado && (
              <EditorParcelas regra={form.prazo_personalizado} onChange={(r) => setForm((f) => (f ? { ...f, prazo_personalizado: r } : f))} />
            )}
            {(() => {
              const regra =
                form.prazo_modo === 'personalizado'
                  ? form.prazo_personalizado
                  : (() => {
                      const c = condicoesPrazo.find((x) => x.id === form.condicao_prazo_id) ?? condicoesPrazo.find((x) => x.padrao_receber)
                      return c ? regraDeCondicao(c) : null
                    })()
              if (!regra) return null
              const total = composicao?.valorFinal ?? null
              return (
                <>
                  <div className="text-[11px] text-[color:var(--rbr-navy-dark)]">{descreverRegra(regra)}</div>
                  {total != null && total > 0 && (
                    <PreviaRegra
                      regra={regra}
                      feriados={feriados}
                      total={total}
                      texto="Previsão se for aprovada hoje (coleta em 2 dias, entrega em 4) — o sistema recalcula com as datas reais da operação:"
                    />
                  )}
                </>
              )
            })()}
          </div>
          )}

          {/* Ações */}
          <div data-acoes className="flex items-center gap-2 flex-wrap py-3 lg:sticky lg:-bottom-6 z-10 border-t" style={{ background: 'var(--rbr-canvas)', borderColor: 'var(--rbr-border)' }}>
            <button
              onClick={salvar}
              disabled={saving}
              className="text-sm font-bold px-4 py-2 rounded-xl disabled:opacity-60"
              style={{ background: 'var(--rbr-navy)', color: '#fff' }}
            >
              {saving ? 'Salvando…' : editingId ? 'Salvar alterações' : 'Criar cotação'}
            </button>

            {editingId && (editingStatus === 'rascunho' || editingStatus === 'enviada') && (
              <button
                onClick={abrirConfirmacaoConversao}
                disabled={saving}
                className="text-sm font-bold px-4 py-2 rounded-xl disabled:opacity-60"
                style={{ background: 'var(--rbr-positive)', color: '#fff' }}
              >
                Enviar para a Operação
              </button>
            )}

            {editingId && editingStatus === 'perdida' && (
              <button
                onClick={reabrir}
                disabled={saving}
                className="text-sm font-bold px-4 py-2 rounded-xl border disabled:opacity-60"
                style={{ borderColor: 'var(--rbr-navy)', color: 'var(--rbr-navy)' }}
              >
                Reabrir cotação
              </button>
            )}

            {editingStatus === 'convertida' && (
              <Link
                to="/operacoes"
                className="text-sm font-bold px-4 py-2 rounded-xl border"
                style={{ borderColor: 'var(--rbr-navy)', color: 'var(--rbr-navy)' }}
              >
                Ver operações
              </Link>
            )}
          </div>

          {editingId && editingStatus !== 'convertida' && (
          <div className="flex items-center gap-2 flex-wrap">
            {editingId && (editingStatus === 'rascunho' || editingStatus === 'enviada') && (
              <button
                onClick={() => setShowPerda((v) => !v)}
                disabled={saving}
                className="text-sm font-bold px-4 py-2 rounded-xl border disabled:opacity-60"
                style={{ borderColor: 'var(--rbr-danger)', color: 'var(--rbr-danger)' }}
              >
                {showPerda ? 'Cancelar' : 'Marcar como perdida'}
              </button>
            )}

              <button
                onClick={apagarCotacao}
                disabled={saving}
                className="text-sm font-bold px-4 py-2 rounded-xl disabled:opacity-60"
                style={{ color: 'var(--rbr-danger)' }}
              >
                Apagar cotação
              </button>
          </div>
          )}

          {showPerda && (editingStatus === 'rascunho' || editingStatus === 'enviada') && (
            <div className="rounded-xl p-3.5 flex flex-col gap-2.5" style={{ background: '#FBE9E9' }}>
              <div className="text-xs font-bold" style={{ color: 'var(--rbr-danger)' }}>
                Por que a cotação foi perdida?
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <select
                  value={motivoPerda}
                  onChange={(e) => setMotivoPerda(e.target.value)}
                  className={inputClass}
                  style={{ ...inputStyle, background: '#fff' }}
                >
                  <option value="">Motivo *</option>
                  {Object.entries(MOTIVO_PERDA_LABEL).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
                <input
                  placeholder="Detalhe (opcional) — ex.: concorrente cobrou R$ 7.900"
                  value={detalhePerda}
                  onChange={(e) => setDetalhePerda(e.target.value)}
                  className={inputClass}
                  style={{ ...inputStyle, background: '#fff' }}
                />
              </div>
              <button
                onClick={marcarPerdida}
                disabled={saving}
                className="self-start text-xs font-bold px-3.5 py-2 rounded-lg disabled:opacity-60"
                style={{ background: 'var(--rbr-danger)', color: '#fff' }}
              >
                Confirmar perda
              </button>
            </div>
          )}
          {editingId && (
            <label className="flex items-center gap-2 text-[12px]" style={{ color: 'var(--rbr-muted)' }}>
              <input
                type="checkbox"
                checked={editingTeste}
                disabled={trocandoTeste}
                onChange={(e) => void alternarModoTeste(e.target.checked)}
              />
              Operação de teste (só gestor RBR; não muda depois de emitir documento fiscal)
            </label>
          )}
            </div>
          </div>
        </PainelSobreposto>
      )}

      {loading && <div className="text-sm text-[color:var(--rbr-muted)] py-6 text-center">Carregando…</div>}

      {!loading && (
        <div className="flex gap-1.5 flex-wrap items-center" role="group" aria-label="Situação">
          {FILTROS.map((f) => {
            const on = filtro === f.value
            const n = (cotacoes ?? []).filter((c) => (f.value === 'todas' || c.status === f.value) && (mostrarTestes || !c.eh_teste)).length
            return <button key={f.value} type="button" aria-pressed={on} onClick={() => setFiltro(f.value)} className="rounded-full px-3 py-1.5 text-[13px] font-semibold border" style={on ? { background: 'var(--ac-suave)', borderColor: 'var(--ac)', color: 'var(--ac-texto)' } : { background: '#fff', borderColor: 'var(--linha)', color: 'var(--tinta)' }}>{f.label} <span className="font-normal" style={{ color: 'var(--mudo)' }}>{n}</span></button>
          })}
        </div>
      )}
      {!loading && (
        <section className="bg-white rounded-[14px] border overflow-hidden" style={{ borderColor: 'var(--linha)' }} aria-label="Lista de cotações">
          {lista.length === 0 && <p className="p-6 text-center text-[14px]" style={{ color: 'var(--mudo)' }}>{busca ? `Nada encontrado para "${busca}".` : 'Nenhuma cotação aqui.'}{busca && filtro !== 'todas' && <> <button type="button" onClick={() => setFiltro('todas')} className="underline" style={{ color: 'var(--ac-texto)' }}>Buscar em todas</button></>}</p>}
          <ul>{lista.map((c, k) => <li key={c.id} style={{ borderTop: k ? '1px solid var(--linha)' : undefined }}><LinhaCotacao c={c} cliente={nomeDoCliente(c)} gestor={ehGestor} margemMin={margemMin} onAbrir={() => abrirEdicao(c)} /></li>)}</ul>
        </section>
      )}
      {!loading && <label className="flex items-center gap-1.5 text-[12px] self-start" style={{ color: 'var(--mudo)' }}><input type="checkbox" checked={mostrarTestes} onChange={(e) => setMostrarTestes(e.target.checked)} /> Mostrar cotações de teste</label>}

      {proposta && editingId && (
        <JanelaProposta titulo="Enviar proposta por e-mail" p={proposta} aviso={(m) => mostrarToast(m)} onFechar={() => setProposta(null)}
          onEnviado={() => { setProposta(null); if (editingStatus === 'rascunho') void enviar('Proposta enviada por e-mail. A resposta chega em Conversas.'); else setSuccessMsg('Proposta enviada de novo. A resposta chega em Conversas.') }} />
      )}
      {confirmarConv && form && (
        <ConfirmarConversaoModal
          resumo={resumoConversao()}
          tipo={tipoEfetivo}
          qtdVeiculos={qtdVeiculos}
          cargasTotal={cargasTotalForm}
          mostrarMargem={ehGestor}
          checklist={(() => {
            const c = (cotacoes ?? []).find((x) => x.id === editingId)
            return [
              { rotulo: 'Prazo de entrega', obrigatorio: true, ok: !!c?.prazo_entrega },
              { rotulo: 'NF-e (XML)', obrigatorio: true, ok: !!c?.nf_chave_acesso },
            ]
          })()}
          onConfirmar={converter}
          onFechar={() => {
            setConfirmarConv(false)
            if (ganharDaUrl && voltaAoQuadro) navigate('/quadros?q=comercial')
          }}
        />
      )}
      {programarAberto && editingId && (
        <ProgramarOperacoesModal
          cotacaoId={editingId}
          onFechar={() => setProgramarAberto(false)}
          onMudou={() => {
            void recarregarConversao(editingId)
            void load()
          }}
        />
      )}
      {modalCancel && (
        <CancelarCotacaoModal modo={modalCancel} onConfirmar={confirmarCancelamento} onFechar={() => setModalCancel(null)} />
      )}
    </div>
  )
}
