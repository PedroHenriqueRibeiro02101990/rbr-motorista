// Radar do vendedor: chamadas ao banco (migration 20261222-1200). O banco confere o papel e a reserva; a tela só pergunta.
import { db } from './prospeccaoDb'
import { legivel, type FiltrosRadar, type ItemMeu, type NumerosMeus, type RespostaRadar } from './radarVendedor'

export async function buscarRadar(f: FiltrosRadar): Promise<RespostaRadar> {
  const { data, error } = await db.rpc('prospeccao_radar_buscar', { p_filtros: f })
  if (error) throw new Error(error.message)
  const r = data as RespostaRadar
  return { ...r, itens: r.itens.map(legivel) }
}
export async function pegarVarias(cnpjs: string[], ia: boolean): Promise<{ pegas: number; ocupadas: number; limite: boolean; ia: number }> {
  const { data, error } = await db.rpc('prospeccao_radar_pegar', { p_cnpjs: cnpjs, p_ia: ia })
  if (error) throw new Error(error.message)
  return data as { pegas: number; ocupadas: number; limite: boolean; ia: number }
}
export async function lerMinhas(todos: boolean): Promise<{ itens: ItemMeu[]; numeros: NumerosMeus }> {
  const { data, error } = await db.rpc('prospeccao_radar_minhas', { p_todos: todos })
  if (error) throw new Error(error.message)
  const r = data as { itens: ItemMeu[]; numeros: NumerosMeus }
  return { ...r, itens: r.itens.map(legivel) }
}
