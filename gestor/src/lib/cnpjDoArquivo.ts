// Descobre de que empresa é o documento (cartão CNPJ, contrato social, nota ou CT-e) só pelo texto. Regra pura; quem abre o arquivo é lerArquivoEmpresa.
import { cnpjValido } from '../../../shared/documento.ts'

export interface EmpresaAchada { cnpj: string; nome: string | null }
const so = (v: string) => v.replace(/\D/g, '')

/** CNPJs válidos do texto, sem repetir e sem os da própria RBR. O cartão CNPJ fala de uma empresa só: vale a primeira. */
export function empresasDoTexto(texto: string, ignorar: string[] = []): EmpresaAchada[] {
  const fora = new Set(ignorar.map(so))
  const achadas: EmpresaAchada[] = []
  const por = (cnpj: string, nome: string | null) => {
    if (cnpj.length !== 14 || !cnpjValido(cnpj) || fora.has(cnpj)) return
    const ja = achadas.find((a) => a.cnpj === cnpj)
    if (!ja) achadas.push({ cnpj, nome })
    else ja.nome ??= nome
  }
  if (/<\?xml|<(nfeProc|NFe|cteProc|CTe|CompNfse|Nfse)\b/i.test(texto)) {
    for (const m of texto.matchAll(/<CNPJ>(\d{14})<\/CNPJ>(?:(?!<CNPJ>)[\s\S]){0,400}?<(?:xNome|RazaoSocial|xRazaoSocial)>([^<]{2,120})</gi)) por(m[1], m[2].replace(/&amp;/g, '&').trim())
    for (const m of texto.matchAll(/<Cnpj>(\d{14})<\/Cnpj>/gi)) por(m[1], null)
    return achadas
  }
  for (const m of texto.matchAll(/(?<!\d)\d{2}\.?\d{3}\.?\d{3}\s?\/\s?\d{4}\s?-?\s?\d{2}(?!\d)/g)) por(so(m[0]), null)
  return /COMPROVANTE DE INSCRI[CÇ][AÃ]O E DE SITUA[CÇ][AÃ]O CADASTRAL/i.test(texto) ? achadas.slice(0, 1) : achadas
}
