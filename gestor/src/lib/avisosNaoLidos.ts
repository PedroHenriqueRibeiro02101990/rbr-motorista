import { useEffect, useState } from 'react'
import { supabase } from '@rbr/shared/supabaseClient'

// Lote 3: fonte única do número do sino, do selo do menu, do Início e da Central de avisos.
// O gestor lê as notificações de TODAS as pessoas (política gestor_acesso_total), mas só consegue marcar como lidas as próprias
// (marcar_aviso_lido). Por isso todo aviso é lido e contado só da própria pessoa: o número do sino é o que ela pode resolver.
let pessoaId: Promise<string | null> | null = null
export function minhaPessoaId(): Promise<string | null> {
  pessoaId ??= Promise.resolve(supabase.rpc('current_pessoa_id')).then(({ data }) => (data as unknown as string | null) ?? null)
  return pessoaId
}

export async function contarAvisosNaoLidos(): Promise<number> {
  const eu = await minhaPessoaId()
  if (!eu) return 0
  const { count } = await supabase.from('notificacoes').select('id', { count: 'exact', head: true }).eq('pessoa_id', eu).neq('status_entrega', 'confirmado_lido')
  return count ?? 0
}

export function useAvisosNaoLidos(): number {
  const [n, setN] = useState(0)
  useEffect(() => {
    let vivo = true
    const ler = () => void contarAvisosNaoLidos().then((c) => vivo && setN(c))
    ler()
    const t = window.setInterval(ler, 60000)
    window.addEventListener('avisos-atualizados', ler)
    return () => {
      vivo = false
      window.clearInterval(t)
      window.removeEventListener('avisos-atualizados', ler)
    }
  }, [])
  return n
}
