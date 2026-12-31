// Emissão de CIOT (conta 9520, repom-frete) e vale-pedágio (conta 9501, repom-vpo) a partir da operação.
// Só monta os pedidos e diz o que falta; quem emite é a Edge Function, que continua travada por REPOM_API_LIBERADA no Vault.
// Sem React e sem rede, para testar com: node --test gestor/test/repomEmissao.test.ts
import { calcularRetencoesFrete, type RegrasRetencao } from './retencoesFrete.ts'
import type { DetalheOperacao } from './operacaoDetalhe.ts'
import type { DadosDemo, LinhaDado } from './modoDemonstracao.ts'
import { faltaParaRepom } from '../../../supabase/functions/_shared/repomPreVoo.ts'

/** O que a Repom devolve sozinha (rota automática): nada disto é digitado. `erro` é o motivo exato quando não deu. */
export type ResolvidoRepom = {
  frete: { roteiro: number; percurso: number; filial: string } | { erro: string } | null
  vale: { roteiro: number; percurso: number } | { erro: string } | null
}
export const RESOLVIDO_VAZIO: ResolvidoRepom = { frete: null, vale: null }
const achouFrete = (r: ResolvidoRepom) => (r.frete && 'roteiro' in r.frete ? r.frete : null)
const achouVale = (r: ResolvidoRepom) => (r.vale && 'roteiro' in r.vale ? r.vale : null)
const erroDe = (x: { erro: string } | { roteiro: number } | null, padrao: string) => (x && 'erro' in x ? x.erro : padrao)

/** Tipo de carga ANTT (1 a 8, guia da Repom) a partir do texto da cotação ("Carga Geral" = 5). */
const TIPOS_ANTT: [RegExp, number][] = [[/granel s/i, 1], [/granel l/i, 2], [/frigor/i, 3], [/conteiner/i, 4], [/carga geral/i, 5], [/neogranel/i, 6], [/perigosa.*s[oó]lido/i, 7], [/perigosa.*l[ií]quido/i, 8]]
export function tipoCargaAntt(texto: string | null | undefined): number | null {
  const t = String(texto ?? '')
  return TIPOS_ANTT.find(([re]) => re.test(t))?.[1] ?? null
}
/** Série e número do documento vêm da própria chave de acesso de 44 dígitos (série nas posições 23-25, número em 26-34). */
export function serieNumeroDaChave(chave: string | null | undefined): { serie: string; numero: string } | null {
  const c = dig(chave)
  if (c.length !== 44) return null
  return { serie: String(Number(c.slice(22, 25))), numero: String(Number(c.slice(25, 34))) }
}

const dig = (v: unknown) => String(v ?? '').replace(/\D/g, '')
/** NCM tem 8 dígitos; se vierem vários juntos ("1234.56.78, 8765.43.21"), fica só o primeiro em vez de colar os números. */
export const primeiroNcm = (v: unknown): string => { const m = String(v ?? '').split(/[,;/\s]+/).map(dig).find((x) => x.length > 0) ?? ''; return m.length > 8 ? m.slice(0, 8) : m }
const num = (v: unknown): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))

/** `como` diz de onde puxar ou o que fazer para sanar. */
export type Falta = { id: string; texto: string; como: string; onde: 'dados' | 'repom' | 'config' }
/** `faltas` travam o botão; `avisos` (só no CIOT) são o cadastro do motorista, do contratado e do veículo que a Repom exige ANTES do contrato e que a tela não consegue ver lá: não travam. */
export type PedidoMontado<T> = { pedido: T | null; faltas: Falta[]; avisos?: string[] }

/** CPF sem exibir inteiro: ***.456.789-** (nada de CPF completo na tela da emissão). */
export function cpfMascarado(cpf: string | null | undefined): string | null {
  const c = dig(cpf)
  return c.length === 11 ? `***.${c.slice(3, 6)}.${c.slice(6, 9)}-**` : null
}

