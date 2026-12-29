// Perfil comercial: os dados de quem vende. A assinatura do e-mail é montada pelo banco (comercial_assinatura), a mesma que vai no envio.
import { db } from './prospeccaoDb'

export type Perfil = { pessoa_id: string; nome: string; cargo: string; telefone: string; whatsapp: string; email: string; frase: string; preenchido: boolean; assinatura: string | null; equipe: { id: string; nome: string }[] }
export type DadosPerfil = Pick<Perfil, 'nome' | 'cargo' | 'telefone' | 'whatsapp' | 'email' | 'frase'>

const chamar = async <T,>(nome: string, args: Record<string, unknown>): Promise<T> => {
  const { data, error } = await db.rpc(nome, args)
  if (error) throw new Error(/could not find the function|schema cache/i.test(error.message) ? 'O perfil comercial ainda não foi ligado no banco.' : error.message)
  return data as T
}
export const lerPerfil = (pessoa?: string) => chamar<Perfil>('comercial_perfil_ler', { p_pessoa: pessoa ?? null })
export const salvarPerfil = (pessoa: string, d: DadosPerfil) => chamar<string>('comercial_perfil_salvar', { p_pessoa: pessoa, p_dados: d })

/** Prévia enquanto a pessoa digita; mesma montagem do banco. */
export function previaAssinatura(d: DadosPerfil): string {
  const l = (s: string) => s.replace(/\s+/g, ' ').trim()
  const fones = [l(d.telefone) && `Tel. ${l(d.telefone)}`, l(d.whatsapp) && `WhatsApp ${l(d.whatsapp)}`].filter(Boolean).join(' | ')
  return [l(d.nome), [l(d.cargo), 'RBR Cargo'].filter(Boolean).join(' | '), fones, l(d.email).toLowerCase(), 'www.rbrcargo.com.br', l(d.frase)].filter(Boolean).join('\n')
}
