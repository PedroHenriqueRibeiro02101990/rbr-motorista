// Link que o motorista recebe para mandar os documentos, assinar e autorizar o cadastro. Regras puras em supabase/functions/convite-cadastro/regras.ts.
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '@rbr/shared/supabaseClient'
import { DOCUMENTOS } from '../../../supabase/functions/convite-cadastro/regras.ts'
import { avisarMudanca } from './aoVivo'
import { linkWhatsApp } from './linkMotorista'

const db = supabase as unknown as SupabaseClient // tabelas e funções fora dos tipos gerados
const PREVIA = import.meta.env.VITE_DEMO === 'true'

export interface Convite {
  id: string; codigo: string; nome: string; celular: string | null; criado_em: string; expira_em: string; aberto_em: string | null
  pix: string | null; aceite_nome: string | null; aceite_cpf: string | null; aceite_texto: string | null; aceite_ip: string | null; assinatura_path: string | null; concluido_em: string | null
  cadastro_convites_arquivos: { tipo: string; path: string }[]
}
export const urlDoConvite = (codigo: string) => `${window.location.origin}/c/${codigo}`

export async function lerConvites(): Promise<Convite[]> {
  const { data, error } = await db.from('cadastro_convites').select('id, codigo, nome, celular, criado_em, expira_em, aberto_em, pix, aceite_nome, aceite_cpf, aceite_texto, aceite_ip, assinatura_path, concluido_em, cadastro_convites_arquivos(tipo, path)')
    .is('conferido_em', null).is('revogado_em', null).order('concluido_em', { ascending: false, nullsFirst: false }).order('criado_em', { ascending: false }).limit(50)
  if (error) throw error
  return (data ?? []) as unknown as Convite[]
}
export async function criarConvite(nome: string, celular: string): Promise<string> {
  const { data, error } = await db.rpc('convite_cadastro_criar', { p_nome: nome, p_celular: celular || null })
  if (error) throw error
  avisarMudanca()
  return String(data)
}
export async function acaoConvite(id: string, acao: 'renovar' | 'cancelar' | 'conferido', pessoa?: string | null) {
  const { error } = await db.rpc('convite_cadastro_acao', { p_convite: id, p_acao: acao, p_pessoa: pessoa ?? null })
  if (error) throw error
  avisarMudanca()
}
export const mensagemConvite = (nome: string, codigo: string) =>
  `Oi, ${nome.trim().split(/\s+/)[0]}! Aqui é da RBR Cargo. Para fazer o seu cadastro, abra este link, tire foto da CNH e do documento do caminhão e assine com o dedo. Leva uns 3 minutos: ${urlDoConvite(codigo)}`
/** Chamar dentro do clique, com a janela já aberta: senão o navegador bloqueia. */
export function abrirWhatsAppConvite(janela: Window | null, nome: string, celular: string, codigo: string) {
  if (PREVIA) return
  const url = linkWhatsApp(celular, mensagemConvite(nome, codigo))
  if (janela) janela.location.href = url
  else window.location.href = url
}
export const janelaDoClique = () => (PREVIA ? null : window.open('', '_blank'))

export function situacaoConvite(c: Convite, agora: number): { texto: string; tom: 'pronto' | 'andando' | 'vencido' } {
  if (c.concluido_em) return { texto: 'Mandou tudo e assinou. Falta você conferir.', tom: 'pronto' }
  if (Date.parse(c.expira_em) < agora) return { texto: 'O link venceu.', tom: 'vencido' }
  const n = c.cadastro_convites_arquivos.length
  if (n) return { texto: `Mandou ${n} de ${DOCUMENTOS.length} documentos, falta terminar.`, tom: 'andando' }
  return { texto: c.aberto_em ? 'Abriu o link, ainda não mandou nada.' : 'Link enviado, ainda não abriu.', tom: 'andando' }
}
export const rotuloDocumento = (tipo: string) => DOCUMENTOS.find((d) => d.tipo === tipo)?.rotulo ?? tipo
/** Tipo que a leitura automática entende. */
export const tipoDeLeitura = (tipo: string) => (tipo.startsWith('crlv') ? 'crlv' : tipo)