/** Campos que o pré-voo da Repom acusa e que o contrato já cobra como falta que trava; ficam de fora dos avisos para não repetir. */
const JA_TRAVA = new Set(['cpf', 'nome', 'prestador_documento', 'placa', 'veiculos', 'tipo_carga_antt', 'entrega_prevista', 'ncm', 'filial_repom'])
/**
 * O que a Repom pede para CADASTRAR contratado, motorista e veículo (guia: "cadastrar veículo, contratado, motorista e rota" antes do contrato).
 * O pedido do contrato só leva CPF, placa e documentos; o resto (RG, endereço, dependentes, RNTRC, nascimento, gênero, telefone) só importa se a pessoa
 * ainda não estiver cadastrada lá. A tela não consegue ver isso, então é aviso, não trava.
 */
export function avisosCadastroRepom(d: DetalheOperacao): string[] {
  const tit = d.titular ?? d.motorista
  const itens = faltaParaRepom({
    motorista: d.motorista as never,
    prestador: { documento: dig(tit?.cnpj) || dig(tit?.cpf) || null, rntrc: tit?.rntrc_numero ?? null, optante_simples_nacional: (tit as unknown as { optante_simples_nacional?: boolean | null } | null)?.optante_simples_nacional ?? null, nome: tit?.nome ?? null },
    veiculos: [
      ...(d.veiculo ? [{ placa: d.veiculo.placa, quantidade_eixos: d.veiculo.quantidade_eixos ?? null, e_reboque: false, tipo_veiculo: d.veiculo.tipo_veiculo ?? null }] : []),
      ...d.reboques.map((r) => ({ placa: r.placa, quantidade_eixos: r.quantidade_eixos ?? null, e_reboque: true, tipo_veiculo: r.tipo_veiculo ?? null })),
    ],
    operacao: { tipo_carga_antt: 5, entrega_prevista: 'x', ncm: '1', filial_repom: 'x' },
  })
  return itens.filter((i) => !JA_TRAVA.has(i.campo)).map((i) => i.mensagem.replace(/\.$/, ''))
}

/** A prévia que o servidor devolve para o CIOT traz CPF mascarado como "motorista" e "Roteiro X / percurso Y" como rota. Na tela mostramos nome, placas e cidades (só exibição: o hash da prévia não muda). */
export function previaParaTela<T extends { motorista: string; placa: string; carreta: string | null; rota: string }>(tipo: 'ciot' | 'vpo', p: T, t: DadosDemo): T {
  if (tipo !== 'ciot') return p
  const placas = t.veiculos.map((v) => v.placa).filter(Boolean)
  return {
    ...p,
    motorista: t.motorista.nome?.trim() || p.motorista,
    placa: placas.length ? placas.join(' + ') : p.placa,
    carreta: null,
    rota: t.rota.origem && t.rota.destino ? `${t.rota.origem} → ${t.rota.destino}` : p.rota,
  }
}

function eixos(d: DetalheOperacao): { tracao: number | null; carreta: number } {
  return { tracao: d.veiculo?.quantidade_eixos ?? null, carreta: d.reboques.reduce((s, r) => s + (r.quantidade_eixos ?? 0), 0) }
}
const F = (id: string, texto: string, como: string, onde: Falta['onde'] = 'dados'): Falta => ({ id, texto, como, onde })

