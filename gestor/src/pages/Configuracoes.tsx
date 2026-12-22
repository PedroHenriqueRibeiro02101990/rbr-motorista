import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '@rbr/shared/supabaseClient'
import type { Database } from '@rbr/shared/database.types'
import CatalogoCustos from '../components/CatalogoCustos'
import { Cabecalho } from '../components/Cabecalho'

// Configurações (engrenagem do topo, só gestor), como no protótipo aprovado de 19/12.
const ITENS = [
  { icone: '🎯', titulo: 'Prospecção · Controle', desc: 'Radar, robôs, respostas, textos e ajustes numa tela só', to: '/controle' },
]

/** Preços padrão dos custos adicionais da cotação (ajudante, escolta, diária…). Ficava dentro de Cotações. */
function TabelaDeCustos() {
  const [tipos, setTipos] = useState<Database['public']['Tables']['tipos_custo_adicional']['Row'][] | null>(null)
  const ler = useCallback(async () => setTipos((await supabase.from('tipos_custo_adicional').select('*').order('ordem', { ascending: true })).data ?? []), [])
  return (
    <details className="bg-white rounded-[14px] border px-3" style={{ borderColor: 'var(--linha)' }} onToggle={(e) => { if (e.currentTarget.open && !tipos) void ler() }}>
      <summary className="flex items-center gap-2.5 py-2.5 cursor-pointer list-none">
        <span className="w-[38px] h-[38px] rounded-full grid place-items-center flex-shrink-0" style={{ background: '#f0f2f5' }}>💲</span>
        <span className="flex-1 min-w-0"><b className="block text-[14px]">Tabela de custos da cotação</b><small className="block" style={{ color: 'var(--mudo)' }}>Preço padrão de ajudante, escolta, diária e outros adicionais</small></span>
      </summary>
      <div className="pb-3">{tipos ? <CatalogoCustos tipos={tipos} onSalvo={ler} /> : <p className="text-[13px]" style={{ color: 'var(--mudo)' }}>Carregando…</p>}</div>
    </details>
  )
}

export default function Configuracoes() {
  return (
    <div className="flex flex-col gap-3">
      <Cabecalho titulo="Configurações" sub="Só o gestor vê esta tela." />
      <div className="bg-white rounded-[14px] border px-3" style={{ borderColor: 'var(--linha)' }}>
        {ITENS.map((i, k) => (
          <Link key={i.to} to={i.to} className="flex items-center gap-2.5 py-2.5" style={{ borderTop: k ? '1px solid var(--linha)' : undefined }}>
            <span className="w-[38px] h-[38px] rounded-full grid place-items-center flex-shrink-0" style={{ background: '#f0f2f5' }}>{i.icone}</span>
            <span className="flex-1 min-w-0">
              <b className="block text-[14px]">{i.titulo}</b>
              <small className="block" style={{ color: 'var(--mudo)' }}>{i.desc}</small>
            </span>
            <span style={{ color: 'var(--mudo)' }}>›</span>
          </Link>
        ))}
      </div>
      <TabelaDeCustos />
    </div>
  )
}
