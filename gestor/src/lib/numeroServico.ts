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
