// Comercial · Conversas: chamadas ao banco. Quem decide o que cada pessoa vê é o banco (comercial_caixa_ve).
import { supabase } from '@rbr/shared/supabaseClient'
import { db } from './prospeccaoDb'
import { mensagemClara } from './mensagemClara'
import { avisarMudanca } from './aoVivo'
import type { Cadastro, AnexoCaixa, Classe, Escrita, Lista, MsgAberta, Pasta, ResumoIa } from './comercialCaixa'

async function rpc<T>(nome: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await db.rpc(nome, args)
  if (error) throw new Error(/could not find the function|schema cache/i.test(error.message) ? 'A caixa de e-mail ainda não foi ligada no banco.' : error.message)
  return data as T
}
/** O remetente já é cliente? Procura pelo CNPJ e pelo e-mail do cadastro. `undefined` = não deu para conferir. */
export async function buscarCadastro(cnpj: string | null, email: string | null): Promise<Cadastro | undefined> {
  const d = (cnpj ?? '').replace(/\D/g, '')
  const base = () => supabase.from('clientes').select('id, razao_social, nome_fantasia').is('deleted_at', null).limit(1)
  const r = await Promise.all([
    d.length === 14 ? base().in('cnpj', [d, d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5')]) : null,
    email ? base().ilike('email', email.replace(/[%_\\]/g, '\\$&')) : null,
  ])
  if (r.some((x) => x?.error)) return undefined
  const c = r.flatMap((x) => x?.data ?? [])[0]
  return c ? { id: c.id, nome: c.nome_fantasia || c.razao_social || 'Cliente' } : null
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
  if (import.meta.env.VITE_DEMO === 'true') throw new Error('Na prévia não há arquivo de verdade. No sistema ele abre em outra aba.')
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
