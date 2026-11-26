// Fornecedores fiscais (VPO, CIOT/pagamento do frete) escolhidos por operação. Sem Deno, sem rede, sem banco: testes em fornecedorFiscal.test.ts.
// Contrato único: cada fornecedor implementa um adaptador (vpo, ciot_frete, saldo). Cadastrar uma empresa nova = um adaptador + uma linha em
// fornecedores_fiscais (migration 20261126-1400); os botões da Fiscal não mudam. efrete e NSPEDAGIO continuam nos seus cartões já homologados
// (modo "cartao_legado"): a Repom entra ao lado deles, nada é migrado.
// Regras duras: VPO nunca pela conta 9520 e CIOT nunca pela 9501.
import { normalizarPlaca, type PedidoVale } from './repomVprClient.ts'
import type { PedidoContratoFrete } from './repomFreteClient.ts'

export type TipoFornecimento = 'vpo' | 'ciot_frete'
export type NomeAdaptador = 'nspedagio' | 'efrete' | 'repom_vpr' | 'repom_frete'
export interface FornecedorFiscal { id: string; nome: string; atende: TipoFornecimento[]; ativo: boolean; ambiente: 'qa' | 'prd' | 'ambos'; adaptador: NomeAdaptador; conta: string | null }

export interface ContextoFiscal { operacaoId: string; ambiente: 'qa' | 'prd' }
export type ResultadoAdaptador<T = unknown> = { ok: true; dados: T } | { ok: false; erro: string; precisaConfirmarSaldo?: boolean; incerto?: boolean }
/** Contrato que cada fornecedor implementa. Métodos ausentes = o fornecedor não faz aquilo (a tela não mostra o botão). */
export interface AdaptadorFiscal {
  modo: 'api' | 'cartao_legado'
  vpo?: {
    consultarTag(c: ContextoFiscal, placa: string): Promise<ResultadoAdaptador>
    emitir(c: ContextoFiscal, pedido: Record<string, unknown>): Promise<ResultadoAdaptador>
    consultar(c: ContextoFiscal): Promise<ResultadoAdaptador>
    cancelar(c: ContextoFiscal, usuario: string): Promise<ResultadoAdaptador>
  }
  ciotFrete?: {
    emitir(c: ContextoFiscal, contrato: Record<string, unknown>): Promise<ResultadoAdaptador>
    consultar(c: ContextoFiscal): Promise<ResultadoAdaptador>
    cancelar(c: ContextoFiscal): Promise<ResultadoAdaptador>
    pagamento?(c: ContextoFiscal, acao: 'autorizar_pagamento' | 'quitar', valor: number): Promise<ResultadoAdaptador>
  }
  saldo?(c: ContextoFiscal): Promise<ResultadoAdaptador>
}

export const ADAPTADORES_REPOM: NomeAdaptador[] = ['repom_vpr', 'repom_frete']
export const ehRepom = (a: string | null | undefined) => a === 'repom_vpr' || a === 'repom_frete'

/** VPO nunca pela 9520 e CIOT nunca pela 9501 (e cada conta só faz o seu produto). Devolve a mensagem de recusa ou null. */
export function validarFornecedorParaTipo(f: Pick<FornecedorFiscal, 'adaptador' | 'conta' | 'atende' | 'ativo' | 'nome'>, tipo: TipoFornecimento): string | null {
  if (!f.ativo) return `${f.nome} está inativo.`
  if (f.conta === '9520' && tipo === 'vpo') return 'O vale-pedágio nunca sai pela conta 9520 (Frete).'
  if (f.conta === '9501' && tipo === 'ciot_frete') return 'O CIOT e o pagamento do frete nunca saem pela conta 9501 (Vale-pedágio).'
  if (f.adaptador === 'repom_vpr' && tipo !== 'vpo') return 'A conta 9501 só emite vale-pedágio.'
  if (f.adaptador === 'repom_frete' && tipo !== 'ciot_frete') return 'A conta 9520 só emite contrato, CIOT e pagamento do frete.'
  if (!f.atende.includes(tipo)) return `${f.nome} não atende este tipo.`
  return null
}

export const fornecedoresDoTipo = (lista: FornecedorFiscal[], tipo: TipoFornecimento) => lista.filter((f) => validarFornecedorParaTipo(f, tipo) === null)

