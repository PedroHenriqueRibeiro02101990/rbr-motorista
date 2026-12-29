// Quem vê a aba Prospecção (trabalho): o banco responde (gestor, vendedor ou nenhum; flag "nao" = só o Pedro, em teste).
import { useEffect, useState } from 'react'
import { lerAcesso } from './prospeccaoTrabDb'
import type { Acesso } from './prospeccaoTrab'

export function useProspeccaoTrabAcesso(papel: string | null | undefined) {
  const [acesso, setAcesso] = useState<Acesso | null>(null)
  const [carregando, setCarregando] = useState(true)
  useEffect(() => {
    if (papel !== 'gestor_rbr' && papel !== 'comercial') { setAcesso(null); setCarregando(false); return }
    let vivo = true
    void lerAcesso().then((a) => { if (vivo) { setAcesso(a); setCarregando(false) } })
    return () => { vivo = false }
  }, [papel])
  return { acesso, carregando }
}
