// Prospecção (trabalho): chamadas ao banco. Quem decide é o banco (cada função confere o papel); a tela só pergunta.
import type { AnexoCaixa } from './comercialCaixa'
import { db } from './prospeccaoDb'
import { supabase } from '@rbr/shared/supabaseClient'
import { mensagemClara } from './mensagemClara'
import { avisarMudanca } from './aoVivo'
import { chaveCidade, legivel } from './radarVendedor'
import type { Acesso, Canal, Contato, EstadoEnvio, FilaTrab, Resultado } from './prospeccaoTrab'

const falha = (e: { message: string } | null) => { if (e) throw new Error(e.message) }

export async function lerAcesso(): Promise<Acesso> {
  const { data, error } = await db.rpc('prospeccao_trab_acesso')
  if (error) return { papel: null, em_teste: false } // função ainda não aplicada ou sem sessão: não mostra nada
  return data as Acesso
}
export async function lerFila(f: { uf?: string; cidade?: string; segmento?: string; todos?: boolean; limite?: number }): Promise<FilaTrab> {
  const { data, error } = await db.rpc('prospeccao_trab_fila', { p_uf: f.uf || null, p_cidade: chaveCidade(f.cidade ?? '') || null, p_segmento: f.segmento || null, p_limite: Math.min(50, f.limite ?? 20), p_todos: !!f.todos })
  falha(error)
  const r = data as FilaTrab
  return { ...r, minhas: r.minhas.map(legivel), livres: r.livres.map(legivel) }
}
export async function pegar(cnpj: string): Promise<{ ok: boolean; motivo?: string; com?: string | null }> {
  const { data, error } = await db.rpc('prospeccao_trab_pegar', { p_cnpj: cnpj }); falha(error); avisarMudanca()
  return data as { ok: boolean; motivo?: string; com?: string | null }
}
export async function liberar(cnpj: string) { falha((await db.rpc('prospeccao_trab_liberar', { p_cnpj: cnpj })).error); avisarMudanca() }
export async function registrar(cnpj: string, canal: Canal, resultado: Resultado, anotacao: string, retornarEm?: Date) {
  falha((await db.rpc('prospeccao_trab_registrar', { p_cnpj: cnpj, p_canal: canal, p_resultado: resultado, p_anotacao: anotacao || null, p_retornar_em: retornarEm?.toISOString() ?? null })).error)
  avisarMudanca()
}
/** Contato com as correções do vendedor. Função ainda não aplicada no banco: null (a tela usa o contato da base). */
export async function lerContato(cnpj: string): Promise<Contato | null> {
  const { data, error } = await db.rpc('prospeccao_trab_contato', { p_cnpj: cnpj })
  return error || !data ? null : (data as Contato)
}
export async function salvarContato(cnpj: string, d: Partial<Contato>): Promise<Contato> {
  const { data, error } = await db.rpc('prospeccao_trab_contato_salvar', { p_cnpj: cnpj, p_dados: d }); falha(error)
  return data as Contato
}
/** Marca o número como errado. `fica` = ainda há outro contato e a pessoa segue na empresa. */
export async function telefoneErrado(cnpj: string, numero: string, certo: string): Promise<{ fica: boolean; contato: Contato }> {
  const { data, error } = await db.rpc('prospeccao_trab_telefone_errado', { p_cnpj: cnpj, p_numero: numero, p_certo: certo || null }); falha(error); avisarMudanca()
  return data as { fica: boolean; contato: Contato }
}
export type Retorno = { cnpj: string; empresa: string; municipio: string | null; uf: string | null; status: string; retornar_em: string | null; responsavel_nome: string | null }
/** Retornos marcados ("Ligar depois"), do mais atrasado para o mais distante. Sem acesso à Prospecção o banco devolve lista vazia. */
export async function lerRetornos(): Promise<Retorno[]> {
  const [{ data, error }, acesso] = await Promise.all([db.rpc('prospeccao_trab_quadro'), lerAcesso()])
  if (error || acesso.prospeccao === false || !Array.isArray(data)) return []
  return (data as Retorno[]).map(legivel).filter((r) => r.status === 'ligar_depois' && r.retornar_em).sort((a, b) => Date.parse(a.retornar_em!) - Date.parse(b.retornar_em!))
}
export async function virarLead(cnpj: string, contato: string, obs: string): Promise<string> {
  const { data, error } = await db.rpc('prospeccao_trab_virar_lead', { p_cnpj: cnpj, p_contato: contato || null, p_obs: obs || null }); falha(error); avisarMudanca()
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
/** O botão "Enviar e-mail": ligado ou não, em teste, e de qual caixa sai. Função ainda não aplicada no banco conta como desligado. */
export async function lerEnvio(): Promise<EstadoEnvio> {
  const { data, error } = await db.rpc('prospeccao_trab_envio_estado')
  return error || !data ? { ligado: false, teste: true, de: null, tem_senha: false } : (data as EstadoEnvio)
}
/** Envia UM e-mail pela caixa da RBR. O banco confere tudo e a função registra o toque na empresa. */
export async function enviarEmailFicha(e: { cnpj: string; para: string; assunto: string; corpo: string; anexos?: AnexoCaixa[] }): Promise<{ teste: boolean }> {
  const { data, error } = await supabase.functions.invoke('prospeccao-enviar-ficha', { body: e })
  if (error) throw new Error(mensagemClara(error, 'Não consegui enviar agora.'))
  const r = data as { ok: boolean; teste?: boolean; erro?: string }
  if (!r?.ok) throw new Error(r?.erro ?? 'Não consegui enviar agora.')
  avisarMudanca()
  return { teste: !!r.teste }
}
export async function dispensarSugestao(id: string): Promise<void> {
  falha((await db.rpc('prospeccao_trab_sugestao_dispensar', { p_id: id })).error)
}