/** Fornecedor da operação: o escolhido; senão o que já emitiu (documento emitido não muda de dono); senão o padrão global; senão null. */
export function fornecedorEfetivo(p: { lista: FornecedorFiscal[]; tipo: TipoFornecimento; escolhido?: string | null; emitidoPor?: string | null; padrao?: string | null }): FornecedorFiscal | null {
  const ok = fornecedoresDoTipo(p.lista, p.tipo)
  for (const id of [p.escolhido, p.emitidoPor, p.padrao]) {
    const f = id ? ok.find((x) => x.id === id) : undefined
    if (f) return f
  }
  return null
}

/** Depois de emitido, só troca cancelando antes. */
export function podeTrocarFornecedor(p: { emitido: boolean; atualId: string | null; novoId: string }): { pode: true } | { pode: false; motivo: string } {
  if (p.emitido && p.atualId && p.atualId !== p.novoId) return { pode: false, motivo: 'Já emitido por outro fornecedor. Cancele antes de trocar.' }
  return { pode: true }
}

// ---------- ordem CT-e, VPO, CIOT, MDF-e ----------
export interface EstadoFiscal { cteOk: boolean; vpoAplicavel: boolean; vpoOk: boolean; ciotAplicavel: boolean; ciotOk: boolean }
export type Habilitacao = { habilitado: true } | { habilitado: false; motivo: string }
export function habilitarVpo(e: EstadoFiscal): Habilitacao { return e.cteOk ? { habilitado: true } : { habilitado: false, motivo: 'Emita o CT-e antes do vale-pedágio.' } }
export function habilitarCiot(e: EstadoFiscal): Habilitacao {
  if (!e.cteOk) return { habilitado: false, motivo: 'Emita o CT-e antes do CIOT.' }
  if (e.vpoAplicavel && !e.vpoOk) return { habilitado: false, motivo: 'Emita ou registre o vale-pedágio antes do CIOT.' }
  return { habilitado: true }
}
/** MDF-e usa o IDVPO e o CIOT gravados; sem eles, bloqueia com mensagem clara. */
export function habilitarMdfe(e: EstadoFiscal, d: { idvpo?: string | null; ciot?: string | null }): Habilitacao {
  const faltam: string[] = []
  if (e.vpoAplicavel && !/^\d{20}$/.test(String(d.idvpo ?? '').replace(/\D/g, ''))) faltam.push('o IDVPO do vale-pedágio (20 dígitos)')
  if (e.ciotAplicavel && String(d.ciot ?? '').replace(/\D/g, '').length !== 12) faltam.push('o CIOT')
  if (!e.cteOk) faltam.unshift('o CT-e')
  return faltam.length ? { habilitado: false, motivo: `Antes do MDF-e falta ${faltam.join(' e ')}.` } : { habilitado: true }
}

// ---------- registro manual (portal da Repom) ----------
const dig = (v: unknown) => String(v ?? '').replace(/\D/g, '')
export const validarIdvpo = (v: unknown): string | null => (dig(v).length === 20 ? null : 'O IDVPO tem 20 dígitos.')
export const validarCiot16 = (v: unknown): string | null => (dig(v).length === 16 ? null : 'O CIOT tem 16 dígitos (12 do CIOT + 4 do verificador).')
export function validarRegistroManual(tipo: 'vpo' | 'ciot' | 'pagamento', c: { idvpo?: string; codigoViagem?: string; valor?: number | null; ciot?: string; dataPagamento?: string; temComprovante: boolean }): string | null {
  const valorOk = c.valor != null && Number.isFinite(c.valor) && c.valor >= 0
  if (tipo === 'vpo') return validarIdvpo(c.idvpo) ?? (!String(c.codigoViagem ?? '').trim() ? 'Informe o código da viagem.' : !valorOk ? 'Informe o valor do vale.' : !c.temComprovante ? 'Anexe o PDF do comprovante do portal.' : null)
  if (tipo === 'ciot') return validarCiot16(c.ciot) ?? (!c.temComprovante ? 'Anexe o PDF do comprovante do portal.' : null)
  if (!c.dataPagamento || Number.isNaN(new Date(c.dataPagamento).getTime())) return 'Informe a data do pagamento.'
  return !valorOk ? 'Informe o valor pago.' : !c.temComprovante ? 'Anexe o comprovante do pagamento.' : null
}

