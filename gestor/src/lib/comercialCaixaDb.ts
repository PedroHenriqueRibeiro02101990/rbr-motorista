// Comercial · Conversas: chamadas ao banco. Quem decide o que cada pessoa vê é o banco (comercial_caixa_ve).
import { supabase } from '@rbr/shared/supabaseClient'
import { db } from './prospeccaoDb'
import { mensagemClara } from './mensagemClara'
import { avisarMudanca } from './aoVivo'
import type { AnexoCaixa, Classe, Escrita, Lista, MsgAberta, Pasta, ResumoIa } from './comercialCaixa'

async function rpc<T>(nome: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await db.rpc(nome, args)
  if (error) throw new Error(/could not find the function|schema cache/i.test(error.message) ? 'A caixa de e-mail ainda não foi ligada no banco.' : error.message)
  return data as T
}
export const listar = (pasta: Pasta, busca: string) => rpc<Lista>('comercial_caixa_listar', { p_pasta: pasta, p_busca: busca || null })
export const abrir = (id: string) => rpc<MsgAberta>('comercial_caixa_abrir', { p_id: id })
export type AcaoCaixa = 'lida' | 'nao_lida' | 'arquivar' | 'excluir' | 'spam' | 'restaurar'
export const mudar = (id: string, acao: AcaoCaixa) => rpc<void>('comercial_caixa_mudar', { p_id: id, p_acao: acao })
export const corrigirClasse = (id: string, classe: Classe) => rpc<void>('comercial_caixa_classe', { p_id: id, p_classe: classe })
export const pedirIa = (id: string, instrucao?: string) => rpc<void>('comercial_caixa_pedir_ia', { p_id: id, p_instrucao: instrucao ?? null })
export const salvarRascunho = (e: Escrita) => rpc<string>('comercial_caixa_rascunho', { p_id: e.rascunho, p_responder_a: e.responder_a, p_para: e.para, p_cc: e.cc || null, p_assunto: e.assunto, p_corpo: e.corpo, p_anexos: e.anexos })
export const lerResumoIa = () => rpc<ResumoIa>('comercial_ia_resumo')
export const esquecer = (id: string) => rpc<void>('comercial_ia_esquecer', { p_id: id })
/** Sobe um arquivo para a pasta da própria pessoa (só ela e o gestor leem). O e-mail leva só o caminho. */
export async function subirAnexo(pessoaId: string, f: File): Promise<AnexoCaixa> {
  const limpo = f.name.normalize('NFD').replace(/[^A-Za-z0-9._-]+/g, '_').slice(-80) || 'arquivo'
  const caminho = `saida/${pessoaId}/${crypto.randomUUID()}/${limpo}`
  const { error } = await supabase.storage.from('prospeccao-anexos').upload(caminho, f, { contentType: f.type || 'application/octet-stream' })
  if (error) throw new Error(`Não consegui anexar ${f.name}. Tente de novo.`)
  return { nome: f.name, tamanho: f.size, tipo: f.type || 'application/octet-stream', caminho }
}
export async function abrirAnexo(caminho: string): Promise<string> {
  const { data, error } = await supabase.storage.from('prospeccao-anexos').createSignedUrl(caminho, 300)
  if (error) throw new Error('Não consegui abrir este anexo.')
  return data.signedUrl
}
/** Envia UM e-mail. O banco confere chave, bloqueio, limite e repetição; a cópia aparece em Enviados. */
export async function enviar(e: Escrita): Promise<{ teste: boolean }> {
  const { data, error } = await supabase.functions.invoke('prospeccao-enviar-ficha', { body: { caixa: true, ...e } })
  if (error) throw new Error(mensagemClara(error, 'Não consegui enviar agora.'))
  const r = data as { ok: boolean; teste?: boolean; erro?: string }
  if (!r?.ok) throw new Error(r?.erro ?? 'Não consegui enviar agora.')
  avisarMudanca()
  return { teste: !!r.teste }
}
