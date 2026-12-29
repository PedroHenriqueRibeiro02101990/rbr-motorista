// F04 · Busca global: limpeza do termo e texto dos resultados ocultos. Regras puras.
export const MIN_BUSCA = 3

// Tira curingas do LIKE e espaços sobrando; devolve null se for curto demais para buscar.
export function termoDeBusca(bruto: string): string | null {
  const t = bruto.replace(/[\\%_,()"]/g, '').replace(/\s+/g, ' ').trim()
  return t.length >= MIN_BUSCA ? t : null
}

// O que a pessoa não vê = o que existe menos o que as políticas deixaram aparecer (nunca negativo).
export function ocultos(total: number, vistos: number): number {
  return Math.max(0, total - vistos)
}

export function textoOcultos(n: number): string | null {
  if (n <= 0) return null
  return n === 1 ? '1 resultado oculto pela sua função' : `${n} resultados ocultos pela sua função`
}

type DocBusca = { operacao_id: string; tipo: string; status: string; numero_documento: string | null }
const NOME_DOC: Record<string, string> = { cte: 'CT-e', mdfe: 'MDF-e', nfse: 'NFS-e', ciot: 'CIOT', vpo: 'Vale-pedágio', atm: 'Seguro' }
const ORDEM_DOC = Object.keys(NOME_DOC)

/** Uma linha por operação no resultado do Fiscal, com os documentos dela pelo nome ("CT-e 31, MDF-e 18"). Cancelado não entra. */
export function documentosPorOperacao(docs: DocBusca[]): { operacaoId: string; texto: string; comErro: boolean }[] {
  const por = new Map<string, DocBusca[]>()
  for (const d of docs) if (NOME_DOC[d.tipo] && d.status !== 'cancelado') por.set(d.operacao_id, [...(por.get(d.operacao_id) ?? []), d])
  return [...por].map(([operacaoId, l]) => ({
    operacaoId,
    texto: l.sort((a, b) => ORDEM_DOC.indexOf(a.tipo) - ORDEM_DOC.indexOf(b.tipo)).map((d) => (d.status === 'emitido' ? `${NOME_DOC[d.tipo]}${d.numero_documento && ['cte', 'mdfe', 'nfse'].includes(d.tipo) ? ` ${d.numero_documento}` : ''}` : `${NOME_DOC[d.tipo]} ${d.status === 'erro' || d.status === 'bloqueado' ? 'com erro' : 'pendente'}`)).join(', '),
    comErro: l.some((d) => d.status === 'erro' || d.status === 'bloqueado'),
  }))
}