/** Corpo de `repom-vpo` (acao previa/emitir), no formato PedidoVale sem o processoCodigoCliente (a função gera). */
export function montarVale(d: DetalheOperacao, r: ResolvidoRepom, usuario: string): PedidoMontado<{ pedido: Record<string, unknown>; valor: number; rota_descricao: string }> {
  const f: Falta[] = []
  const placa = d.veiculo?.placa?.replace(/\W/g, '').toUpperCase() ?? ''
  const e = eixos(d)
  const tit = d.titular ?? d.motorista
  const docTit = dig(tit?.cnpj) || dig(tit?.cpf)
  const cpfMot = dig(d.motorista?.cpf)
  const filial = dig(d.empresa.cnpj)
  const rota = achouVale(r)
  const valor = num(d.cotacao?.pedagio ?? null)
  if (placa.length !== 7) f.push(F('placa', 'Placa do cavalo.', 'Aloque o veículo na operação (aba Operação).'))
  if (e.tracao == null) f.push(F('eixos', 'Eixos do cavalo.', 'Preencha os eixos no cadastro do veículo.'))
  if (!tit?.nome || docTit.length < 11) f.push(F('transportador', 'Nome e documento do transportador (titular do veículo).', 'Complete o cadastro do titular em Cadastros.'))
  if (!d.motorista?.nome || cpfMot.length !== 11) f.push(F('motorista', 'Nome e CPF do motorista.', 'Complete o cadastro do motorista em Cadastros.'))
  if (filial.length !== 14) f.push(F('filial', 'CNPJ da RBR.', 'Preencha o CNPJ nos dados fiscais da empresa (parâmetros fiscais).', 'config'))
  if (valor == null || valor <= 0) f.push(F('valor', 'Valor do pedágio.', 'Recalcule a rota na cotação (a consulta da Repom grava o pedágio).'))
  if (!rota) f.push(F('rota', r.vale ? erroDe(r.vale, '') : 'Roteiro e percurso do vale.', r.vale ? 'A Repom não devolveu a rota. Se faltar o IBGE, refaça a rota na cotação.' : 'Buscando na Repom pela rota da cotação…', 'repom'))
  if (f.length) return { pedido: null, faltas: f }
  const carreta = d.reboques[0]?.placa?.replace(/\W/g, '').toUpperCase()
  return {
    faltas: [],
    pedido: {
      valor: valor!,
      rota_descricao: d.cotacao?.rota_descricao ?? `${d.cotacao?.cidade_origem ?? ''} → ${d.cotacao?.cidade_destino ?? ''}`.trim(),
      pedido: {
        placa, numeroEixos: e.tracao!, ...(carreta ? { carretaPlaca: carreta, carretaNumeroEixos: e.carreta } : {}),
        nomeTransportador: String(tit!.nome).slice(0, 100), documentoTransportador: docTit,
        nomeMotorista: String(d.motorista!.nome).slice(0, 50), documentoMotorista: cpfMot,
        cnpjFilial: filial, usuarioEmissao: usuario.slice(0, 50), roteiro: { roteiroCodigo: rota!.roteiro, percursoCodigo: rota!.percurso },
      },
    },
  }
}

/** Corpo de `repom-frete` (acao previa_contrato/emitir_contrato). Viagem digital (cartão 0): frete cai na conta digital Repom. */
/**
 * Quem calcula os impostos do frete do motorista pessoa física no CIOT (parametros_sistema 'repom_impostos').
 * Sem escolha gravada, o CIOT de pessoa física fica travado: não há padrão que emita.
 * {modo:'rbr'}: o TMS calcula os quatro (lib/retencoesFrete.ts, regra única, com data de vigência) e manda à emissora; se faltar regra,
 * confirmação do contador ou dado, trava e diz o que falta. {modo:'repom'}: a Repom calcula e não mandamos nada.
 */
