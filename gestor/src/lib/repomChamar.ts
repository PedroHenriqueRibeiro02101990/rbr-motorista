import { supabase } from '@rbr/shared/supabaseClient'
import type { Chamar, RespostaFuncao } from './repomAcoes'

/** Chama repom-frete / repom-vpo e entrega sempre {status, corpo}, mesmo quando a função devolve erro (400, 503...). */
export const chamarRepom: Chamar = async (funcao, corpo): Promise<RespostaFuncao> => {
  const { data, error } = await supabase.functions.invoke<RespostaFuncao['corpo']>(funcao, { body: corpo })
  if (!error) return { status: 200, corpo: data ?? {} }
  const ctx = (error as { context?: Response }).context
  const json = ctx ? ((await ctx.json().catch(() => null)) as RespostaFuncao['corpo'] | null) : null
  return { status: ctx?.status ?? null, corpo: json ?? { erro: 'Não consegui falar com o servidor agora. Tente de novo em instantes.' } }
}
