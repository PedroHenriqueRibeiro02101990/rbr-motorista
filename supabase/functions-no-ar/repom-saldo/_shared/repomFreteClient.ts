// Repom Frete (guia 3.0, cliente 9520): adaptador único, no mesmo padrão do efreteClient / nspedagioClient / repomVprClient.
// Especificação: docs/repom/ESPECIFICACAO-FRETE.md; dúvidas: docs/repom/DUVIDAS-PARA-REPOM.md (cada TODO abaixo cita a dúvida).
// Sem dependências do Deno e SEM gravar em banco (testes em repomFreteClient.test.ts, tudo com mock; nenhuma chamada real à Repom).
// NÃO está ligado a nada e NÃO substitui nem altera o efreteClient: a Repom entra como fornecedor selecionável.
// Segredos entram por `config` (Vault, lidos por quem chama) e nunca são logados nem devolvidos. Token cacheado; em 401 renova UMA vez e repete UMA vez.
// A EMISSÃO do contrato é assíncrona (devolve OperationKey) e NUNCA é repetida depois de timeout/5xx: o resultado vem com `incerto: true`.
// O que o guia deixa ambíguo ou sem detalhe é NAO IMPLEMENTADO (rejeita com RepomFreteNaoImplementado) e está em DUVIDAS-PARA-REPOM.md.
import type { Fetch } from './repomClient.ts'

export interface CredenciaisRepomFrete {
  user: string // código do cliente na Repom (9520)
  version?: string // "Version": a Repom NAO citou este campo (D-F02); so e enviado se vier preenchido (REPOM_FRETE_VERSION)
  password: string
  partner: string // CNPJ do cliente cadastrado na Repom
}

export interface ConfigRepomFrete {
  ambiente: 'qa' | 'prd'
  credenciais: CredenciaisRepomFrete
  /** URL do token do 9520. O guia não informa (D-F01): sem ela o cliente responde "não configurado". Segredo REPOM_FRETE_URL_TOKEN. */
  urlToken?: string
  /** URL base da API Frete. QA tem padrão (a do guia); PRD NÃO consta no guia e precisa ser informada (REPOM_FRETE_URL_BASE). */
  urlBase?: string
  urlRelatorio?: string
  /** Login financeiro SEPARADO, só para o Relatório (saldo e extrato). Opcional: o Relatório deu 401 com o token do Frete (RODADA-QA-2026-11-24).
   *  Se vier `token`, é usado direto como Bearer; senão faz login com usuario/senha (+ partner do Frete) na mesma URL de token. */
  financeiro?: { user: string; password: string; token?: string }
  limiteMs?: number
  /** Formato do corpo do login (REPOM_FRETE_TOKEN_FORMATO). Padrão "form" (OAuth: grant_type=password). */
  tokenFormato?: FormatoToken
}

export type FormatoToken = 'form' | 'form_pascal' | 'json'
export const FORMATOS_TOKEN: FormatoToken[] = ['form', 'form_pascal', 'json']
export const lerFormatoToken = (v: unknown): FormatoToken => {
  const x = String(v ?? '').trim().toLowerCase()
  return (FORMATOS_TOKEN as string[]).includes(x) ? (x as FormatoToken) : 'form'
}

/** Resultado de UMA tentativa de login. Nunca carrega token, senha nem corpo bruto de sucesso. */
export interface TentativaToken {
  formato: FormatoToken
  http_status: number
  chaves_da_resposta: string[]
  erro_curto: string | null
  ok: boolean
}

/** Corpo e content-type do login por formato. Version só entra se preenchida. */
export function montarCorpoToken(formato: FormatoToken, c: CredenciaisRepomFrete): { contentType: string; corpo: string } {
  const version: Record<string, string> = c.version?.trim() ? { Version: c.version.trim() } : {}
  if (formato === 'json') return { contentType: 'application/json', corpo: JSON.stringify({ grant_type: 'password', User: c.user, Password: c.password, Partner: c.partner, ...version }) }
  const campos: Record<string, string> = formato === 'form' ? { grant_type: 'password', username: c.user, password: c.password, partner: c.partner } : { grant_type: 'password', User: c.user, Password: c.password, Partner: c.partner }
  return { contentType: 'application/x-www-form-urlencoded', corpo: new URLSearchParams({ ...campos, ...version }).toString() }
}

/** Lê o token aceitando access_token, token, Token ou accessToken; e a validade (segundos) se vier. */
export function lerTokenResposta(bruto: unknown): { valor: string; expiraEmSeg: number | null } | null {
  if (!bruto || typeof bruto !== 'object') return null
  const o = bruto as Record<string, unknown>
  const valor = [o.access_token, o.token, o.Token, o.accessToken].find((v) => typeof v === 'string' && v.trim())
  if (typeof valor !== 'string') return null
  const exp = Number(o.expires_in ?? o.expiresIn ?? o.ExpiresIn)
  return { valor: valor.trim(), expiraEmSeg: Number.isFinite(exp) && exp > 0 ? exp : null }
}

/** Mensagem curta (máx. 200) do erro de login. Só lê error/error_description/Message e apaga qualquer credencial que a Repom ecoe. */
export function erroCurtoToken(bruto: unknown, status: number, c: CredenciaisRepomFrete): string {
  const o = bruto && typeof bruto === 'object' && !Array.isArray(bruto) ? (bruto as Record<string, unknown>) : {}
  let m = [o.error, o.error_description, o.Message, o.message].filter((v) => typeof v === 'string' && v).join(': ') || mensagemHttpFrete(status)
  for (const seg of [c.user, c.password, c.partner, c.version]) if (seg && seg.length >= 3) m = m.split(seg).join('***')
  return m.slice(0, 200)
}

export const URL_BASE_QA = 'https://qa.repom.com.br/Repom.Frete.WebAPI'

/** true se a URL é de um host da Repom que NÃO é o de QA (ex.: www.repom.com.br). URL inválida também conta como proibida em QA. */
export function urlProibidaEmQa(url: string): boolean {
  try {
    const h = new URL(url).hostname.toLowerCase()
    if (h === 'qa.repom.com.br') return false
    return h === 'repom.com.br' || h.endsWith('.repom.com.br')
  } catch {
    return true
  }
}

export class RepomFreteNaoImplementado extends Error {
  readonly codigo = 'NAO_IMPLEMENTADO'
  constructor(metodo: string, duvida: string) {
    super(`Repom Frete (${metodo}): não implementado — aguardando resposta da Repom (${duvida})`)
    this.name = 'RepomFreteNaoImplementado'
  }
}

export type ResultadoFrete<T> =
  | { ok: true; http: number; dados: T; bruto: unknown }
  | { ok: false; http: number; erro: string; codigoErro?: string | null; incerto?: boolean; /** corpo do erro (sanitizado) quando o leitor lerErroFrete NÃO reconheceu o formato */ corpoErro?: string; bruto: unknown }

// ---------- regras puras ----------

const so = (v: unknown) => String(v ?? '').replace(/\D/g, '')
const seg = (v: string | number) => encodeURIComponent(String(v).trim())
const num = (v: unknown): number | null => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v))