// ---------- montagem dos pedidos a partir da operação (nunca emite incompleto) ----------
export interface DadosValeOperacao {
  placa?: string | null; eixosTracao?: number | null; carretaPlaca?: string | null; carretaEixos?: number | null
  transportadorNome?: string | null; transportadorDoc?: string | null; motoristaNome?: string | null; motoristaCpf?: string | null
  cnpjFilial?: string | null; usuario?: string | null; roteiro?: { roteiroCodigo: number; percursoCodigo: number } | null
  documentos?: { codigo: string; serie?: string }[]
}
export function montarPedidoVale(d: DadosValeOperacao): { pedido: Omit<PedidoVale, 'processoCodigoCliente'> | null; faltam: string[] } {
  const faltam: string[] = []
  const placa = normalizarPlaca(String(d.placa ?? ''))
  if (!placa) faltam.push('placa do cavalo')
  if (!d.eixosTracao || d.eixosTracao < 1) faltam.push('eixos do cavalo')
  if (!String(d.transportadorNome ?? '').trim()) faltam.push('nome do transportador')
  if (![11, 14].includes(dig(d.transportadorDoc).length)) faltam.push('CPF/CNPJ do transportador')
  if (!String(d.motoristaNome ?? '').trim()) faltam.push('nome do motorista')
  if (dig(d.motoristaCpf).length !== 11) faltam.push('CPF do motorista')
  if (dig(d.cnpjFilial).length !== 14) faltam.push('CNPJ da filial de emissão')
  if (!d.roteiro || !d.roteiro.roteiroCodigo || !d.roteiro.percursoCodigo) faltam.push('rota cadastrada na Repom (consulte o pedágio da rota na cotação)')
  if (faltam.length) return { pedido: null, faltam }
  return {
    faltam,
    pedido: {
      placa, numeroEixos: Number(d.eixosTracao), ...(d.carretaPlaca ? { carretaPlaca: normalizarPlaca(d.carretaPlaca), carretaNumeroEixos: Number(d.carretaEixos ?? 0) } : {}),
      nomeTransportador: String(d.transportadorNome).trim().slice(0, 100), documentoTransportador: dig(d.transportadorDoc), nomeMotorista: String(d.motoristaNome).trim().slice(0, 50),
      documentoMotorista: dig(d.motoristaCpf), cnpjFilial: dig(d.cnpjFilial), usuarioEmissao: String(d.usuario ?? 'RBR').trim().slice(0, 50), roteiro: d.roteiro as { roteiroCodigo: number; percursoCodigo: number },
      ...(d.documentos?.length ? { documentos: d.documentos } : {}),
    },
  }
}

