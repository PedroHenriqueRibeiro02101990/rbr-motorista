// Selo da lista/ficha pela MESMA consulta que o cartão de risco mostra (a view v_protesto_cliente casa o CNPJ só pelo texto exato
// e dava "não consultado" quando o cadastro tem pontuação e a consulta só dígitos).
export function seloDaConsulta(c: { created_at: string; tem_protesto: boolean | null; resultado?: { constamProtestos?: boolean | null } | null } | null, regra: { validade_dias: number } | null, agora = Date.now()): 'nao_consultado' | 'com_protesto' | 'consulta_antiga' | 'nada_consta' {
  if (!c) return 'nao_consultado'
  const consta = c.resultado?.constamProtestos ?? c.tem_protesto
  if (consta === true) return 'com_protesto'
  const feita = new Date(c.created_at).getTime()
  const dias = regra?.validade_dias ?? 30
  if (consta !== false || agora > feita + dias * 86_400_000) return 'consulta_antiga'
  return 'nada_consta'
}
