import { codigoCurto } from './painelOperacao.ts'

// Número único do serviço: o mesmo da cotação à operação (S-0412). Uma cotação que vira lote ganha sufixo por viagem (S-0412-1, S-0412-2).
// O número vem de cotacoes.numero_servico (migration 20261219-1000); a operação herda o da cotação de origem.
export function numeroServico(n: number | null | undefined): string {
  if (n == null || !Number.isInteger(n) || n < 1) return '—'
  return `S-${String(n).padStart(4, '0')}`
}

// Viagem do lote: `posicao` conta de 1 (pela coluna sequencia, ou pela ordem de criação se a sequência faltar). Viagem única fica sem sufixo.
export function numeroOperacao(n: number | null | undefined, posicao: number | null | undefined, totalNoLote: number): string {
  const base = numeroServico(n)
  if (base === '—' || totalNoLote <= 1 || !posicao || posicao < 1) return base
  return `${base}-${posicao}`
}

// Posição de cada operação dentro da cotação: quem tem `sequencia` usa ela; senão vale a ordem de criação.
export function posicoesDoLote<T extends { id: string; sequencia?: number | null; created_at: string }>(ops: T[]): Map<string, number> {
  const ordenadas = [...ops].sort((a, b) => (a.sequencia ?? Infinity) - (b.sequencia ?? Infinity) || a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id))
  return new Map(ordenadas.map((o, i) => [o.id, i + 1]))
}

// O que a tela mostra enquanto o número não chega: "…" (nunca o código OP antigo piscando). Só depois da leitura, sem cotação, cai no código curto.
export function numeroNaTela(id: string, guardados: Map<string, string>, terminou: boolean): string {
  return guardados.get(id) ?? (terminou ? codigoCurto(id) : '…')
}

// Termo digitado na busca que é um número de serviço: "S-0412", "s0412", "0412", "412" ou "S-0412-2" (o sufixo é ignorado: acha a cotação).
export function numeroDoTermo(termo: string): number | null {
  const m = termo.trim().match(/^s?-?\s*0*(\d{1,6})(?:-\d{1,3})?$/i)
  if (!m) return null
  const n = Number(m[1])
  return Number.isInteger(n) && n >= 1 ? n : null
}