/** Lê a mensagem de erro do Repom Frete: {Errors:[{Message,ErrorCode}]}, [{Message,ErrorCode}] ou {Message}. */
export function lerErroFrete(bruto: unknown): { mensagem: string; codigo: string | null } | null {
  const lista = (l: unknown[]) => {
    const itens = l.filter((x) => x && typeof x === 'object') as Record<string, unknown>[]
    const msgs = itens.map((e) => String(e.Message ?? e.message ?? '')).filter(Boolean)
    return msgs.length ? { mensagem: msgs.join('; '), codigo: itens[0]?.ErrorCode != null ? String(itens[0].ErrorCode) : null } : null
  }
  if (Array.isArray(bruto)) return lista(bruto)
  if (!bruto || typeof bruto !== 'object') return null
  const o = bruto as Record<string, unknown>
  if (Array.isArray(o.Errors) && o.Errors.length) return lista(o.Errors)
  if (Array.isArray(o.errors) && o.errors.length) return lista(o.errors)
  const r = o.Response as Record<string, unknown> | undefined
  const sc = Number(r?.StatusCode ?? o.StatusCode)
  const msg = typeof o.Message === 'string' ? o.Message : typeof r?.Message === 'string' ? r.Message : null // QA devolve {Response:{StatusCode:404,Message:"Route not found"}}
  if (sc >= 400 && msg) return { mensagem: msg, codigo: null }
  return null
}

const CAMPO_SENSIVEL = /(senha|password|secret|token|authorization|login|client_?id|partner|cnpj|cpf|nationalid|documento|e-?mail)/i
/** Corpo de erro da Repom guardável: sem credenciais, sem campos de documento/token, sem sequências longas de dígitos (CPF/CNPJ/chaves), máx. 800 caracteres. null se não houver corpo. */
export function corpoErroSeguro(bruto: unknown, segredos: (string | undefined)[] = []): string | null {
  if (bruto == null || bruto === '') return null
  const limpa = (x: unknown, n: number): unknown => {
    if (n > 6 || x == null || typeof x !== 'object') return x
    if (Array.isArray(x)) return x.slice(0, 20).map((y) => limpa(y, n + 1))
    return Object.fromEntries(Object.entries(x as Record<string, unknown>).map(([k, v]) => [k, CAMPO_SENSIVEL.test(k) ? '[oculto]' : limpa(v, n + 1)]))
  }
  let t = typeof bruto === 'string' ? bruto : (JSON.stringify(limpa(bruto, 0)) ?? '')
  for (const sg of segredos) if (sg && sg.length >= 3) t = t.split(sg).join('***')
  t = t.replace(/\d{11,}/g, '[numero]').replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer ***').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]')
  return t.slice(0, 800) || null
}

export function mensagemHttpFrete(status: number): string {
  if (status === 401 || status === 403) return 'A Repom recusou o acesso. Confira as credenciais.'
  if (status === 404) return 'A Repom não encontrou o registro consultado.'
  if (status === 429) return 'Muitas consultas à Repom. Tente de novo em instantes.'
  if (status >= 500) return 'A Repom está indisponível agora.'
  return `A Repom não aceitou o pedido (HTTP ${status}).`
}

export type TipoDocumentoFrete = 'CTE' | 'NFe' | 'NFSe' | 'CRT' | 'OCC' | 'Romaneio' | 'MDFe'
export type LocalEntrega = 'Branch' | 'GasStation' | 'DigitalPayment' | 'Hired'
export const TIPOS_DOCUMENTO: TipoDocumentoFrete[] = ['CTE', 'NFe', 'NFSe', 'CRT', 'OCC', 'Romaneio', 'MDFe']

/** O Swagger do Shipping exige o nó VPR, mas o Frete (9520) NUNCA emite vale-pedágio: o vale é só da conta 9501 (repom-vpo). Valor fixo e neutro, sem entrada do chamador. */
export const NO_VPR_FRETE = Object.freeze({ Issue: false, VPROneWay: true, VPRSuspendedAxleNumber: 0, VPRReturnSuspendedAxleNumber: 0 })

export interface PedidoContratoFrete {
  identifier: string // código único do contrato no cliente (nossa chave de idempotência)
  hiredNationalId: string
  operationIdentifier: string
  cardNumber: number // 0 = viagem digital (conta digital)
  routeTraceCode: number // BrazilianRouteTraceCode (percurso)
  routeRouteCode: number // BrazilianRouteRouteCode (roteiro)
  issueDate: string // ISO
  totalFreightValue: number
  totalLoadWeight: number
  totalLoadValue: number
  advanceMoneyValue: number
  branchCode: string
  ncm: string
  anttCodeType: number // 1..8 (tipos de carga ANTT)
  ibgeOrigem?: string
  ibgeDestino?: string
  cepOrigem?: string
  cepDestino?: string
  distanciaKm?: number
  entrega: { esperadaEm: string; tipoLocal: LocalEntrega }
  motoristas: { cpf: string; principal: boolean }[]
  documentos: { tipo: TipoDocumentoFrete; serie: string; numero: string; chave?: string; branchCode: string }[]
  placas: string[]
  ajustes?: { identificador: string; valor: number }[]
  destinatario: { documento: string; nome: string; tipo: 'Person' | 'Company' }
  impostos?: { tipo: 'IRRF' | 'SEST' | 'SENAT' | 'INSS'; valor: number }[] // obrigatório se o cliente calcula os impostos (D-F07)
  combustivel?: { cartao: string; valor: number } // adiantamento flexível
  ciotTacAgregado?: { contratoExistenteId: number } // 0 na primeira viagem
  /** MinimumFreightCost: SEMPRE objeto com as 4 chaves (Swagger v3: VeichleComposition é boolean = veículo agregado). */
  pisoFrete?: { distanceTravel: number; emptyReturn: boolean; highPerformanceTransport: boolean; veichleComposition: boolean }
}

/** Valida o que o guia (seção 8) marca como obrigatório. Devolve a primeira mensagem ou null. */
export function validarContratoFrete(p: PedidoContratoFrete): string | null {
  if (!p.identifier?.trim()) return 'Informe o identificador do contrato.'
  if (![11, 14].includes(so(p.hiredNationalId).length)) return 'Documento do contratado inválido.'
  if (!p.operationIdentifier?.trim()) return 'Informe a operação.'
  if (!Number.isFinite(p.cardNumber) || p.cardNumber < 0) return 'Cartão inválido (use 0 para viagem digital).'
  if (!Number.isFinite(p.routeTraceCode) || !Number.isFinite(p.routeRouteCode) || p.routeRouteCode <= 0) return 'Informe o roteiro e o percurso cadastrados na Repom.'
  if (Number.isNaN(new Date(p.issueDate).getTime())) return 'Data de emissão inválida.'
  for (const [k, v] of [['frete', p.totalFreightValue], ['peso', p.totalLoadWeight], ['valor da carga', p.totalLoadValue], ['adiantamento', p.advanceMoneyValue]] as const) if (!Number.isFinite(v) || v < 0) return `Valor de ${k} inválido.`
  if (p.totalFreightValue <= 0) return 'O valor do frete precisa ser maior que zero.'
  if (!p.branchCode?.trim()) return 'Informe o código da filial.'
  if (!so(p.ncm)) return 'Informe o NCM da carga.'
  if (!Number.isInteger(p.anttCodeType) || p.anttCodeType < 1) return 'Informe o tipo de carga da ANTT.'
  if (Number.isNaN(new Date(p.entrega?.esperadaEm).getTime())) return 'Informe a data prevista de entrega.'
  if (!p.motoristas?.length || p.motoristas.filter((m) => m.principal).length !== 1) return 'Informe um motorista principal.'
  if (p.motoristas.some((m) => so(m.cpf).length !== 11)) return 'CPF de motorista inválido.'
  if (!p.documentos?.length) return 'Informe ao menos um documento (CT-e, NF-e...).'
  for (const d of p.documentos) {
    if (!TIPOS_DOCUMENTO.includes(d.tipo)) return 'Tipo de documento inválido.'
    if (!d.serie?.trim() || !d.numero?.trim() || !d.branchCode?.trim()) return 'Documento sem série, número ou filial.'
    if ((d.tipo === 'CTE' || d.tipo === 'NFe') && so(d.chave).length !== 44) return 'Chave de acesso do documento inválida (44 dígitos).'
  }
  if (!p.placas?.length) return 'Informe a placa do veículo.'
  if (!p.destinatario?.nome?.trim() || ![11, 14].includes(so(p.destinatario.documento).length)) return 'Destinatário inválido.'
  return null
}

