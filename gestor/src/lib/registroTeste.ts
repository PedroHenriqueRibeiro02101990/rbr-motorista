// Registro de teste (do Muse e dos nossos testes): marcado eh_teste no banco ou com o nome começando por TESTE.
// Some das listas do dia a dia; aparece com "Mostrar testes" ligado ou quando a pessoa digita "teste" na busca.
// Testes: node --test gestor/test/registroTeste.test.ts
export type ComNome = { eh_teste?: boolean | null; nome?: string | null; razao_social?: string | null; nome_fantasia?: string | null }

export function ehRegistroTeste(r: ComNome): boolean {
  return r.eh_teste === true || [r.nome, r.razao_social, r.nome_fantasia].some((n) => /^\s*\[?teste\b/i.test(n ?? ''))
}

export function escondeTeste(r: ComNome, mostrar: boolean, busca = ''): boolean {
  return !mostrar && !/teste/i.test(busca) && ehRegistroTeste(r)
}
