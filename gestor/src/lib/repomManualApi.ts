// CIOT e vale-pedágio: dois caminhos sempre à vista (pela API da Repom e à mão) sem criar documento em dobro.
// Só decide o que a tela mostra e o que ela exige antes de gravar. Sem React e sem rede: node --test gestor/test/repomManualApi.test.ts
import type { RegistroRepom } from './repomEmissao.ts'

export type DocRepom = 'ciot' | 'vpo'
export type EsteiraNumeros = { ciot?: string | null; ciot_status?: string | null; vpo_idvpo?: string | null } | null | undefined

const dig = (v: unknown) => String(v ?? '').replace(/\D/g, '')
const NOME = { ciot: 'CIOT', vpo: 'vale-pedágio' } as const

/** Há número gravado na esteira (de qualquer origem). CIOT cancelado não conta. */
export function temNumero(doc: DocRepom, e: EsteiraNumeros): boolean {
  if (!e) return false
  if (doc === 'vpo') return String(e.vpo_idvpo ?? '').trim() !== ''
  return dig(e.ciot).length >= 12 && !['cancelado', 'refazer_troca_veiculo'].includes(e.ciot_status ?? '')
}

/** O contrato/vale emitido pela API é o mesmo número que está na esteira? */
export function mesmoNumero(doc: DocRepom, e: EsteiraNumeros, r: RegistroRepom | null): boolean {
  if (!e || !r) return false
  if (doc === 'vpo') return String(r.idvpo ?? '').trim() !== '' && String(r.idvpo).trim() === String(e.vpo_idvpo ?? '').trim()
  const a = dig(e.ciot).slice(0, 12)
  return a.length === 12 && dig(r.ciot).startsWith(a)
}

export type AvisoManual = { titulo: string; texto: string; /** a pessoa tem de marcar "conferi no portal" antes de gravar */ exigeConfirmar: boolean }
export type Situacao = {
  /** número lançado à mão e nenhum emitido pela API com o mesmo número */
  manual: boolean
  /** pode emitir pela API (o servidor ainda tem a trava e o limite dele) */
  apiLiberada: boolean
  motivoApi: string | null
  /** dois documentos diferentes: o da mão e o que a API emitiu. Mandar conferir no portal. */
  divergente: string | null
  /** o que a tela do lançamento à mão avisa e exige */
  aviso: AvisoManual | null
}

export function situacaoDocumento(doc: DocRepom, esteira: EsteiraNumeros, registro: RegistroRepom | null): Situacao {
  const nome = NOME[doc]
  const tem = temNumero(doc, esteira)
  const apiEmitido = registro?.estado === 'emitido'
  const igual = mesmoNumero(doc, esteira, registro)
  const manual = tem && !igual
  const divergente = manual && apiEmitido
    ? `Atenção: a Repom emitiu um ${nome} pela API (${doc === 'ciot' ? registro?.ciot : registro?.idvpo}) diferente do que foi lançado à mão. Pode haver ${doc === 'ciot' ? 'dois CIOT' : 'dois vales'} para a mesma carga. Confira no portal da Repom e cancele o que não vale. O sistema manteve o número lançado à mão.`
    : null
  const motivoApi = manual ? `O ${nome} já foi lançado à mão. A API fica bloqueada para esta carga, para não gerar documento em dobro.` : null

  let aviso: AvisoManual | null = null
  if (!manual) {
    if (registro?.estado === 'enviado') aviso = { titulo: 'Há um envio à Repom sem resposta', texto: `Pode já existir um ${nome} na Repom para esta carga. Antes de lançar à mão, confira no portal da Repom. Se ele existir, lance o número que está lá.`, exigeConfirmar: true }
    else if (apiEmitido) aviso = { titulo: `O ${nome} já foi emitido pela API`, texto: `Lançar outro à mão cria ${nome} em dobro. Só continue se o emitido pela API foi cancelado na Repom.`, exigeConfirmar: true }
    else if (registro?.estado === 'erro') aviso = { titulo: 'A API deu erro nesta carga', texto: `Quase sempre nada saiu. Mesmo assim, confira no portal da Repom se o ${nome} não foi criado antes de lançar à mão.`, exigeConfirmar: true }
  }
  return { manual, apiLiberada: !manual, motivoApi, divergente, aviso }
}

/** Texto do aviso de saldo antes de emitir ou pagar. O saldo da Repom fica quase zero de propósito: não é erro. */
export type ContaSaldo = '9520' | '9501'
export function avisoSaldo(conta: ContaSaldo, valor: number | null | undefined): { precisa: boolean; conta: ContaSaldo; titulo: string; texto: string; confirmar: string } | null {
  if (valor == null || !Number.isFinite(valor) || valor <= 0) return null
  const r = valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
  const nome = conta === '9520' ? 'conta Frete (9520)' : 'conta Vale-pedágio (9501)'
  return { precisa: true, conta, titulo: `Precisa de ${r} na ${nome} antes de confirmar`, texto: 'A Repom só executa se houver saldo na conta. Coloque o valor (Pix para a Repom) e depois confirme.', confirmar: 'Já coloquei o saldo' }
}