/** Corpo do POST /Shipping (um ARRAY de contratos). Nomes exatos do guia. */
export function montarCorpoContrato(p: PedidoContratoFrete) {
  return [
    {
      Identifier: p.identifier.trim(),
      Country: 'Brazil',
      HiredCountry: 'Brazil',
      HiredNationalId: so(p.hiredNationalId),
      OperationIdentifier: p.operationIdentifier.trim(),
      CardNumber: p.cardNumber,
      BrazilianRouteTraceCode: p.routeTraceCode,
      BrazilianRouteRouteCode: p.routeRouteCode,
      IssueDate: new Date(p.issueDate).toISOString(),
      TotalFreightValue: p.totalFreightValue,
      TotalLoadWeight: p.totalLoadWeight,
      TotalLoadValue: p.totalLoadValue,
      AdvanceMoneyValue: p.advanceMoneyValue,
      BranchCode: p.branchCode,
      LoadBrazilianNCM: so(p.ncm),
      LoadBrazilianANTTCodeType: p.anttCodeType,
      ...(p.ibgeOrigem ? { BrazilianIBGECodeSource: p.ibgeOrigem } : {}),
      ...(p.ibgeDestino ? { BrazilianIBGECodeDestination: p.ibgeDestino } : {}),
      ...(p.cepOrigem ? { BrazilianCEPSource: so(p.cepOrigem) } : {}),
      ...(p.cepDestino ? { BrazilianCEPDestination: so(p.cepDestino) } : {}),
      ...(p.distanciaKm != null ? { TravelledDistance: p.distanciaKm } : {}),
      VPR: { ...NO_VPR_FRETE },
      ShippingPayment: { ExpectedDeliveryDate: new Date(p.entrega.esperadaEm).toISOString(), ExpectedDeliveryLocationType: p.entrega.tipoLocal },
      Drivers: p.motoristas.map((m) => ({ Country: 'Brazil', NationalId: so(m.cpf), Main: m.principal })),
      Documents: p.documentos.map((d) => ({ BranchCode: d.branchCode, DocumentType: d.tipo, Series: d.serie, Number: d.numero, ...(d.chave ? { EletronicKey: so(d.chave) } : {}) })),
      Vehicles: p.placas.map((pl) => ({ Country: 'Brazil', LicensePlate: pl.replace(/[^A-Za-z0-9]/g, '').toUpperCase() })),
      ...(p.ajustes?.length ? { AccountingAdjustments: p.ajustes.map((a) => ({ Identifier: a.identificador, Value: a.valor })) } : {}),
      ShippingReceiver: { Country: 'Brazil', NationalId: so(p.destinatario.documento), Name: p.destinatario.nome.trim(), ReceiverType: p.destinatario.tipo },
      ...(p.impostos?.length ? { Taxes: p.impostos.map((t) => ({ Type: t.tipo, Value: t.valor })) } : {}),
      ...(p.combustivel ? { ShippingFuel: { FuelCardNumber: p.combustivel.cartao, FuelValue: p.combustivel.valor } } : {}),
      ...(p.ciotTacAgregado ? { CIOTShippingType: 3, ExistingContractId: p.ciotTacAgregado.contratoExistenteId } : {}),
      ...(p.pisoFrete ? { MinimumFreightCost: { DistanceTravel: p.pisoFrete.distanceTravel, EmptyReturn: p.pisoFrete.emptyReturn, HighPerformanceTransport: p.pisoFrete.highPerformanceTransport, VeichleComposition: p.pisoFrete.veichleComposition } } : {}),
    },
  ]
}

export interface StatusProcessamento {
  shippingId: number | null
  identifier: string | null
  status: string | null
  erros: string[]
}
/** "emitido" quando Status = Finished e sem erros; "erro" com erros; senão "processando" (a emissão é assíncrona, D-F09). */
export function situacaoProcessamento(s: StatusProcessamento): 'emitido' | 'erro' | 'processando' {
  if (s.erros.length) return 'erro'
  return String(s.status ?? '').toLowerCase() === 'finished' ? 'emitido' : 'processando'
}

/** Lê RouteCode e TraceCodeRepom da resposta SÍNCRONA da rota automática (Swagger: Status, RouteCode, TraceCodeRepom, ExternalTraceCode, ErrorDescription), em qualquer nível. */
export function lerRotaCriada(bruto: unknown): { routeCode: number; traceCode: number; status: number | null; descricao: string | null } | { erro: string } {
  const achados: Record<string, unknown> = {}
  const rec = (x: unknown, n: number) => {
    if (n > 4 || !x || typeof x !== 'object') return
    if (Array.isArray(x)) { for (const y of x) rec(y, n + 1); return }
    for (const [k, v] of Object.entries(x as Record<string, unknown>)) {
      const lk = k.toLowerCase()
      if (['routecode', 'tracecoderepom', 'status', 'errordescription'].includes(lk) && !(lk in achados)) achados[lk] = v
      else if (v && typeof v === 'object') rec(v, n + 1)
    }
  }
  rec(bruto, 0)
  const rc = Number(achados['routecode'])
  const tc = Number(achados['tracecoderepom'])
  const desc = typeof achados['errordescription'] === 'string' && achados['errordescription'].trim() ? String(achados['errordescription']).trim().slice(0, 300) : null
  if (!Number.isInteger(rc) || rc <= 0 || !Number.isInteger(tc) || tc <= 0) return { erro: desc ?? 'A resposta da rota não trouxe RouteCode e TraceCodeRepom válidos.' }
  const st = Number(achados['status'])
  return { routeCode: rc, traceCode: tc, status: Number.isFinite(st) ? st : null, descricao: desc }
}

export function lerOperationKey(bruto: unknown): string | null {
  const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i
  const m = String((bruto as { Message?: unknown } | null)?.Message ?? '').match(/OperationKey:\s*([0-9a-f-]{36})/i)
  if (m) return m[1]!
  // rodada 2 (24/11/2026): a Repom devolveu 201 sem a chave no formato "Message: OperationKey: <uuid>". Procura a chave em qualquer campo (OperationKey/operationKey/Data/...) e, por último, o 1º UUID do corpo.
  const rec = (x: unknown, n: number): string | null => {
    if (n > 5 || x == null) return null
    if (typeof x === 'string') return /^\s*[0-9a-f-]{36}\s*$/i.test(x) && UUID.test(x) ? x.trim() : null
    if (typeof x !== 'object') return null
    if (Array.isArray(x)) { for (const y of x) { const r = rec(y, n + 1); if (r) return r } return null }
    const o = x as Record<string, unknown>
    for (const k of Object.keys(o)) if (/operation.?key/i.test(k) && typeof o[k] === 'string' && UUID.test(String(o[k]))) return String(o[k]).match(UUID)![0]
    for (const v of Object.values(o)) { const r = rec(v, n + 1); if (r) return r }
    return null
  }
  const achado = rec(bruto, 0)
  if (achado) return achado
  const t = typeof bruto === 'string' ? bruto : JSON.stringify(bruto ?? null)
  return t.match(UUID)?.[0] ?? null
}
export function lerStatusProcessamento(bruto: unknown): StatusProcessamento[] {
  const r = ((bruto as { Result?: unknown } | null)?.Result ?? null) as Record<string, unknown> | null
  if (!r) return []
  const itens = Array.isArray(r.Results) ? (r.Results as Record<string, unknown>[]) : [r]
  return itens.map((i) => ({
    shippingId: num(i.ShippingId),
    identifier: i.Identifier != null ? String(i.Identifier) : null,
    status: i.Status != null ? String(i.Status) : null,
    erros: (Array.isArray(i.Errors) ? i.Errors : []).map((e) => String((e as Record<string, unknown>)?.Message ?? e)),
  }))
}