export interface DadosContratoOperacao {
  prestadorDoc?: string | null; prestadorPJ?: boolean; routeRouteCode?: number | null; routeTraceCode?: number | null; ncm?: string | null; anttCodeType?: number | null
  frete?: number | null; pesoKg?: number | null; valorCarga?: number | null; adiantamento?: number | null; branchCode?: string | null
  cte?: { serie?: string; numero?: string; chave?: string } | null; placas?: string[]; motoristaCpf?: string | null
  destinatario?: { documento?: string; nome?: string; tipo?: 'Person' | 'Company' } | null
  ibgeOrigem?: string | null; ibgeDestino?: string | null; cepOrigem?: string | null; cepDestino?: string | null; distanciaKm?: number | null
  entregaPrevista?: string | null; impostos?: { tipo: string; valor: number }[] | null; operacaoId: string; emitidoEm?: string
  /** piso ANTT desta operação (km e composição); retorno vazio só se estiver configurado */
  piso?: { distanceTravel: number; emptyReturn: boolean; highPerformanceTransport: boolean; veichleComposition: boolean } | null
}
/** CIOT padrão (tipo 1), CardNumber 0 (conta digital). Impostos do prestador PF são pendência com o Alan: sem eles, não monta. */
export function montarContrato(d: DadosContratoOperacao): { contrato: Omit<PedidoContratoFrete, 'identifier'> | null; faltam: string[] } {
  const faltam: string[] = []
  if (![11, 14].includes(dig(d.prestadorDoc).length)) faltam.push('documento do prestador (contratado)')
  if (!d.routeRouteCode || !d.routeTraceCode) faltam.push('roteiro e percurso cadastrados na Repom')
  if (!dig(d.ncm)) faltam.push('NCM da carga')
  if (!d.anttCodeType) faltam.push('tipo de carga ANTT')
  if (!d.frete || d.frete <= 0) faltam.push('valor do frete')
  if (d.pesoKg == null || d.pesoKg < 0) faltam.push('peso')
  if (d.valorCarga == null || d.valorCarga < 0) faltam.push('valor da carga')
  if (d.adiantamento == null || d.adiantamento < 0) faltam.push('adiantamento (use 0 se não houver)')
  if (!String(d.branchCode ?? '').trim()) faltam.push('código da filial na Repom')
  if (!d.cte?.serie || !d.cte?.numero || dig(d.cte?.chave).length !== 44) faltam.push('CT-e emitido (série, número e chave)')
  if (!d.placas?.length) faltam.push('placas')
  if (dig(d.motoristaCpf).length !== 11) faltam.push('CPF do motorista')
  if (!d.destinatario?.nome?.trim() || ![11, 14].includes(dig(d.destinatario?.documento).length)) faltam.push('destinatário')
  if (!d.entregaPrevista) faltam.push('data prevista de entrega')
  if (d.prestadorPJ !== true && !d.impostos) faltam.push('impostos do prestador pessoa física (SEST/SENAT/INSS/IRRF: regra pendente com o Alan)')
  if (faltam.length) return { contrato: null, faltam }
  return {
    faltam,
    contrato: {
      hiredNationalId: dig(d.prestadorDoc), operationIdentifier: d.operacaoId.replace(/-/g, '').slice(0, 20), cardNumber: 0, routeTraceCode: Number(d.routeTraceCode), routeRouteCode: Number(d.routeRouteCode),
      issueDate: d.emitidoEm ?? new Date().toISOString(), totalFreightValue: Number(d.frete), totalLoadWeight: Number(d.pesoKg), totalLoadValue: Number(d.valorCarga), advanceMoneyValue: Number(d.adiantamento),
      branchCode: String(d.branchCode), ncm: dig(d.ncm), anttCodeType: Number(d.anttCodeType),
      ...(d.ibgeOrigem ? { ibgeOrigem: d.ibgeOrigem } : {}), ...(d.ibgeDestino ? { ibgeDestino: d.ibgeDestino } : {}), ...(d.cepOrigem ? { cepOrigem: d.cepOrigem } : {}), ...(d.cepDestino ? { cepDestino: d.cepDestino } : {}),
      ...(d.distanciaKm != null ? { distanciaKm: d.distanciaKm } : {}),
      entrega: { esperadaEm: String(d.entregaPrevista), tipoLocal: 'Branch' }, motoristas: [{ cpf: dig(d.motoristaCpf), principal: true }],
      documentos: [{ tipo: 'CTE', serie: String(d.cte?.serie), numero: String(d.cte?.numero), chave: dig(d.cte?.chave), branchCode: String(d.branchCode) }],
      placas: d.placas as string[], destinatario: { documento: dig(d.destinatario?.documento), nome: String(d.destinatario?.nome).trim(), tipo: d.destinatario?.tipo ?? (dig(d.destinatario?.documento).length === 14 ? 'Company' : 'Person') },
      ...(d.impostos?.length ? { impostos: d.impostos } : {}), ...(d.piso ? { pisoFrete: d.piso } : {}),
    } as Omit<PedidoContratoFrete, 'identifier'>,
  }
}

// ---------- acompanhar o contrato (assíncrono) sem criar duplicado ----------
export const ESPERA_CONTRATO_MS = 30_000
export const INTERVALO_CONTRATO_MS = 3_000
/** Consulta o resultado até 30 s. NUNCA reemite: só chama `consultar`. Fica "processando" se a Repom ainda não terminou. */
export async function aguardarContrato(consultar: () => Promise<{ estado: 'emitido' | 'processando' | 'erro'; erro?: string }>, sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)), limiteMs = ESPERA_CONTRATO_MS, passoMs = INTERVALO_CONTRATO_MS): Promise<{ estado: 'emitido' | 'processando' | 'erro'; erro?: string; consultas: number }> {
  let gasto = 0
  let consultas = 0
  for (;;) {
    const r = await consultar()
    consultas++
    if (r.estado !== 'processando') return { ...r, consultas }
    if (gasto + passoMs > limiteMs) return { estado: 'processando', consultas }
    await sleep(passoMs)
    gasto += passoMs
  }
}

/** Cancelar CIOT: regra do sistema, até 24 h da emissão. */
export const PRAZO_CANCELAR_CIOT_MS = 24 * 3_600_000
export const podeCancelarCiot = (emitidoEm: string | null | undefined, agora = Date.now()) => {
  const t = emitidoEm ? new Date(emitidoEm).getTime() : NaN
  return Number.isFinite(t) && agora - t <= PRAZO_CANCELAR_CIOT_MS
}