export type ModoImpostos = 'rbr' | 'repom'
export type ConfigImpostos = { modo: ModoImpostos; regras?: RegrasRetencao | null; outrasCargasNoMes?: { frete: number; inssBase: number; inssRetido: number }[] }
export const configImpostosDe = (v: unknown): ConfigImpostos | null => {
  const m = String((v as { modo?: unknown } | null)?.modo ?? '').trim().toLowerCase()
  return m === 'rbr' || m === 'repom' ? { modo: m } : null
}
export type OpcoesContrato = {
  /** o NCM já resolvido pelo Fiscal (operação, depois NF-e, depois cotação); sem ele só olhamos a cotação e a operação, e a OP com NCM só na NF-e acusaria falta sem ter */
  ncm?: string | null
  impostos?: ConfigImpostos | null
  /** chave do CT-e que o Fiscal já mostra (tabela de CT-e); vale quando a linha de documentos da operação ainda não a trouxe */
  cteChave?: string | null
}
export function impostosDoContrato(d: DetalheOperacao, cfg: ConfigImpostos | null | undefined, agora = new Date()): { impostos?: { tipo: 'IRRF' | 'SEST' | 'SENAT' | 'INSS'; valor: number }[]; faltas: Falta[]; avisos: string[] } {
  const tit = d.titular ?? d.motorista
  if (dig(tit?.cnpj).length === 14) return { faltas: [], avisos: [] } // pessoa jurídica: sem retenção de autônomo
  if (!cfg) return { faltas: [F('impostos', 'Quem calcula os impostos do frete do motorista (RBR ou Repom).', 'Falta definir quem calcula os impostos (a RBR ou a Repom). Peça para gravar a escolha nos parâmetros do sistema; enquanto não houver, o CIOT de pessoa física não é emitido.', 'config')], avisos: [] }
  if (cfg.modo === 'repom') return { faltas: [], avisos: ['Os impostos do frete serão calculados pela Repom.'] }
  const c = d.condicao
  const competencia = String(c?.inss_competencia ?? '').slice(0, 7) || agora.toISOString().slice(0, 7)
  const calculada = !!c?.retencao_calculada_em
  const r = calcularRetencoesFrete({
    competencia, freteDaCarga: Number(c?.frete_bruto ?? c?.valor_total_contrato ?? 0), outrasCargasNoMes: cfg.outrasCargasNoMes ?? [], inssAplica: !!c?.retencao_aplica,
    inssRetido: calculada ? Number(c?.retencao_aplica ? c?.inss_retido : 0) || 0 : null, inssBase: calculada ? Number(c?.retencao_aplica ? c?.inss_base : 0) || 0 : null,
  }, cfg.regras)
  if (!r.ok) return { faltas: r.faltas.map((t, i) => F(`imposto_${i}`, t, 'O TMS não assume valor: resolva e confira de novo.', 'config')), avisos: [] }
  const v = r.valores!
  return {
    impostos: [{ tipo: 'IRRF', valor: v.irrf }, { tipo: 'SEST', valor: v.sest }, { tipo: 'SENAT', valor: v.senat }, { tipo: 'INSS', valor: v.inss }],
    faltas: [], avisos: ['Impostos calculados pelo TMS (confira a conta):', ...r.conta.map((l) => `${l.rotulo} ${brl(l.valor)}: ${l.formula}`), ...r.avisos],
  }
}

