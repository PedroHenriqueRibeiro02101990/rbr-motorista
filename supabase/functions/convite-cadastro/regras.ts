// Convite de cadastro do motorista · regras puras (sem rede, sem banco). A página pública e a prévia usam as mesmas.
export const DOCUMENTOS = [
  { tipo: 'cnh', rotulo: 'CNH', dica: 'Aberta, frente e verso na mesma foto. Pode ser o PDF da CNH digital.', obrigatorio: true },
  { tipo: 'crlv_cavalo', rotulo: 'Documento do caminhão', dica: 'CRLV do cavalo ou do truck, do ano atual.', obrigatorio: true },
  { tipo: 'crlv_carreta', rotulo: 'Documento da carreta', dica: 'Só se você puxa carreta.', obrigatorio: false },
  { tipo: 'rntrc', rotulo: 'ANTT (RNTRC)', dica: 'Foto da carteirinha ou da tela da ANTT.', obrigatorio: false },
  { tipo: 'comprovante_residencia', rotulo: 'Comprovante de endereço', dica: 'Conta de luz, água ou telefone.', obrigatorio: false },
] as const
export type TipoConvite = (typeof DOCUMENTOS)[number]['tipo']
export const tipoValido = (t: unknown): t is TipoConvite => DOCUMENTOS.some((d) => d.tipo === t)
export const faltamObrigatorios = (enviados: string[]): string[] => DOCUMENTOS.filter((d) => d.obrigatorio && !enviados.includes(d.tipo)).map((d) => d.rotulo)

// Mudou o texto, muda a versão: o que a pessoa aceitou fica gravado inteiro junto do aceite.
export const TERMO = {
  versao: '2026-12-22',
  texto: 'Autorizo a RBR Cargo a usar os documentos e dados que enviei para fazer o meu cadastro e o do veículo, consultar a minha situação na ANTT, no Detran, na seguradora e na gerenciadora de risco, e emitir os documentos das viagens que eu fizer (contrato de frete, CIOT, vale-pedágio e MDF-e). Declaro que os documentos são verdadeiros e que posso enviar os do veículo. Posso pedir para ver, corrigir ou apagar meus dados falando com a RBR Cargo.',
}

export function conviteFechado(c: { revogado_em: string | null; concluido_em: string | null; expira_em: string }, agora: number): 'cancelado' | 'concluido' | 'vencido' | null {
  if (c.concluido_em) return 'concluido'
  if (c.revogado_em) return 'cancelado'
  return Date.parse(c.expira_em) < agora ? 'vencido' : null
}

export function cpfValido(v: unknown): boolean {
  const c = String(v ?? '').replace(/\D/g, '')
  if (c.length !== 11 || /^(\d)\1{10}$/.test(c)) return false
  const dv = (n: number) => {
    let s = 0
    for (let i = 0; i < n; i++) s += Number(c[i]) * (n + 1 - i)
    return ((s * 10) % 11) % 10
  }
  return dv(9) === Number(c[9]) && dv(10) === Number(c[10])
}

export function validarAceite(b: Record<string, unknown>): { ok: true; nome: string; cpf: string; pix: string | null } | { ok: false; erro: string } {
  const nome = String(b.nome ?? '').replace(/\s+/g, ' ').trim().slice(0, 120)
  if (nome.split(' ').length < 2 || nome.length < 5) return { ok: false, erro: 'Escreva seu nome completo.' }
  if (!cpfValido(b.cpf)) return { ok: false, erro: 'Confira o CPF: algum número está errado.' }
  if (b.aceito !== true) return { ok: false, erro: 'Marque que você autoriza o cadastro.' }
  return { ok: true, nome, cpf: String(b.cpf).replace(/\D/g, ''), pix: String(b.pix ?? '').trim().slice(0, 140) || null }
}

/** PDF ou foto em data URL. Confere os primeiros bytes: a extensão não vale nada. */
export const ARQUIVO_MAX_BYTES = 8 * 1024 * 1024
export function decodificarArquivo(b64: unknown): { ok: true; bytes: Uint8Array; tipo: string; ext: string } | { ok: false; erro: string } {
  if (typeof b64 !== 'string' || b64.length < 100) return { ok: false, erro: 'O arquivo não chegou. Tente de novo.' }
  const corpo = b64.replace(/^data:[^,]*,/, '').replace(/\s/g, '')
  if (corpo.length > Math.ceil((ARQUIVO_MAX_BYTES * 4) / 3) + 4) return { ok: false, erro: 'Arquivo muito grande. Mande até 8 MB.' }
  let bin: string
  try {
    bin = atob(corpo)
  } catch {
    return { ok: false, erro: 'Arquivo com defeito. Tente de novo.' }
  }
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0))
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return { ok: true, bytes, tipo: 'image/jpeg', ext: 'jpg' }
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return { ok: true, bytes, tipo: 'image/png', ext: 'png' }
  if (bin.startsWith('%PDF')) return { ok: true, bytes, tipo: 'application/pdf', ext: 'pdf' }
  return { ok: false, erro: 'Mande uma foto ou um PDF.' }
}
