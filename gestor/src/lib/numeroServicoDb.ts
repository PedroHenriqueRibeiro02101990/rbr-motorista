import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '@rbr/shared/supabaseClient'
import { numeroNaTela, numeroOperacao, posicoesDoLote } from './numeroServico'

// Número único (S-0412) de cada operação: o da cotação de origem, com sufixo -1, -2... quando a cotação virou lote de viagens.
// Uma consulta em lotes pequenos (a URL do banco tem limite de tamanho). Operação sem cotação, ou erro de leitura: cai no código curto antigo.
const LOTE = 80

type OpLinha = { id: string; cotacao_id: string | null; sequencia: number | null; created_at: string }

export async function numerosDasOperacoes(ids: string[]): Promise<Map<string, string>> {
  const unicos = [...new Set(ids.filter(Boolean))]
  const saida = new Map<string, string>()
  if (unicos.length === 0) return saida

  const minhas: OpLinha[] = []
  for (let i = 0; i < unicos.length; i += LOTE) {
    const { data } = await supabase.from('operacoes').select('id, cotacao_id, sequencia, created_at').in('id', unicos.slice(i, i + LOTE))
    minhas.push(...((data ?? []) as unknown as OpLinha[]))
  }
  const cotIds = [...new Set(minhas.map((o) => o.cotacao_id).filter((x): x is string => !!x))]
  if (cotIds.length === 0) return saida

  const numeroDaCotacao = new Map<string, number>()
  const irmas: OpLinha[] = []
  for (let i = 0; i < cotIds.length; i += LOTE) {
    const parte = cotIds.slice(i, i + LOTE)
    const [c, o] = await Promise.all([
      supabase.from('cotacoes').select('id, numero_servico').in('id', parte),
      supabase.from('operacoes').select('id, cotacao_id, sequencia, created_at').in('cotacao_id', parte).is('deleted_at', null),
    ])
    for (const k of (c.data ?? []) as unknown as { id: string; numero_servico: number }[]) numeroDaCotacao.set(k.id, k.numero_servico)
    irmas.push(...((o.data ?? []) as unknown as OpLinha[]))
  }

  const porCotacao = new Map<string, OpLinha[]>()
  for (const o of irmas) if (o.cotacao_id) porCotacao.set(o.cotacao_id, [...(porCotacao.get(o.cotacao_id) ?? []), o])
  for (const o of minhas) {
    if (!o.cotacao_id) continue
    const lote = porCotacao.get(o.cotacao_id) ?? [o]
    const posicao = posicoesDoLote(lote).get(o.id) ?? 1
    saida.set(o.id, numeroOperacao(numeroDaCotacao.get(o.cotacao_id), posicao, lote.length))
  }
  return saida
}

// Devolve uma função: número da operação (S-0412 ou S-0412-2). O que já foi lido fica guardado e aparece na hora na próxima tela;
// na primeira vez mostra "…" até a leitura voltar. O código curto antigo só aparece se a operação não tiver cotação ou a leitura falhar.
const guardados = new Map<string, string>()
export function useNumerosOperacoes(ids: string[]): (id: string) => string {
  const chave = useMemo(() => [...new Set(ids.filter(Boolean))].sort().join(','), [ids])
  const [lida, setLida] = useState('')
  useEffect(() => {
    if (!chave) return
    let vivo = true
    void numerosDasOperacoes(chave.split(',')).then((m) => { for (const [id, n] of m) guardados.set(id, n) }, () => undefined).then(() => { if (vivo) setLida(chave) })
    return () => { vivo = false }
  }, [chave])
  const terminou = lida === chave
  return useCallback((id: string) => numeroNaTela(id, guardados, terminou), [terminou, chave]) // eslint-disable-line react-hooks/exhaustive-deps
}
