import { useEffect, useState } from 'react'
import { supabase } from '@rbr/shared/supabaseClient'

// Lote 3: fonte única do número do sino, do selo do menu, do Início e da Central de avisos.
// O gestor lê as notificações de TODAS as pessoas (política gestor_acesso_total), mas só consegue marcar como lidas as próprias
// (marcar_aviso_lido). Por isso todo aviso é lido e contado só da própria pessoa: o número do sino é o que ela pode resolver.
//
// Revisão 02/12: o id da pessoa ficava guardado para sempre (trocar de login no mesmo PC mostrava o sino da pessoa anterior,
// e um null lido antes da sessão zerava o sino até recarregar). Agora o cache cai a cada troca de sessão.
// E o sino não pergunta ao banco com a aba escondida nem sem sessão (uma aba esquecida aberta gerou 614 erros 401 numa noite).
let pessoaId: Promise<string | null> | null = null
supabase.auth.onAuthStateChange((evento) => {
  if (evento === 'SIGNED_IN' || evento === 'SIGNED_OUT' || evento === 'USER_UPDATED') pessoaId = null
})

export function minhaPessoaId(): Promise<string | null> {
  pessoaId ??= Promise.resolve(supabase.rpc('current_pessoa_id')).then(({ data }) => {
    const id = (data as unknown as string | null) ?? null
    if (!id) pessoaId = null // não guarda o "ninguém": tenta de novo na próxima leitura
    return id
  })
  return pessoaId
}

export async function contarAvisosNaoLidos(): Promise<number> {
  const { data } = await supabase.auth.getSession()
  if (!data.session) return 0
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
    const lerSeVisivel = () => { if (!document.hidden) ler() }
    ler()
    const t = window.setInterval(lerSeVisivel, 60000)
    window.addEventListener('avisos-atualizados', ler)
    document.addEventListener('visibilitychange', lerSeVisivel)
    return () => {
      vivo = false
      window.clearInterval(t)
      window.removeEventListener('avisos-atualizados', ler)
      document.removeEventListener('visibilitychange', lerSeVisivel)
    }
  }, [])
  return n
}
