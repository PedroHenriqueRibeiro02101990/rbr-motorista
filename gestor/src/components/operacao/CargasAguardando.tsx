import { Link } from 'react-router-dom'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '@rbr/shared/supabaseClient'

// As funções do aviso de carga ainda não estão em shared/database.types.ts:
// usamos o cliente sem tipos e tipos locais mínimos.
const db = supabase as unknown as SupabaseClient

export type CargaAguardando = {
  operacao_id: string
  origem: string | null
  destino: string | null
  eixos: number | null
  peso_kg: number | null
  criado_em: string
  candidatos_aptos: number
  candidatos_total: number
  avisados: number
}

export async function carregarCargasAguardando(): Promise<{ cargas: CargaAguardando[]; erro: string | null }> {
  const { data, error } = await db.rpc('operacoes_aguardando_motorista')
  return { cargas: (data ?? []) as CargaAguardando[], erro: error?.message ?? null }
}

// Aviso com as cargas que ainda procuram motorista (Início e Operações).
export function AvisoCargasAguardando({
  cargas,
  rotulo,
  onAbrir,
  linkPara,
}: {
  cargas: CargaAguardando[]
  rotulo?: (c: CargaAguardando) => string | null | undefined
  onAbrir?: (id: string) => void
  linkPara?: (id: string) => string
}) {
  if (cargas.length === 0) return null
  return (
    <div className="bg-white border rounded-2xl px-3.5 py-2.5 flex flex-col gap-1.5" style={{ borderColor: '#F0D9A8', background: '#FFFBF2' }}>
      <div className="text-xs font-bold text-[color:var(--rbr-navy-dark)]">
        {cargas.length === 1 ? '1 carga aguardando motorista' : `${cargas.length} cargas aguardando motorista`}
      </div>
      <div className="flex flex-col gap-1.5">
        {cargas.map((c) => {
          const nome = rotulo?.(c)
          const aptos = c.candidatos_aptos === 0 ? 'nenhum motorista apto' : c.candidatos_aptos === 1 ? '1 motorista apto' : `${c.candidatos_aptos} motoristas aptos`
          const conteudo = (
            <>
              <div className="min-w-0 text-xs truncate">
                <b className="text-[color:var(--rbr-navy-dark)]">{nome ? `${nome} · ` : ''}{c.origem || '?'} → {c.destino || '?'}</b>
                <span className="text-[color:var(--rbr-muted)]">
                  {' · '}
                  {aptos}
                  {c.avisados > 0 ? ` · ${c.avisados} já ${c.avisados === 1 ? 'avisado' : 'avisados'}` : ''}
                </span>
              </div>
              <span className="text-xs font-bold text-[color:var(--rbr-navy)] shrink-0">Alocar →</span>
            </>
          )
          const cls = 'flex items-center justify-between gap-3 rounded-lg px-3 py-1.5 bg-white border text-left w-full hover:opacity-85'
          const estilo = { borderColor: c.candidatos_aptos === 0 ? '#F4C9C9' : 'var(--rbr-border)' }
          return linkPara ? (
            <Link key={c.operacao_id} to={linkPara(c.operacao_id)} className={cls} style={estilo}>
              {conteudo}
            </Link>
          ) : (
            <button key={c.operacao_id} type="button" onClick={() => onAbrir?.(c.operacao_id)} className={cls} style={estilo}>
              {conteudo}
            </button>
          )
        })}
      </div>
    </div>
  )
}
