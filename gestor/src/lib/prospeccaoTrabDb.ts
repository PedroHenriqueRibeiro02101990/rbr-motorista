// Prospecção (trabalho): chamadas ao banco. Quem decide é o banco (cada função confere o papel); a tela só pergunta.
import { db } from './prospeccaoDb'
import type { Acesso, Canal, FilaTrab, Resultado } from './prospeccaoTrab'

const falha = (e: { message: string } | null) => { if (e) throw new Error(e.message) }

export async function lerAcesso(): Promise<Acesso> {
  const { data, error } = await db.rpc('prospeccao_trab_acesso')
  if (error) return { papel: null, em_teste: false } // função ainda não aplicada ou sem sessão: não mostra nada
  return data as Acesso
}
export async function lerFila(f: { uf?: string; cidade?: string; segmento?: string; todos?: boolean }): Promise<FilaTrab> {
  const { data, error } = await db.rpc('prospeccao_trab_fila', { p_uf: f.uf || null, p_cidade: f.cidade || null, p_segmento: f.segmento || null, p_limite: 20, p_todos: !!f.todos })
  falha(error)
  return data as FilaTrab
}
export async function pegar(cnpj: string): Promise<{ ok: boolean; motivo?: string; com?: string | null }> {
  const { data, error } = await db.rpc('prospeccao_trab_pegar', { p_cnpj: cnpj }); falha(error)
  return data as { ok: boolean; motivo?: string; com?: string | null }
}
export async function liberar(cnpj: string) { falha((await db.rpc('prospeccao_trab_liberar', { p_cnpj: cnpj })).error) }
export async function registrar(cnpj: string, canal: Canal, resultado: Resultado, anotacao: string, retornarEm?: Date) {
  falha((await db.rpc('prospeccao_trab_registrar', { p_cnpj: cnpj, p_canal: canal, p_resultado: resultado, p_anotacao: anotacao || null, p_retornar_em: retornarEm?.toISOString() ?? null })).error)
}
export async function virarLead(cnpj: string, contato: string, obs: string): Promise<string> {
  const { data, error } = await db.rpc('prospeccao_trab_virar_lead', { p_cnpj: cnpj, p_contato: contato || null, p_obs: obs || null }); falha(error)
  return (data as { lead_id: string }).lead_id
}
export type Resumo = {
  dias: number
  por_pessoa: { pessoa_id: string; nome: string; ligacoes: number; whatsapp: number; emails: number; atendeu: number; sem_interesse: number; reservas_abertas: number; leads: number }[]
  funil: Record<string, number> | null
  base: { total: number; livres_agora: number; nao_contatar: number }
}
export async function lerResumo(dias: number): Promise<Resumo> {
  const { data, error } = await db.rpc('prospeccao_trab_resumo', { p_dias: dias }); falha(error)
  return data as Resumo
}

/** Conversa + sugestão. Se a função ainda não foi aplicada no banco, devolve vazio (a ficha usa o modelo, sem erro na tela). */
export async function lerConversa(cnpj: string): Promise<import('./prospeccaoTrab').Conversa> {
  const { data, error } = await db.rpc('prospeccao_trab_conversa', { p_cnpj: cnpj })
  if (error || !data) return { mensagens: [], sugestao: null }
  return data as import('./prospeccaoTrab').Conversa
}
export async function pedirSugestao(cnpj: string, tipo: 'resposta' | 'primeiro_contato', instrucao?: string): Promise<void> {
  falha((await db.rpc('prospeccao_trab_pedir_sugestao', { p_cnpj: cnpj, p_tipo: tipo, p_instrucao: instrucao || null })).error)
}
export async function dispensarSugestao(id: string): Promise<void> {
  falha((await db.rpc('prospeccao_trab_sugestao_dispensar', { p_id: id })).error)
}