export function montarContrato(d: DetalheOperacao, r: ResolvidoRepom, agora = new Date(), opc: OpcoesContrato = {}): PedidoMontado<{ contrato: Record<string, unknown>; valor: number }> {
  const f: Falta[] = []
  const tit = d.titular ?? d.motorista
  const docTit = dig(tit?.cnpj) || dig(tit?.cpf)
  const cpfMot = dig(d.motorista?.cpf)
  const placas = [d.veiculo?.placa, ...d.reboques.map((x) => x.placa)].filter(Boolean).map((x) => String(x).replace(/\W/g, '').toUpperCase())
  const frete = num(d.condicao?.valor_total_contrato)
  const adiant = num(d.condicao?.valor_adiantamento) ?? 0
  const peso = num(d.operacao.peso_bruto)
  const valorCarga = num(d.operacao.valor_declarado_nfe)
  const ncm = primeiroNcm(opc.ncm || (d.cotacao?.ncms_produtos ?? [])[0] || d.operacao.ncm)
  const imp = impostosDoContrato(d, opc.impostos)
  f.push(...imp.faltas)
  const cte = d.documentos.find((x) => x.tipo === 'cte')
  const cteChave = dig(cte?.chave_acesso).length === 44 ? cte?.chave_acesso : opc.cteChave
  const cteSN = serieNumeroDaChave(cteChave)
  const nfChave = dig(d.cotacao?.nf_chave_acesso)
  const nfSN = serieNumeroDaChave(nfChave)
  const rota = achouFrete(r)
  const tipoAntt = tipoCargaAntt(d.cotacao?.tipo_carga)
  const entrega = d.operacao.entrega_prevista
  const cliente = d.cliente
  const docCli = dig(cliente?.cnpj) || dig(cliente?.cpf)
  if (docTit.length !== 11 && docTit.length !== 14) f.push(F('contratado', 'Documento do contratado (titular do veículo).', 'Complete o cadastro do titular em Cadastros.'))
  if (cpfMot.length !== 11) f.push(F('motorista', 'CPF do motorista.', 'Complete o cadastro do motorista em Cadastros.'))
  if (!placas.length) f.push(F('placa', 'Placa do cavalo.', 'Aloque o veículo na operação.'))
  if (frete == null || frete <= 0) f.push(F('frete', 'Valor do frete pago ao motorista.', 'Preencha as condições de pagamento da operação.'))
  if (peso == null) f.push(F('peso', 'Peso da carga.', 'Suba o XML da NF-e: o peso vem dela.'))
  if (valorCarga == null) f.push(F('valor_carga', 'Valor da carga.', 'Suba o XML da NF-e: o valor vem dela.'))
  if (!ncm) f.push(F('ncm', 'NCM da carga.', 'Suba o XML da NF-e ou informe na cotação.'))
  if (!entrega) f.push(F('entrega', 'Data prevista de entrega.', 'Preencha as datas previstas da operação.'))
  if (!cteSN) f.push(F('cte', 'CT-e autorizado (chave, série e número).', 'Emita o CT-e antes: a série e o número vêm da chave dele.'))
  if (docCli.length !== 11 && docCli.length !== 14) f.push(F('destinatario', 'Documento do cliente.', 'Complete o cadastro do cliente.'))
  if (tipoAntt == null) f.push(F('tipo', 'Tipo de carga ANTT.', `A cotação diz "${d.cotacao?.tipo_carga ?? 'sem tipo'}", que não bate com os tipos da ANTT. Ajuste o tipo de carga na cotação.`))
  if (!rota) f.push(F('rota', r.frete ? erroDe(r.frete, '') : 'Roteiro, percurso e filial do contrato.', r.frete ? 'Veja a mensagem acima: se for a filial, grave o código dela no Vault (REPOM_FRETE_FILIAL).' : 'Buscando na Repom pela rota da cotação…', 'repom'))
  const avisos = [...imp.avisos, 'Motorista sem conta digital Repom não trava a emissão: ele só consegue criar a conta depois que o CIOT sai. Depois de emitir, peça a ele para criar a conta antes de liberar o adiantamento.', ...avisosCadastroRepom(d)]
  if (f.length) return { pedido: null, faltas: f, avisos }
  const filial = rota!.filial
  return {
    faltas: [],
    avisos,
    pedido: {
      valor: frete!,
      contrato: {
        hiredNationalId: docTit, operationIdentifier: String(d.operacao.sequencia ?? d.operacao.id).slice(0, 30), cardNumber: 0,
        routeTraceCode: rota!.percurso, routeRouteCode: rota!.roteiro, issueDate: agora.toISOString(),
        ...(dig(d.cotacao?.ibge_origem).length === 7 && dig(d.cotacao?.ibge_destino).length === 7 ? { ibgeOrigem: dig(d.cotacao?.ibge_origem), ibgeDestino: dig(d.cotacao?.ibge_destino) } : {}),
        ...(num(d.cotacao?.distancia_km) != null ? { distanciaKm: num(d.cotacao?.distancia_km)!, pisoFrete: { distanceTravel: num(d.cotacao?.distancia_km)!, emptyReturn: !!d.cotacao?.incluir_volta, highPerformanceTransport: false, veichleComposition: false } } : {}),
        ...(imp.impostos ? { impostos: imp.impostos } : {}),
        totalFreightValue: frete!, totalLoadWeight: peso!, totalLoadValue: valorCarga!, advanceMoneyValue: Math.min(adiant, frete!),
        branchCode: filial, ncm, anttCodeType: tipoAntt!,
        entrega: { esperadaEm: new Date(entrega!).toISOString(), tipoLocal: 'DigitalPayment' },
        motoristas: [{ cpf: cpfMot, principal: true }],
        documentos: [
          { tipo: 'CTE', serie: cteSN!.serie, numero: cteSN!.numero, chave: dig(cteChave), branchCode: filial },
          ...(nfSN ? [{ tipo: 'NFe', serie: nfSN.serie, numero: nfSN.numero, chave: nfChave, branchCode: filial }] : []),
        ],
        placas,
        destinatario: { documento: docCli, nome: String(cliente?.razao_social ?? cliente?.nome_fantasia ?? ''), tipo: docCli.length === 14 ? 'Company' : 'Person' },
      },
    },
  }
}

