import { avisarMudanca } from './aoVivo'
import { supabase } from '@rbr/shared/supabaseClient'
import { mensagemClara } from './mensagemClara'

/** Assume uma operação que ninguém pegou ainda (o banco grava quem e quando). Devolve a mensagem de erro, ou null se deu certo. */
export async function assumirOperacao(id: string): Promise<string | null> {
  const { error } = await (supabase as unknown as { rpc: (f: string, a: Record<string, unknown>) => PromiseLike<{ error: { message: string } | null }> }).rpc('assumir_operacao', { p_operacao: id })
  if (!error) avisarMudanca()
  return error ? mensagemClara(error, 'Não consegui assumir agora.') : null
}
