// Quanto tempo a tela espera a IA. Sem ninguém atendendo a fila, "A IA está escrevendo" ficava para sempre (29/12/2026).
import { useEffect, useState } from 'react'
import { ESPERA_IA_MS, situacaoIa, type SituacaoIa } from './prospeccaoTrab'

/** `pedido` = identifica o pedido que está na fila (null = nenhum). `desde` = hora do pedido, quando o banco informa. */
export function useEsperaIa(pedido: string | null, ligada: boolean | undefined, desde?: string): SituacaoIa {
  const [venceu, setVenceu] = useState<string | null>(null)
  useEffect(() => {
    if (!pedido) { setVenceu(null); return }
    const passou = desde ? Math.max(0, Date.now() - Date.parse(desde)) : 0
    const t = setTimeout(() => setVenceu(pedido), Math.max(0, ESPERA_IA_MS - passou))
    return () => clearTimeout(t)
  }, [pedido, desde])
  return situacaoIa(!!pedido, !!pedido && venceu === pedido, ligada)
}