// ---------- cliente ----------

type Req = { query?: Record<string, string | number>; corpo?: unknown; versao?: string; relatorio?: boolean; arquivo?: boolean }

/** Arquivo (PDF) devolvido pela Repom: bytes brutos ou base64 dentro de um JSON. `pdf` = os bytes começam com %PDF. */
export interface ArquivoBaixado { base64: string; tamanho: number; pdf: boolean; origem: 'bruto' | 'json' }
const bytesParaBase64 = (b: Uint8Array): string => { let t = ''; for (let i = 0; i < b.length; i += 0x8000) t += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(t) }
const base64ParaBytes = (b64: string): Uint8Array | null => { try { const t = atob(b64.replace(/\s+/g, '')); return Uint8Array.from(t, (c) => c.charCodeAt(0)) } catch { return null } }
const ehPdf = (b: Uint8Array) => b.length > 4 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46
/** Interpreta a resposta de um download: PDF bruto -> { arquivo }; JSON com base64 (texto puro ou em algum campo) -> { arquivo }; qualquer outro JSON volta como está (para o leitor de erros). */
export function interpretarDownload(contentType: string, bytes: Uint8Array): { arquivo: ArquivoBaixado } | { json: unknown } | null {
  if (ehPdf(bytes)) return { arquivo: { base64: bytesParaBase64(bytes), tamanho: bytes.length, pdf: true, origem: 'bruto' } }
  let j: unknown
  try { j = JSON.parse(new TextDecoder().decode(bytes)) } catch { return bytes.length && !/json|text|xml/i.test(contentType) ? { arquivo: { base64: bytesParaBase64(bytes), tamanho: bytes.length, pdf: false, origem: 'bruto' } } : null }
  const acha = (x: unknown, n: number): Uint8Array | null => {
    if (n > 4 || x == null) return null
    if (typeof x === 'string') { const b = x.length > 200 && /^[A-Za-z0-9+/=\s]+$/.test(x) ? base64ParaBytes(x) : null; return b && b.length > 100 ? b : null }
    if (typeof x !== 'object') return null
    for (const v of Object.values(x as Record<string, unknown>)) { const r = acha(v, n + 1); if (r) return r }
    return null
  }
  const b = acha(j, 0)
  return b ? { arquivo: { base64: bytesParaBase64(b), tamanho: b.length, pdf: ehPdf(b), origem: 'json' } } : { json: j }
}

export interface ClienteRepomFrete {
  readonly ambiente: 'qa' | 'prd'
  /** UMA chamada de token. Só para o diagnóstico do repom-status. */
  verificarToken(): Promise<{ ok: boolean; erro?: string }>
  /** Somente leitura: UMA tentativa no formato configurado. Não reenvia sozinho em 400 unsupported_grant_type nem em 401. */
  verificarTokenDetalhado(): Promise<TentativaToken>
  /** Somente leitura: no MÁXIMO 3 tentativas (form, form_pascal, json), para no primeiro 2xx. */
  diagnosticarToken(): Promise<{ tentativas: TentativaToken[]; vencedor: FormatoToken | null }>
  // cadastros (um por chamada, antes da emissão)
  criarContratado(corpo: Record<string, unknown>): Promise<ResultadoFrete<unknown>>
  consultarContratadoPorNome(nome: string): Promise<ResultadoFrete<unknown>>
  consultarContratadoPorDocumento(documento: string): Promise<ResultadoFrete<unknown>>
  alterarContratado(documento: string, corpo: Record<string, unknown>): Promise<ResultadoFrete<unknown>>
  bloquearContratado(documento: string, bloquear: boolean, motivo: string): Promise<ResultadoFrete<unknown>>
  criarMotorista(corpo: Record<string, unknown>): Promise<ResultadoFrete<unknown>>
  consultarMotorista(cpf: string): Promise<ResultadoFrete<unknown>>
  alterarMotorista(cpf: string, corpo: Record<string, unknown>): Promise<ResultadoFrete<unknown>>
  bloquearMotorista(cpf: string, bloquear: boolean, motivo: string): Promise<ResultadoFrete<unknown>>
  criarVeiculo(corpo: Record<string, unknown>): Promise<ResultadoFrete<unknown>>
  consultarVeiculo(placa: string): Promise<ResultadoFrete<unknown>>
  alterarVeiculo(placa: string, corpo: Record<string, unknown>): Promise<ResultadoFrete<unknown>>
  bloquearVeiculo(placa: string, bloquear: boolean, motivo: string): Promise<ResultadoFrete<unknown>>
  tiposDeCarga(): Promise<ResultadoFrete<unknown>>
  // rota
  rotaAutomatica(p: { filial: string; ibgeOrigem: string; ibgeDestino: string; idaVolta: boolean; identificador?: string; paradasIbge?: string[]; /** 'sem2' (padrão, texto do guia: sem os 2 primeiros dígitos e sem zeros, número), 'sete' (7 dígitos completos, texto; Swagger: string só com números), 'cep' (SÓ OriginPostalCode/DestinyPostalCode, sem IBGE: o guia cap. 26 manda UM conjunto de dados por ponto) ou 'sete_cep' (IBGE de 7 dígitos + CEP) */ formatoIbge?: 'sem2' | 'sete' | 'cep' | 'sete_cep'; cepOrigem?: string; cepDestino?: string }): Promise<ResultadoFrete<unknown>>
  /** Leitura GET /Route/ByIBGE/{origem}/{destino}/{eixos} com o IBGE COMPLETO de 7 dígitos (Swagger v3: inteiros; a recusa 'IBGE 50308 não encontrada' mostrou que a Repom procura o IBGE completo). */
  consultarRotaPorIbgeCompleto(ibgeOrigem: string, ibgeDestino: string, eixos: number): Promise<ResultadoFrete<unknown>>
  consultarRotaPorIbge(ibgeOrigem: string, ibgeDestino: string, eixos: number): Promise<ResultadoFrete<unknown>>
  consultarRotaPorCep(cep: string, eixos: number): Promise<ResultadoFrete<unknown>>
  consultarRotaPorCodigo(percurso: number, roteiro: number, eixos: number): Promise<ResultadoFrete<unknown>>
  consultarRotaPorIdentificador(identificador: string, eixos: number): Promise<ResultadoFrete<unknown>>
  consultarSolicitacaoDeRota(identificador: string): Promise<ResultadoFrete<unknown>>
  // validações (antes de emitir)
  validarVeiculo(placa: string): Promise<ResultadoFrete<unknown>>
  validarDocumentoPrestador(documento: string): Promise<ResultadoFrete<unknown>>
  validarCartao(cartao: string, documento: string): Promise<ResultadoFrete<unknown>>
  // contrato / CIOT
  emitirContrato(p: PedidoContratoFrete): Promise<ResultadoFrete<{ operationKey: string | null }>>
  consultarStatusPorChave(operationKey: string): Promise<ResultadoFrete<StatusProcessamento[]>>
  consultarContratoPorViagem(shippingId: number | string): Promise<ResultadoFrete<unknown>>
  consultarContratoPorIdentificador(identifier: string): Promise<ResultadoFrete<unknown>>
  consultarStatusPorIdentificador(identifier: string): Promise<ResultadoFrete<StatusProcessamento[]>>
  cancelarContrato(shippingId: number | string): Promise<ResultadoFrete<unknown>>
  /** PATCH /Shipping/Cancel/{id} com o corpo { Reason } que o Swagger v3 marca como obrigatório. */
  cancelarContratoComMotivo(shippingId: number | string, motivo: string): Promise<ResultadoFrete<unknown>>
  /** GET /Shipping/DownloadShippingFile/{id}: comprovante de emissão em PDF (bytes ou base64). null se a Repom respondeu sem arquivo. */
  baixarComprovanteContrato(shippingId: number | string): Promise<ResultadoFrete<ArquivoBaixado | null>>
  interromperContrato(shippingId: number | string): Promise<ResultadoFrete<unknown>>
  bloquearContrato(shippingId: number | string, bloquear: boolean, motivo: string): Promise<ResultadoFrete<unknown>>
  adicionarDocumento(shippingId: number | string, doc: { branchCode: string; tipo: TipoDocumentoFrete; serie: string; numero: string; chave?: string }): Promise<ResultadoFrete<unknown>>
  adicionarMovimento(shippingId: number | string, identificador: string, valor: number): Promise<ResultadoFrete<unknown>>
  adicionarImpostos(shippingId: number, impostos: { tipo: string; valor: number }[]): Promise<ResultadoFrete<unknown>>
  adicionarImpostosPorIdentificador(identifier: string, impostos: { tipo: string; valor: number }[]): Promise<ResultadoFrete<unknown>>
  cadastrarMovimento(p: { codigoCliente: string; nome: string; tipo: 'D' | 'C'; incideSobreImposto: boolean; incideSobreFrete: boolean; liberaSaldo: boolean }): Promise<ResultadoFrete<unknown>>
  listarMovimentos(): Promise<ResultadoFrete<unknown>>
  retificarCiotAgregado(p: { ciot: string; veiculos: { placa: string; rntrc: string }[]; quantidade: number; preco: number }): Promise<ResultadoFrete<unknown>>
  cancelarCiotAgregado(ciot: string, motivo: string): Promise<ResultadoFrete<unknown>>
  encerrarCiotAgregado(ciot: string): Promise<ResultadoFrete<unknown>>
  // pagamento e quitação
  autorizarPagamento(itens: { shippingId?: number; identifier: string; branch: number; branchCode?: string; dataPagamento: string }[]): Promise<ResultadoFrete<unknown>>
  consultarAutorizacaoPorLote(lote: number | string): Promise<ResultadoFrete<unknown>>
  consultarAutorizacaoPorIdentificador(identifier: string): Promise<ResultadoFrete<unknown>>
  consultarAutorizacaoPorViagem(shippingId: number | string): Promise<ResultadoFrete<unknown>>
  cancelarAutorizacao(itens: { shippingId?: number; identifier: string; branchCode: string }[]): Promise<ResultadoFrete<unknown>>
  quitarViagem(p: { branchCode: string; shippingId: number | string; pesoDescarregado?: number; documentos: { numero: string; serie: string; branchCode: string; tipo: TipoDocumentoFrete; status: 'Dismissed' | 'Lost' | 'Delivered' | 'Reshipping' }[] }): Promise<ResultadoFrete<unknown>>
  consultarQuitacao(shippingId: number | string): Promise<ResultadoFrete<unknown>>
  cancelarQuitacao(shippingId: number | string): Promise<ResultadoFrete<unknown>>
  // NAO IMPLEMENTADO (guia ambíguo ou sem detalhe; ver DUVIDAS-PARA-REPOM.md)
  /** Saldo do cliente: caminho informado pela Repom (Karen, 13/11), FORA do guia. Formato da resposta desconhecido (D-F15): devolve o que vier. */
  consultarSaldoCliente(inicio: string, fim: string): Promise<ResultadoFrete<unknown>>
  /** Relatório financeiro por período (guia 3.0 cap. 82: Statement/Financial/GetByCustomerStartDateEndDate; datas AAAA-MM-DD). Só leitura. */
  consultarExtratoFinanceiro(inicio: string, fim: string): Promise<ResultadoFrete<unknown>>
  adiantarSaldoFrete(): Promise<never>
  alterarDocumentoQuitacao(): Promise<never>
  consultarContratosPorStatus(): Promise<never>
  listarOperacoes(): Promise<never>
}

