// Emissão de CIOT (conta 9520, repom-frete) e vale-pedágio (conta 9501, repom-vpo) a partir da operação.
// Só monta os pedidos e diz o que falta; quem emite é a Edge Function, que continua travada por REPOM_API_LIBERADA no Vault.
// Sem React e sem rede, para testar com: node --test gestor/test/repomEmissao.test.ts
import type { DetalheOperacao } from './operacaoDetalhe.ts'

export type EntradasManuais = { roteiro: string; percurso: string; filial: string; tipoCargaAntt: string; serieCte: string; valePercurso?: string; valeRoteiro?: string }
export const ENTRADAS_VAZIAS: EntradasManuais = { roteiro: '', percurso: '', filial: '', tipoCargaAntt: '', serieCte: '1', valeRoteiro: '', valePercurso: '' }

const dig = (v: unknown) => String(v ?? '').replace(/\D/g, '')
const num = (v: unknown): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))
const inteiro = (v: string) => (/^\d+$/.test(v.trim()) ? Number(v.trim()) : null)

export type Falta = { id: string; texto: string; onde: 'dados' | 'manual' }
export type PedidoMontado<T> = { pedido: T | null; faltas: Falta[] }

function eixos(d: DetalheOperacao): { tracao: number | null; carreta: number } {
  return { tracao: d.veiculo?.quantidade_eixos ?? null, carreta: d.reboques.reduce((s, r) => s + (r.quantidade_eixos ?? 0), 0) }
}

/** Corpo de `repom-vpo` (acao previa/emitir), no formato PedidoVale sem o processoCodigoCliente (a função gera). */
export function montarVale(d: DetalheOperacao, m: EntradasManuais, usuario: string): PedidoMontado<{ pedido: Record<string, unknown>; valor: number; rota_descricao: string }> {
  const f: Falta[] = []
  const placa = d.veiculo?.placa?.replace(/\W/g, '').toUpperCase() ?? ''
  const e = eixos(d)
  const tit = d.titular ?? d.motorista
  const docTit = dig(tit?.cnpj) || dig(tit?.cpf)
  const cpfMot = dig(d.motorista?.cpf)
  const filial = dig(d.empresa.cnpj)
  const roteiro = inteiro(m.valeRoteiro ?? '')
  const percurso = inteiro(m.valePercurso ?? '')
  const valor = num(d.cotacao?.pedagio ?? null)
  if (placa.length !== 7) f.push({ id: 'placa', texto: 'Placa do cavalo.', onde: 'dados' })
  if (e.tracao == null) f.push({ id: 'eixos', texto: 'Eixos do cavalo.', onde: 'dados' })
  if (!tit?.nome || docTit.length < 11) f.push({ id: 'transportador', texto: 'Nome e documento do transportador (titular do veículo).', onde: 'dados' })
  if (!d.motorista?.nome || cpfMot.length !== 11) f.push({ id: 'motorista', texto: 'Nome e CPF do motorista.', onde: 'dados' })
  if (filial.length !== 14) f.push({ id: 'filial', texto: 'CNPJ da RBR nos dados da empresa.', onde: 'dados' })
  if (roteiro == null || percurso == null) f.push({ id: 'rota', texto: 'Roteiro e percurso do vale na Repom (conta 9501).', onde: 'manual' })
  if (valor == null || valor <= 0) f.push({ id: 'valor', texto: 'Valor do pedágio da cotação.', onde: 'dados' })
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
        cnpjFilial: filial, usuarioEmissao: usuario.slice(0, 50), roteiro: { roteiroCodigo: roteiro!, percursoCodigo: percurso! },
      },
    },
  }
}

