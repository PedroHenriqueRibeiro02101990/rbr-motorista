// Nome legível de um arquivo do Financeiro. XML e PDF de nota chegam com a chave de 44 números no nome: vira "NF-e nº 1234".
// Testes: node --test gestor/test/nomeDoArquivo.test.ts
const MODELO: Record<string, string> = { '55': 'NF-e', '57': 'CT-e', '58': 'MDF-e', '65': 'NFC-e', '67': 'CT-e OS' }

export function nomeDoArquivo(d: { descricao?: string | null; arquivo_nome?: string | null }): string {
  const nome = (d.descricao || d.arquivo_nome || '').trim()
  if (!nome) return 'Documento sem nome'
  const chave = nome.replace(/[\s.-]/g, '').match(/(?<!\d)\d{44}(?!\d)/)?.[0]
  if (!chave) return nome
  return `${MODELO[chave.slice(20, 22)] ?? 'Documento fiscal'} nº ${Number(chave.slice(25, 34))}`
}
