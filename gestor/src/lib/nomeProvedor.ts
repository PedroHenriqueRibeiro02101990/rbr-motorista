/** Quem emite o documento, com o nome que a equipe conhece (o banco guarda "focusnfe", "atm"...). */
const NOMES: Record<string, string> = { focusnfe: 'Focus NFe', focus: 'Focus NFe', atm: 'AT&M', efrete: 'e-Frete', repom: 'Repom', manual: 'lançamento manual', qualp: 'QualP' }
export const nomeProvedor = (p: string | null | undefined): string => (p ? NOMES[p.toLowerCase().replace(/[\s_-]/g, '')] ?? p : 'não informado')
