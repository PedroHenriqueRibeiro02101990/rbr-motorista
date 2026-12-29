import { useEffect, useState } from 'react'
import { supabase } from '@rbr/shared/supabaseClient'
import { veiculosParaCorrigir, type VeiculoParaCorrigir } from '../../lib/cadastroPorDocumentos'
import { formatarKg } from '../../../../supabase/functions/_shared/unidades-br.ts'

/** Veículos com tara ou capacidade fora da faixa. Só aparece se houver algum. */
export default function VeiculosParaCorrigir({ versao }: { versao: number }) {
  const [lista, setLista] = useState<VeiculoParaCorrigir[]>([])
  const [aberto, setAberto] = useState(false)
  useEffect(() => {
    let vivo = true
    void supabase.from('veiculos').select('id, placa, tara_kg, capacidade_carga, e_reboque, tipo_veiculo, quantidade_eixos').is('deleted_at', null)
      .then(({ data }) => { if (vivo) setLista(veiculosParaCorrigir((data ?? []) as never)) })
    return () => { vivo = false }
  }, [versao])
  if (!lista.length) return null
  return (
    <div className="bg-white border rounded-2xl px-5 py-3 text-[13px]" style={{ borderColor: 'var(--linha)' }}>
      <button type="button" aria-expanded={aberto} onClick={() => setAberto((v) => !v)} className="w-full flex justify-between gap-3 text-left min-h-8 items-center">
        <span>{lista.length === 1 ? '1 veículo com peso para corrigir' : `${lista.length} veículos com peso para corrigir`}</span>
        <span className="font-semibold" style={{ color: 'var(--ac-texto)' }}>{aberto ? 'Fechar' : 'Ver'}</span>
      </button>
      {aberto && lista.map((v) => (
        <div key={v.placa} className="border-t py-2" style={{ borderColor: 'var(--linha)' }}>
          <b>{v.placa}</b>: tara {v.tara_kg === null ? 'vazia' : formatarKg(Number(v.tara_kg)) || String(v.tara_kg)}, capacidade {v.capacidade_carga === null ? 'vazia' : String(v.capacidade_carga)}. {v.motivos.join('; ')}. Envie o CRLV em "Já tenho os documentos" para corrigir.
        </div>
      ))}
    </div>
  )
}