export function criarRepomFreteClient(config: ConfigRepomFrete, fetchFn: Fetch = (u, i) => fetch(u, i) as never): ClienteRepomFrete {
  const base = (config.urlBase ?? (config.ambiente === 'qa' ? URL_BASE_QA : '')).replace(/\/+$/, '')
  const baseRel = (config.urlRelatorio ?? base.replace(/Repom\.Frete\.WebAPI$/i, 'Repom.Relatorio.WebAPI')).replace(/\/+$/, '')
  const limite = config.limiteMs ?? 30_000
  const c = config.credenciais
  let token: { valor: string; expira: number } | null = null

  const configurado = (): string | null => {
    if (config.ambiente === 'qa' && [base, config.urlToken, config.urlRelatorio, baseRel].some((u) => u && urlProibidaEmQa(u))) return 'Ambiente QA recusa URL que não seja a de QA da Repom (qa.repom.com.br). Nada foi enviado.'
    if (!base) return 'A URL da API Frete de produção não foi configurada.'
    if (!config.urlToken) return 'A URL do token da Repom Frete não foi configurada.'
    if (!c.user || !c.password || !c.partner) return 'Credenciais da Repom Frete não configuradas.'
    return null
  }

  async function http(url: string, init: { method: string; headers: Record<string, string>; body?: string }) {
    const ctl = new AbortController()
    const t = setTimeout(() => ctl.abort(), limite)
    try {
      return await fetchFn(url, { ...init, signal: ctl.signal })
    } catch (e) {
      throw new Error((e as Error)?.name === 'AbortError' ? 'TIMEOUT' : 'REDE')
    } finally {
      clearTimeout(t)
    }
  }

  /** UMA tentativa de login no formato dado (D-F02: formato exato a confirmar com a Repom). Não loga nem devolve o corpo de sucesso; guarda o token em cache. */
  async function tentarLogin(formato: FormatoToken): Promise<TentativaToken> {
    const { contentType, corpo } = montarCorpoToken(formato, c)
    const vazio: TentativaToken = { formato, http_status: 0, chaves_da_resposta: [], erro_curto: null, ok: false }
    let r: Awaited<ReturnType<typeof http>>
    try {
      r = await http(config.urlToken as string, { method: 'POST', headers: { 'content-type': contentType, accept: 'application/json' }, body: corpo })
    } catch (e) {
      return { ...vazio, erro_curto: (e as Error).message === 'TIMEOUT' ? 'A Repom demorou demais para responder.' : 'Não consegui falar com a Repom agora.' }
    }
    const j = (await r.json().catch(() => null)) as unknown
    const chaves = j && typeof j === 'object' && !Array.isArray(j) ? Object.keys(j as object) : []
    const lido = r.ok ? lerTokenResposta(j) : null
    if (r.ok && lido) {
      token = { valor: lido.valor, expira: Date.now() + (lido.expiraEmSeg ?? 3600) * 1000 }
      return { formato, http_status: r.status, chaves_da_resposta: chaves, erro_curto: null, ok: true }
    }
    return { formato, http_status: r.status, chaves_da_resposta: chaves, erro_curto: r.ok ? 'A Repom respondeu sem o token.' : erroCurtoToken(j, r.status, c), ok: false }
  }

  async function obterToken(forcar = false): Promise<string> {
    if (!forcar && token && token.expira > Date.now() + 60_000) return token.valor
    const t = await tentarLogin(config.tokenFormato ?? 'form')
    if (!t.ok || !token) throw new Error('TOKEN:' + t.http_status)
    return token.valor
  }

  let tokenFin: { valor: string; expira: number } | null = null
  /** Token do login financeiro (Relatório). Nunca é logado nem devolvido. */
  async function obterTokenFin(forcar: boolean): Promise<string> {
    const f = config.financeiro as NonNullable<ConfigRepomFrete['financeiro']>
    if (f.token) return f.token
    if (!forcar && tokenFin && tokenFin.expira > Date.now() + 60_000) return tokenFin.valor
    const { contentType, corpo } = montarCorpoToken(config.tokenFormato ?? 'form', { user: f.user, password: f.password, partner: c.partner, version: c.version })
    const r = await http(config.urlToken as string, { method: 'POST', headers: { 'content-type': contentType, accept: 'application/json' }, body: corpo })
    const lido = r.ok ? lerTokenResposta(await r.json().catch(() => null)) : null
    if (!lido) throw new Error('TOKEN:' + r.status)
    tokenFin = { valor: lido.valor, expira: Date.now() + (lido.expiraEmSeg ?? 3600) * 1000 }
    return lido.valor
  }
  const usaFin = (o: Req) => Boolean(o.relatorio && config.financeiro && (config.financeiro.token || (config.financeiro.user && config.financeiro.password)))

  type Resp = { status: number; bruto: unknown }
  async function chamar(metodo: string, caminho: string, o: Req): Promise<Resp> {
    const qs = new URLSearchParams()
    for (const [k, v] of Object.entries(o.query ?? {})) qs.set(k, String(v))
    if (o.versao) qs.set('x-api-version', o.versao)
    const url = `${o.relatorio ? baseRel : base}${caminho}${qs.size ? `?${qs}` : ''}`
    for (let tentativa = 0; tentativa < 2; tentativa++) {
      const tk = usaFin(o) ? await obterTokenFin(tentativa > 0) : await obterToken(tentativa > 0)
      const headers: Record<string, string> = { authorization: `Bearer ${tk}`, accept: 'application/json' }
      if (o.corpo !== undefined) headers['content-type'] = 'application/json'
      const r = await http(url, { method: metodo, headers, body: o.corpo === undefined ? undefined : JSON.stringify(o.corpo) })
      if (r.status === 401 && tentativa === 0) continue
      if (o.arquivo) {
        const rr = r as unknown as { headers?: { get(n: string): string | null }; arrayBuffer(): Promise<ArrayBuffer> }
        const it = interpretarDownload(rr.headers?.get('content-type') ?? '', new Uint8Array(await rr.arrayBuffer()))
        return { status: r.status, bruto: it && 'arquivo' in it ? { __arquivo: it.arquivo } : (it?.json ?? null) }
      }
      return { status: r.status, bruto: r.status === 204 ? null : await r.json().catch(() => null) }
    }
    throw new Error('TOKEN:401')
  }

  /** Executa e converte para ResultadoFrete. `emissao`: timeout/5xx deixam o resultado INCERTO (nunca reenviar sem conferir). */
  async function rodar<T>(metodo: string, caminho: string, o: Req = {}, ler?: (bruto: unknown) => T, emissao = false): Promise<ResultadoFrete<T>> {
    const nao = configurado()
    if (nao) return { ok: false, http: 0, erro: nao, bruto: null }
    try {
      const r = await chamar(metodo, caminho, o)
      const e = lerErroFrete(r.bruto)
      if (r.status >= 200 && r.status < 300 && !e) return { ok: true, http: r.status, dados: ler ? ler(r.bruto) : ((r.bruto as { Result?: unknown } | null)?.Result ?? r.bruto) as T, bruto: r.bruto }
      const incerto = emissao && r.status >= 500 ? true : undefined
      const corpoErro = e ? undefined : (corpoErroSeguro(r.bruto, [c.user, c.password, c.partner, c.version, config.financeiro?.user, config.financeiro?.password, config.financeiro?.token]) ?? undefined)
      return { ok: false, http: r.status, erro: e?.mensagem ?? mensagemHttpFrete(r.status), codigoErro: e?.codigo ?? null, incerto, ...(corpoErro ? { corpoErro } : {}), bruto: r.bruto }
    } catch (e) {
      const m = (e as Error)?.message ?? ''
      if (m.startsWith('TOKEN:')) return { ok: false, http: Number(m.slice(6)) || 0, erro: mensagemHttpFrete(Number(m.slice(6)) || 401), bruto: null }
      const incerto = emissao ? true : undefined
      return { ok: false, http: 0, erro: m === 'TIMEOUT' ? 'A Repom demorou demais para responder.' : 'Não consegui falar com a Repom agora.', incerto, bruto: null }
    }
  }
  const invalido = (erro: string): Promise<ResultadoFrete<never>> => Promise.resolve({ ok: false, http: 0, erro, bruto: null })
  const nao = (metodo: string, duvida: string) => () => Promise.reject(new RepomFreteNaoImplementado(metodo, duvida))
  const idViagem = (v: number | string) => (String(v).trim() && /^\d+$/.test(String(v).trim()) ? String(v).trim() : null)
  const taxas = (l: { tipo: string; valor: number }[]) => l.map((t) => ({ Type: t.tipo, Value: t.valor }))
  const docCorpo = (d: { branchCode: string; tipo: TipoDocumentoFrete; serie: string; numero: string; chave?: string }) => ({ BranchCode: d.branchCode, DocumentType: d.tipo, Series: d.serie, Number: d.numero, ...(d.chave ? { EletronicKey: so(d.chave) } : {}) })

  const bloqueio = (bloquear: boolean, motivo: string) => ({ Locked: bloquear, LockedReason: motivo })
  const doc11 = (v: string, nome: string) => (so(v).length === 11 || so(v).length === 14 ? null : `${nome} inválido.`)

  return {
    ambiente: config.ambiente,
    async verificarToken() {
      const falta = configurado()
      if (falta) return { ok: false, erro: falta }
      try {
        await obterToken(true)
        return { ok: true }
      } catch (e) {
        const m = (e as Error).message
        return { ok: false, erro: m.startsWith('TOKEN:') ? mensagemHttpFrete(Number(m.slice(6)) || 401) : 'Não consegui falar com a Repom agora.' }
      }
    },

    criarContratado: (corpo) => rodar('POST', '/Hired', { corpo }),
    consultarContratadoPorNome: (nome) => (nome.trim().length < 3 ? invalido('Informe ao menos 3 letras do nome.') : rodar('GET', `/Hired/ByName/${seg(nome)}`)),
    consultarContratadoPorDocumento: (d) => (doc11(d, 'Documento') ? invalido('Documento inválido.') : rodar('GET', `/Hired/ByDocumente/Brazil/${so(d)}`)), // o guia grafa "ByDocumente"
    alterarContratado: (d, corpo) => (doc11(d, 'Documento') ? invalido('Documento inválido.') : rodar('PUT', `/Hired/Brazil/${so(d)}`, { corpo })),
    bloquearContratado: (d, b, m) => (doc11(d, 'Documento') ? invalido('Documento inválido.') : rodar('PATCH', `/Hired/lockUnlock/Brazil/${so(d)}`, { corpo: bloqueio(b, m) })),

    criarMotorista: (corpo) => rodar('POST', '/Driver', { corpo }),
    consultarMotorista: (cpf) => (so(cpf).length !== 11 ? invalido('CPF inválido.') : rodar('GET', `/Driver/ByDocument/Brazil/${so(cpf)}`)),
    alterarMotorista: (cpf, corpo) => (so(cpf).length !== 11 ? invalido('CPF inválido.') : rodar('PUT', `/Driver/Brazil/${so(cpf)}`, { corpo })),
    bloquearMotorista: (cpf, b, m) => (so(cpf).length !== 11 ? invalido('CPF inválido.') : rodar('PATCH', `/Driver/lockUnlock/Brazil/${so(cpf)}`, { corpo: bloqueio(b, m) })),

    criarVeiculo: (corpo) => rodar('POST', '/Vehicle', { corpo }),
    consultarVeiculo: (pl) => rodar('GET', `/Vehicle/ByDocument/Brazil/${seg(pl.replace(/[^A-Za-z0-9]/g, '').toUpperCase())}`),
    alterarVeiculo: (pl, corpo) => rodar('PUT', `/Vehicle/Brazil/${seg(pl.replace(/[^A-Za-z0-9]/g, '').toUpperCase())}`, { corpo }),
    bloquearVeiculo: (pl, b, m) => rodar('PATCH', `/Vehicle/Brazil/${seg(pl.replace(/[^A-Za-z0-9]/g, '').toUpperCase())}`, { corpo: bloqueio(b, m) }),
    tiposDeCarga: () => rodar('GET', '/AnttTypes/LoadTypes'),

    rotaAutomatica(p) {
      if (!p.filial.trim()) return invalido('Informe a filial.')
      if ((p.paradasIbge ?? []).length > 23) return invalido('No máximo 23 paradas.')
      const comCep = p.formatoIbge === 'cep' || p.formatoIbge === 'sete_cep'
      if (comCep && (so(p.cepOrigem ?? '').length !== 8 || so(p.cepDestino ?? '').length !== 8)) return invalido('CEP de origem e destino com 8 dígitos esperado.')
      if (p.formatoIbge !== 'cep' && (!so(p.ibgeOrigem) || !so(p.ibgeDestino))) return invalido('Informe filial, origem e destino.')
      // IBGE sem os 2 primeiros dígitos e sem zeros à esquerda (mesma regra da VPR)
      const tira = (i: string) => so(i).slice(2).replace(/^0+/, '')
      const sete = p.formatoIbge === 'sete' || p.formatoIbge === 'sete_cep'
      if (sete && ![p.ibgeOrigem, p.ibgeDestino, ...(p.paradasIbge ?? [])].every((i) => so(i).length === 7)) return invalido('IBGE de 7 dígitos esperado.')
      const f = (i: string) => (sete ? so(i) : Number(tira(i)))
      const ibge = p.formatoIbge === 'cep' ? {} : { OriginIBGECode: f(p.ibgeOrigem), DestinyIBGECode: f(p.ibgeDestino) }
      const cep = comCep ? { OriginPostalCode: so(p.cepOrigem ?? ''), DestinyPostalCode: so(p.cepDestino ?? '') } : {}
      const corpo = { BranchCode: p.filial, ...ibge, ...cep, RoundTrip: p.idaVolta, ...(p.identificador ? { TraceIdentifier: p.identificador } : {}), ...(p.paradasIbge?.length ? { RouteStopIBGE: p.paradasIbge.map((i) => f(i)) } : {}) }
      return rodar('POST', '/RouteRequest/RouteRequestAutomatic', { corpo, versao: '2.4' })
    },
    consultarRotaPorIbgeCompleto: (o, d, e) => (so(o).length === 7 && so(d).length === 7 ? rodar('GET', `/Route/ByIBGE/${seg(so(o))}/${seg(so(d))}/${seg(e)}`) : invalido('IBGE de 7 dígitos esperado.')),
    consultarRotaPorIbge: (o, d, e) => rodar('GET', `/Route/byibge/${seg(so(o).slice(2).replace(/^0+/, ''))}/${seg(so(d).slice(2).replace(/^0+/, ''))}/${seg(e)}`),
    consultarRotaPorCep: (cep, e) => rodar('GET', `/Route/ByCEP/${seg(so(cep))}/${seg(e)}`),
    consultarRotaPorCodigo: (percurso, roteiro, e) => rodar('GET', `/Route/byroutecode/${seg(percurso)}/${seg(roteiro)}/${seg(e)}`),
    consultarRotaPorIdentificador: (id, e) => rodar('GET', `/Route/bytraceidentifier/${seg(id)}/${seg(e)}`),
    consultarSolicitacaoDeRota: (id) => rodar('GET', `/RouteRequest/${seg(id)}`),

    validarVeiculo: (pl) => rodar('GET', `/ShippingValidation/ByVehicles/${seg(pl.replace(/[^A-Za-z0-9]/g, '').toUpperCase())}`), // uma placa por chamada (D-F10)
    validarDocumentoPrestador: (d) => (doc11(d, 'Documento') ? invalido('Documento inválido.') : rodar('GET', `/ShippingValidation/ByHiredDocument/Brazil/${so(d)}`)),
    validarCartao: (cartao, d) => (doc11(d, 'Documento') || !so(cartao) ? invalido('Cartão ou documento inválido.') : rodar('GET', `/ShippingValidation/ByCardNumberHiredDocument/${so(cartao)}/Brazil/${so(d)}`)),

    async emitirContrato(p) {
      const inval = validarContratoFrete(p)
      if (inval) return invalido(inval)
      // UMA tentativa. Sem retry em timeout/5xx (resultado incerto: o chamador confere por Identifier/OperationKey antes de qualquer reenvio).
      return rodar('POST', '/Shipping', { corpo: montarCorpoContrato(p), versao: '3.0' }, (b) => ({ operationKey: lerOperationKey(b) }), true)
    },
    consultarStatusPorChave: (k) => (k.trim() ? rodar('GET', `/Shipping/StatusProcessing/ByOperationKey/${seg(k)}`, {}, lerStatusProcessamento) : invalido('Informe a chave da operação.')),
    consultarContratoPorViagem: (id) => (idViagem(id) ? rodar('GET', `/Shipping/ByShipping/${idViagem(id)}`) : invalido('Código da viagem inválido.')),
    consultarContratoPorIdentificador: (id) => rodar('GET', `/Shipping/ByIdentifier/${seg(id)}`),
    consultarStatusPorIdentificador: (id) => rodar('GET', `/Shipping/StatusProcessing/ByIdentifier/${seg(id)}`, {}, lerStatusProcessamento),
    cancelarContratoComMotivo: (id, motivo) => (!idViagem(id) ? invalido('Código da viagem inválido.') : !motivo.trim() ? invalido('Informe o motivo.') : rodar('PATCH', `/Shipping/Cancel/${idViagem(id)}`, { corpo: { Reason: motivo.trim().slice(0, 200) } })),
    baixarComprovanteContrato: (id) => (idViagem(id) ? rodar('GET', `/Shipping/DownloadShippingFile/${idViagem(id)}`, { arquivo: true }, (b) => ((b as { __arquivo?: ArquivoBaixado } | null)?.__arquivo ?? null)) : invalido('Código da viagem inválido.')),
    cancelarContrato: (id) => (idViagem(id) ? rodar('PATCH', `/Shipping/Cancel/${idViagem(id)}`) : invalido('Código da viagem inválido.')),
    interromperContrato: (id) => (idViagem(id) ? rodar('PATCH', `/Shipping/Interruption/${idViagem(id)}`) : invalido('Código da viagem inválido.')),
    bloquearContrato: (id, b, m) => (idViagem(id) ? rodar('PATCH', `/Shipping/lockUnlock/${idViagem(id)}`, { corpo: bloqueio(b, m) }) : invalido('Código da viagem inválido.')),
    adicionarDocumento: (id, d) => (idViagem(id) ? rodar('PATCH', `/Shipping/AddDocument/${idViagem(id)}`, { corpo: docCorpo(d) }) : invalido('Código da viagem inválido.')),
    adicionarMovimento: (id, ident, valor) => (idViagem(id) ? rodar('PATCH', `/Shipping/AddMoviment/${idViagem(id)}`, { corpo: { Identifier: ident, Value: valor } }) : invalido('Código da viagem inválido.')),
    adicionarImpostos: (id, l) => rodar('PATCH', '/Shipping/AddTaxes', { corpo: [{ ShippingID: id, ShippingTaxes: taxas(l) }] }),
    adicionarImpostosPorIdentificador: (ident, l) => rodar('PATCH', '/Shipping/AddTaxesByIdentifier', { corpo: [{ Identifier: ident, ShippingTaxes: taxas(l) }] }),
    cadastrarMovimento: (p) => rodar('POST', '/Movement/MovementRegistration', { corpo: { CodigoCliente: p.codigoCliente, NomeMovimento: p.nome, TipoMovimento: p.tipo, IncideSobreImposto: p.incideSobreImposto, IncideSobreFrete: p.incideSobreFrete, LiberaSaldo: p.liberaSaldo } }),
    listarMovimentos: () => rodar('GET', '/Movement/GetMovement'),

    retificarCiotAgregado: (p) => rodar('PATCH', '/Shipping/CIOTAggregate/ShippingRectification/', { corpo: { TransportOperationIdentifierCode: p.ciot, Vehicle: p.veiculos.map((v) => ({ CarLicensePlate: v.placa, RNTRC: v.rntrc })), QuantityRate: p.quantidade, PriceRate: p.preco }, versao: '3' }),
    cancelarCiotAgregado: (ciot, motivo) => (!ciot.trim() || !motivo.trim() ? invalido('Informe o CIOT e o motivo.') : rodar('POST', '/Shipping/CIOTAggregate/CancelCIOT/', { corpo: { TransportOperationIdentifierCode: ciot, Reason: motivo }, versao: '3' })),
    encerrarCiotAgregado: (ciot) => (!ciot.trim() ? invalido('Informe o CIOT.') : rodar('POST', '/Shipping/CIOTAggregate/ClosingCIOT/', { corpo: { TransportOperationIdentifierCode: ciot }, versao: '3.0' })),

    // D-F14: caminho "/PaymentAuthorization" (tabela do guia); o texto escreve "/Payment/Authorization".
    // Guia 3.0 cap. 66 diz que Branch e BranchCode sao opcionais, mas o QA (24/11/2026) respondeu 728 "'Branch' should not be empty" sem Branch, e o Swagger marca
    // todos os campos como NotNull/NotEmpty: Branch (numero) e OBRIGATORIO aqui; BranchCode so vai se informado. Valores corretos de Branch/BranchCode: pendentes da Karen (palpite: Branch 1, BranchCode "1").
    autorizarPagamento: (itens) =>
      itens.length && itens.every((i) => i.identifier.trim() && Number.isInteger(i.branch) && i.branch >= 0 && !Number.isNaN(new Date(i.dataPagamento).getTime()))
        ? rodar('POST', '/PaymentAuthorization', { corpo: itens.map((i) => ({ ...(i.shippingId != null ? { ShippingId: i.shippingId } : {}), Identifier: i.identifier, Branch: i.branch, ...(i.branchCode?.trim() ? { BranchCode: i.branchCode } : {}), PaymentDate: i.dataPagamento })) }, undefined, true) // dinheiro: timeout/5xx = INCERTO
        : invalido('Dados da autorização de pagamento incompletos (Branch é obrigatório).'),
    consultarAutorizacaoPorLote: (l) => rodar('GET', `/PaymentAuthorization/ByBatchId/${seg(l)}`),
    consultarAutorizacaoPorIdentificador: (i) => rodar('GET', `/PaymentAuthorization/ByIdentifier/${seg(i)}`),
    consultarAutorizacaoPorViagem: (id) => (idViagem(id) ? rodar('GET', `/PaymentAuthorization/ByShippingId/${idViagem(id)}`) : invalido('Código da viagem inválido.')),
    cancelarAutorizacao: (itens) => rodar('PATCH', '/PaymentAuthorization/Cancel', { corpo: itens.map((i) => ({ ...(i.shippingId != null ? { ShippingId: i.shippingId } : {}), Identifier: i.identifier, Branch: 0, BranchCode: i.branchCode })) }),
    // D-F12: caminho "/ShippingPayment" (tabela, download e cancelamento); o texto escreve "/Shipping/Payment".
    quitarViagem: (p) =>
      !idViagem(p.shippingId) || !p.branchCode.trim() || !p.documentos.length
        ? invalido('Dados da quitação incompletos.')
        : rodar('POST', '/ShippingPayment', { corpo: { BranchCode: p.branchCode, ShippingID: String(p.shippingId), ...(p.pesoDescarregado != null ? { TotalUnloadWeight: p.pesoDescarregado } : {}), Documents: p.documentos.map((d) => ({ Number: d.numero, Series: d.serie, BranchCode: d.branchCode, DocumentType: d.tipo, DocumentStatus: d.status })) } }, undefined, true), // dinheiro: timeout/5xx = INCERTO
    consultarQuitacao: (id) => (idViagem(id) ? rodar('GET', `/ShippingPayment/DownloadPaymentFile/${idViagem(id)}`) : invalido('Código da viagem inválido.')),
    cancelarQuitacao: (id) => (idViagem(id) ? rodar('PATCH', `/ShippingPayment/Cancel/${idViagem(id)}`) : invalido('Código da viagem inválido.')),

    async verificarTokenDetalhado() {
      const falta = configurado()
      if (falta) return { formato: config.tokenFormato ?? 'form', http_status: 0, chaves_da_resposta: [], erro_curto: falta, ok: false }
      return tentarLogin(config.tokenFormato ?? 'form')
    },
    async diagnosticarToken() {
      const falta = configurado()
      if (falta) return { tentativas: [{ formato: config.tokenFormato ?? 'form', http_status: 0, chaves_da_resposta: [], erro_curto: falta, ok: false }], vencedor: null }
      const tentativas: TentativaToken[] = []
      for (const f of FORMATOS_TOKEN) {
        const t = await tentarLogin(f)
        tentativas.push(t)
        if (t.ok) return { tentativas, vencedor: f }
      }
      return { tentativas, vencedor: null }
    },

    consultarSaldoCliente(inicio, fim) {
      const dia = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/
      if (!dia.test(inicio) || !dia.test(fim) || Number.isNaN(new Date(inicio).getTime()) || Number.isNaN(new Date(fim).getTime()) || inicio > fim) return invalido('Informe as datas no formato AAAA-MM-DD, início até o fim.')
      return rodar('GET', `/Balance/Financial/GetByDateInicialDateFinal/${inicio}/${fim}`, { relatorio: true }) // base do Relatório (Repom.Relatorio.WebAPI)
    },
    consultarExtratoFinanceiro(inicio, fim) {
      const dia = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/
      if (!dia.test(inicio) || !dia.test(fim) || Number.isNaN(new Date(inicio).getTime()) || Number.isNaN(new Date(fim).getTime()) || inicio > fim) return invalido('Informe as datas no formato AAAA-MM-DD, início até o fim.')
      return rodar('GET', `/Statement/Financial/GetByCustomerStartDateEndDate/${inicio}/${fim}`, { relatorio: true })
    },
    adiantarSaldoFrete: nao('adiantar saldo de frete', 'D-F11'),
    alterarDocumentoQuitacao: nao('alterar documento na quitação', 'D-F13'),
    consultarContratosPorStatus: nao('consulta por data e status (caminho truncado no guia)', 'D-F09'),
    listarOperacoes: nao('consulta de operações', 'D-F05'),
  }
}