export type RegistroRepom = { estado: 'pendente' | 'enviado' | 'emitido' | 'erro' | 'cancelado'; ciot?: string | null; idvpo?: string | null; codigo_viagem?: string | null; codigo_contrato?: string | null; valor?: number | null; erro?: string | null; confirmado_por?: string | null; confirmado_em?: string | null; emTeste?: boolean }

/** Prazo da ANTT para cancelar (CIOT 24 h, vale-pedágio 72 h), contado da confirmação. Depois dele só a Repom resolve. */
export function prazoCancelamento(tipo: 'ciot' | 'vpo', desde: string | null | undefined, agora = new Date()): { horas: number; ate: Date; vencido: boolean } | null {
  const t = desde ? new Date(desde).getTime() : NaN
  if (!Number.isFinite(t)) return null
  const horas = tipo === 'ciot' ? 24 : 72
  const ate = new Date(t + horas * 3_600_000)
  return { horas, ate, vencido: agora.getTime() > ate.getTime() }
}

export const ROTULO_ESTADO: Record<RegistroRepom['estado'], string> = { pendente: 'Pendente', enviado: 'Enviado, aguardando a Repom', emitido: 'Emitido', erro: 'Com erro', cancelado: 'Cancelado' }

/** 503 = integração desligada pela trava do Vault (esperado enquanto REPOM_API_LIBERADA = nao). */
export function interpretarRecusa(status: number | null, erro: string | null | undefined): { desligada: boolean; liberada: boolean; texto: string } {
  const desligada = status === 503 || /desligad/i.test(erro ?? '')
  // 404 "Não há contrato/vale..." só sai DEPOIS da trava (repomFluxos.ts): prova que a integração está liberada e que só não existe documento ainda.
  // 500, 403, rede (status null) ou 404 de outra origem (função não publicada) não provam nada.
  const liberada = !desligada && status === 404 && /^Não há (contrato|vale-pedágio|CIOT)/i.test((erro ?? '').trim())
  return desligada
    ? { desligada: true, liberada: false, texto: 'A integração com a Repom está desligada (trava de segurança). Nada foi enviado. Emita pelo portal da Repom ou peça ao Pedro para liberar.' }
    : { desligada: false, liberada, texto: erro?.trim() || 'A Repom não aceitou o pedido.' }
}

