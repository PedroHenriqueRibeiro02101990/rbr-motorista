// Executa uma ação de dinheiro/cadastro da Repom e devolve o que a tela precisa dizer, sem React.
// Cobre os três jeitos de dar errado: a função recusa, a rede/função demora demais, ou a Repom responde "recebi" sem confirmar (incerto).
// Nada é reenviado sozinho: a resposta incerta manda a pessoa usar "Consultar".
import { interpretarRecusa, type RegistroRepom } from './repomEmissao.ts'
import { pedidoAutorizacao, pedidoQuitacao, type DocQuitacao } from './repomPagamento.ts'
import type { PedidoAcao } from '../components/repom/PagamentoRepom.tsx'

export type RespostaFuncao = { status: number | null; corpo: { ok?: boolean; erro?: string; registro?: RegistroRepom; dados?: unknown; incerto?: boolean } }
export type Chamar = (funcao: 'repom-frete' | 'repom-vpo', corpo: Record<string, unknown>) => Promise<RespostaFuncao>
export type ResultadoAcao = { ok: boolean; texto: string; incerta?: boolean; desligada?: boolean; liberada?: boolean }

export const LIMITE_MS = 30_000

/** Corta a espera: a Repom às vezes demora; a tela não pode ficar presa nem deixar clicar de novo achando que falhou. */
export function comLimite<T>(p: Promise<T>, ms = LIMITE_MS): Promise<T | 'demorou'> {
  return new Promise((res, rej) => {
    const t = setTimeout(() => res('demorou'), ms)
    p.then((v) => { clearTimeout(t); res(v) }, (e) => { clearTimeout(t); rej(e) })
  })
}

const SUCESSO: Record<PedidoAcao['acao'], string> = {
  autorizar_adiantamento: 'Adiantamento autorizado na Repom.',
  autorizar_saldo: 'Pagamento do saldo autorizado na Repom.',
  quitar: 'Viagem quitada na Repom.',
  consultar: 'Consultado agora na Repom.',
  desfazer_autorizacao: 'Agendamento desfeito na Repom.',
  desfazer_quitacao: 'Quitação desfeita na Repom.',
}

export function pedidoParaFuncao(p: PedidoAcao, ctx: { operacaoId: string; filial: string | null; valorAdiantamento: number | null; valorSaldo: number | null; nome: string; agora: Date }): { corpo: Record<string, unknown> | null; erro: string | null } {
  const confirmacao = { nome: ctx.nome, em: ctx.agora.toISOString() }
  const base = { operacao_id: ctx.operacaoId, usuario: ctx.nome, confirmacao }
  switch (p.acao) {
    case 'autorizar_adiantamento':
    case 'autorizar_saldo': {
      const a = pedidoAutorizacao(ctx.filial, p.data ?? '', ctx.agora)
      if (!a.dados) return { corpo: null, erro: a.erro }
      const valor = p.acao === 'autorizar_adiantamento' ? ctx.valorAdiantamento : ctx.valorSaldo
      if (!(valor != null && valor > 0)) return { corpo: null, erro: 'Não há valor a pagar nesta etapa.' }
      return { corpo: { ...base, acao: 'autorizar_pagamento', valor, dados: { ...a.dados, finalidade: p.acao === 'autorizar_adiantamento' ? 'adiantamento' : 'saldo' } }, erro: null }
    }
    case 'quitar': {
      const q = pedidoQuitacao(ctx.filial, p.peso ?? null, (p.documentos ?? []) as DocQuitacao[])
      if (!q.dados) return { corpo: null, erro: q.erro }
      return { corpo: { ...base, acao: 'quitar', valor: ctx.valorSaldo ?? 0, dados: q.dados }, erro: null }
    }
    case 'consultar': return { corpo: { operacao_id: ctx.operacaoId, acao: 'consultar_pagamento' }, erro: null }
    case 'desfazer_autorizacao': return { corpo: { ...base, acao: 'cancelar_autorizacao', dados: { branchCode: ctx.filial ?? '' } }, erro: null }
    case 'desfazer_quitacao': return { corpo: { ...base, acao: 'cancelar_quitacao' }, erro: null }
  }
}

export async function executarAcaoPagamento(chamar: Chamar, p: PedidoAcao, ctx: Parameters<typeof pedidoParaFuncao>[1], limiteMs = LIMITE_MS): Promise<ResultadoAcao> {
  const m = pedidoParaFuncao(p, ctx)
  if (!m.corpo) return { ok: false, texto: m.erro ?? 'Faltam dados para esta ação.' }
  let r: RespostaFuncao | 'demorou'
  try { r = await comLimite(chamar('repom-frete', m.corpo), limiteMs) } catch {
    return { ok: false, texto: 'Não consegui falar com o servidor agora. Nada foi confirmado: use Consultar antes de tentar de novo.', incerta: true }
  }
  if (r === 'demorou') return { ok: false, incerta: true, texto: 'A Repom está demorando. O pedido pode ter ido: use Consultar antes de tentar de novo. Nada é reenviado sozinho.' }
  const rec = interpretarRecusa(r.status, r.corpo.erro)
  if (rec.desligada) return { ok: false, desligada: true, texto: rec.texto }
  if (!r.corpo.ok) return { ok: false, liberada: rec.liberada, texto: rec.texto, incerta: !!r.corpo.incerto }
  if (r.status === 202 || r.corpo.incerto || r.corpo.registro?.estado === 'enviado') return { ok: true, incerta: true, liberada: true, texto: 'A Repom recebeu o pedido mas ainda não confirmou. Use Consultar em instantes; nada é reenviado sozinho.' }
  return { ok: true, liberada: true, texto: SUCESSO[p.acao] }
}