/** Corpo de `repom-frete` (acao previa_contrato/emitir_contrato). Viagem digital (cartão 0): frete cai na conta digital Repom. */
export function montarContrato(d: DetalheOperacao, m: EntradasManuais, agora = new Date()): PedidoMontado<{ contrato: Record<string, unknown>; valor: number }> {
  const f: Falta[] = []
  const tit = d.titular ?? d.motorista
  const docTit = dig(tit?.cnpj) || dig(tit?.cpf)
  const cpfMot = dig(d.motorista?.cpf)
  const placas = [d.veiculo?.placa, ...d.reboques.map((r) => r.placa)].filter(Boolean).map((p) => String(p).replace(/\W/g, '').toUpperCase())
  const frete = num(d.condicao?.valor_total_contrato)
  const adiant = num(d.condicao?.valor_adiantamento) ?? 0
  const peso = num(d.operacao.peso_bruto)
  const valorCarga = num(d.operacao.valor_declarado_nfe)
  const ncm = dig((d.cotacao?.ncms_produtos ?? [])[0] ?? d.operacao.ncm)
  const cte = d.documentos.find((x) => x.tipo === 'cte')
  const nfChave = dig(d.cotacao?.nf_chave_acesso)
  const roteiro = inteiro(m.roteiro)
  const percurso = inteiro(m.percurso)
  const tipoAntt = inteiro(m.tipoCargaAntt)
  const entrega = d.operacao.entrega_prevista
  const cliente = d.cliente
  const docCli = dig(cliente?.cnpj) || dig(cliente?.cpf)
  if (docTit.length !== 11 && docTit.length !== 14) f.push({ id: 'contratado', texto: 'Documento do contratado (titular do veículo).', onde: 'dados' })
  if (cpfMot.length !== 11) f.push({ id: 'motorista', texto: 'CPF do motorista.', onde: 'dados' })
  if (!placas.length) f.push({ id: 'placa', texto: 'Placa do cavalo.', onde: 'dados' })
  if (frete == null || frete <= 0) f.push({ id: 'frete', texto: 'Valor do frete pago ao motorista.', onde: 'dados' })
  if (peso == null) f.push({ id: 'peso', texto: 'Peso da carga.', onde: 'dados' })
  if (valorCarga == null) f.push({ id: 'valor_carga', texto: 'Valor da carga (NF-e).', onde: 'dados' })
  if (!ncm) f.push({ id: 'ncm', texto: 'NCM da carga.', onde: 'dados' })
  if (!entrega) f.push({ id: 'entrega', texto: 'Data prevista de entrega.', onde: 'dados' })
  if (!cte?.chave_acesso || !cte.numero_documento) f.push({ id: 'cte', texto: 'CT-e autorizado com chave e número.', onde: 'dados' })
  if (docCli.length !== 11 && docCli.length !== 14) f.push({ id: 'destinatario', texto: 'Documento do cliente.', onde: 'dados' })
  if (roteiro == null || percurso == null) f.push({ id: 'rota', texto: 'Roteiro e percurso do frete na Repom (conta 9520).', onde: 'manual' })
  if (!m.filial.trim()) f.push({ id: 'filial', texto: 'Código da filial na Repom.', onde: 'manual' })
  if (tipoAntt == null || tipoAntt < 1) f.push({ id: 'tipo', texto: 'Tipo de carga ANTT (1 a 8).', onde: 'manual' })
  if (f.length) return { pedido: null, faltas: f }
  const filial = m.filial.trim()
  return {
    faltas: [],
    pedido: {
      valor: frete!,
      contrato: {
        hiredNationalId: docTit, operationIdentifier: String(d.operacao.sequencia ?? d.operacao.id).slice(0, 30), cardNumber: 0,
        routeTraceCode: percurso!, routeRouteCode: roteiro!, issueDate: agora.toISOString(),
        totalFreightValue: frete!, totalLoadWeight: peso!, totalLoadValue: valorCarga!, advanceMoneyValue: Math.min(adiant, frete!),
        branchCode: filial, ncm, anttCodeType: tipoAntt!,
        entrega: { esperadaEm: new Date(entrega!).toISOString(), tipoLocal: 'DigitalPayment' },
        motoristas: [{ cpf: cpfMot, principal: true }],
        documentos: [
          { tipo: 'CTE', serie: m.serieCte.trim() || '1', numero: String(cte!.numero_documento), chave: dig(cte!.chave_acesso), branchCode: filial },
          ...(nfChave.length === 44 ? [{ tipo: 'NFe', serie: '1', numero: nfChave.slice(25, 34).replace(/^0+/, '') || '0', chave: nfChave, branchCode: filial }] : []),
        ],
        placas,
        destinatario: { documento: docCli, nome: String(cliente?.razao_social ?? cliente?.nome_fantasia ?? ''), tipo: docCli.length === 14 ? 'Company' : 'Person' },
      },
    },
  }
}

export type RegistroRepom = { estado: 'pendente' | 'enviado' | 'emitido' | 'erro' | 'cancelado'; ciot?: string | null; idvpo?: string | null; codigo_viagem?: string | null; codigo_contrato?: string | null; valor?: number | null; erro?: string | null; confirmado_por?: string | null; confirmado_em?: string | null; emTeste?: boolean }

export const ROTULO_ESTADO: Record<RegistroRepom['estado'], string> = { pendente: 'Pendente', enviado: 'Enviado, aguardando a Repom', emitido: 'Emitido', erro: 'Com erro', cancelado: 'Cancelado' }

/** 503 = integração desligada pela trava do Vault (esperado enquanto REPOM_API_LIBERADA = nao). */
export function interpretarRecusa(status: number | null, erro: string | null | undefined): { desligada: boolean; texto: string } {
  const desligada = status === 503 || /desligad/i.test(erro ?? '')
  return desligada
    ? { desligada: true, texto: 'A integração com a Repom está desligada (trava de segurança). Nada foi enviado. Emita pelo portal da Repom ou peça ao Pedro para liberar.' }
    : { desligada: false, texto: erro?.trim() || 'A Repom não aceitou o pedido.' }
}

export const nomeConfirmacaoValido = (nome: string) => nome.trim().length >= 3