/** Vale e CIOT que já constam na operação e não saíram desta integração (lançados à mão). Cancelado ou "refazer" não conta: precisa de outro. */
export function lancadoPorFora(l: { ciot?: string | null; ciot_status?: string | null; vpo_idvpo?: string | null } | null | undefined, daRepom: { ciot: RegistroRepom | null; vpo: RegistroRepom | null }): { ciot: boolean; vpo: boolean } {
  const ciotVale = (l?.ciot ?? '').replace(/\D/g, '').length === 12 && !['cancelado', 'refazer_troca_veiculo'].includes(l?.ciot_status ?? '')
  return { ciot: ciotVale && !daRepom.ciot, vpo: !!l?.vpo_idvpo?.trim() && !daRepom.vpo }
}

export const nomeConfirmacaoValido = (nome: string) => nome.trim().length >= 3

// ---------- "O que enviamos e de onde vem" (mesma tabela da demonstração da efrete) ----------
const NI = 'não informado'
const brl = (n: number | null | undefined) => (n == null ? NI : n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }))
const ou = (v: string | number | null | undefined) => (v == null || v === '' ? NI : String(v))

/** Os mesmos dados da operação, no formato que a tabela da demonstração já usa. */
export function dadosDeDetalhe(d: DetalheOperacao, ncmResolvido?: string | null): DadosDemo {
  const c = d.cotacao
  const tit = d.titular ?? d.motorista
  return {
    contratante: { nome: d.empresa.razao_social ?? null, cnpj: d.empresa.cnpj ?? null },
    titular: { nome: tit?.nome ?? null, documento: tit?.cnpj ?? tit?.cpf ?? null, rntrc: tit?.rntrc_numero ?? null, pix: tit?.pix ?? null },
    motorista: { nome: d.motorista?.nome ?? null, cpf: d.motorista?.cpf ?? null, cnh: d.motorista?.cnh_numero_registro ?? null },
    veiculos: [...(d.veiculo ? [{ placa: d.veiculo.placa, eixos: d.veiculo.quantidade_eixos ?? null, cavalo: true }] : []), ...d.reboques.map((r) => ({ placa: r.placa, eixos: r.quantidade_eixos ?? null, cavalo: false }))],
    rota: { origem: c?.cidade_origem ? `${c.cidade_origem}/${c.uf_origem ?? '?'}` : null, destino: c?.cidade_destino ? `${c.cidade_destino}/${c.uf_destino ?? '?'}` : null, distanciaKm: c?.distancia_km != null ? Number(c.distancia_km) : null, ibgeOrigem: c?.ibge_origem ?? null, ibgeDestino: c?.ibge_destino ?? null },
    carga: { ncm: primeiroNcm(ncmResolvido || d.operacao.ncm || (c?.ncms_produtos ?? [])[0]) || null, pesoKg: d.operacao.peso_bruto != null ? Number(d.operacao.peso_bruto) : null },
    frete: { total: d.condicao?.valor_total_contrato != null ? Number(d.condicao.valor_total_contrato) : null, adiantamento: d.condicao?.valor_adiantamento != null ? Number(d.condicao.valor_adiantamento) : null },
    datas: { inicio: d.operacao.coleta_prevista ?? null, fim: d.operacao.entrega_prevista ?? null },
    numeroOperacao: null,
    vpo: { idvpo: d.ciotVpo?.vpo_idvpo ?? null, valor: null },
  }
}

export function linhasValeRepom(t: DadosDemo, r: ResolvidoRepom, pedagio: number | null): LinhaDado[] {
  const cav = t.veiculos.find((v) => v.cavalo)
  const eixos = t.veiculos.reduce((s, v) => s + (v.eixos ?? 0), 0)
  const v = achouVale(r)
  const rota = v ? `roteiro ${v.roteiro} / percurso ${v.percurso}` : r.vale ? 'não encontrada na Repom' : 'buscando na Repom…'
  return [
    { dado: 'Placa do cavalo', valor: ou(cav?.placa), origem: 'Cadastro' },
    { dado: 'Eixos', valor: eixos ? `${eixos} (cavalo + carretas)` : NI, origem: 'Cadastro' },
    { dado: 'Pontos da rota', valor: t.rota.origem && t.rota.destino ? `${t.rota.origem} → ${t.rota.destino}` : NI, origem: 'Cotação' },
    { dado: 'Rota na Repom', valor: rota, origem: 'Repom' },
    { dado: 'Transportador', valor: t.titular.nome ? `${t.titular.nome} · ${ou(t.titular.documento)}` : NI, origem: 'Cadastro' },
    { dado: 'Motorista', valor: t.motorista.nome ? `${t.motorista.nome} · ${cpfMascarado(t.motorista.cpf) ? `CPF ${cpfMascarado(t.motorista.cpf)}` : 'sem CPF no cadastro'}` : NI, origem: 'Cadastro' },
    { dado: 'Filial emissora', valor: t.contratante.cnpj ? `${ou(t.contratante.nome)} · ${t.contratante.cnpj}` : NI, origem: 'Cadastro' },
    { dado: 'Valor do vale', valor: pedagio != null ? `${brl(pedagio)} (pedágio da cotação)` : NI, origem: 'Repom' },
  ]
}

export function linhasCiotRepom(t: DadosDemo, r: ResolvidoRepom, extra: { tipoCarga?: string | null; cte?: string | null } = {}): LinhaDado[] {
  const fr = achouFrete(r)
  const adi = t.frete.adiantamento
  const saldo = t.frete.total != null && adi != null ? t.frete.total - adi : null
  return [
    { dado: 'Contratante', valor: t.contratante.nome ? `${t.contratante.nome} · ${ou(t.contratante.cnpj)}` : NI, origem: 'Cadastro' },
    { dado: 'Contratado e RNTRC', valor: t.titular.nome ? `${t.titular.nome} · RNTRC ${ou(t.titular.rntrc)}` : NI, origem: 'Cadastro' },
    { dado: 'Motorista', valor: t.motorista.nome ? `${t.motorista.nome} · ${cpfMascarado(t.motorista.cpf) ? `CPF ${cpfMascarado(t.motorista.cpf)}` : 'sem CPF no cadastro'} · ${t.motorista.cnh?.trim() ? 'CNH cadastrada' : 'sem CNH no cadastro'}` : NI, origem: 'Cadastro' },
    { dado: 'Veículos', valor: t.veiculos.length ? t.veiculos.map((v) => v.placa).join(' · ') : NI, origem: 'Operação' },
    { dado: 'Rota', valor: t.rota.origem && t.rota.destino ? `${t.rota.origem} → ${t.rota.destino}${t.rota.distanciaKm != null ? ` · ${t.rota.distanciaKm} km` : ''}` : NI, origem: 'Cotação' },
    { dado: 'Rota na Repom', valor: fr ? `roteiro ${fr.roteiro} / percurso ${fr.percurso}` : r.frete ? 'não encontrada na Repom' : 'buscando na Repom…', origem: 'Repom' },
    { dado: 'Carga', valor: t.carga.ncm ? `NCM ${t.carga.ncm}${t.carga.pesoKg != null ? ` · ${t.carga.pesoKg} kg` : ''}` : NI, origem: 'Cotação' },
    { dado: 'Frete e parcelas', valor: t.frete.total != null ? `${brl(t.frete.total)} · adiantamento ${brl(adi)} · saldo ${brl(saldo)}` : NI, origem: 'Cotação' },
    { dado: 'Pagamento', valor: 'conta digital Repom do contratado (viagem digital)', origem: 'Regra RBR' },
    { dado: 'Filial na Repom', valor: fr ? `filial ${fr.filial}` : NI, origem: 'Repom' },
    { dado: 'Tipo de carga ANTT', valor: extra.tipoCarga ?? NI, origem: 'Cotação' },
    { dado: 'CT-e (série e número)', valor: extra.cte ?? NI, origem: 'CT-e' },
  ]
}
