import { supabase } from '@rbr/shared/supabaseClient'
import { useEffect, useState } from 'react'
import { resumoNfes } from './NfesCliente'
import { abaDaPendencia, ROTULO_ABA, type AbaDoPreVoo } from '../../lib/preVooEtapas'
import { situacaoApolice, type SituacaoApolice } from '@rbr/shared/regrasOperacao'

// tipo: 'bloqueio' = o órgão externo rejeitaria; 'aviso' = regra da RBR ou checagem que o próprio emissor/ANTT faz depois (nunca impede).
type Item = { doc: string; item: string; ok: boolean; motivo: string; tipo?: 'bloqueio' | 'aviso' }

// Pré-voo: o que ainda falta na operação antes de emitir (função checar_pre_voo do banco).
// Mostra só o que interessa ao documento em emissão + itens gerais; ✓ quando tudo certo.
// B13: onIr mostra, em cada pendência, o botão que abre a aba onde ela se resolve.
// B13: tipo 'todos' é o pré-voo único da operação (CT-e, MDF-e, risco e itens gerais numa lista só).
export default function PreVoo({ operacaoId, tipo, onIr }: { operacaoId: string; tipo: 'cte' | 'mdfe' | 'nfse' | 'todos'; onIr?: (aba: AbaDoPreVoo) => void }) {
  const [itens, setItens] = useState<Item[] | null>(null)
  const [erro, setErro] = useState(false)
  const [nfes, setNfes] = useState<{ quantidade: number; valor_total: number } | null>(null)
  // C08: limite da apólice RCTR-C lido do cadastro (nunca fixo no código).
  const [teto, setTeto] = useState<number | null>(null)
  // C09: vários destinatários no mesmo caminhão (multi-CT-e) está adiado; só avisa.
  const [destinatarios, setDestinatarios] = useState(0)
  // Dados do cadastro do motorista e do veículo que o fiscal não confere, mas faltam na hora de pagar e emitir (só aviso).
  const [cadastro, setCadastro] = useState<Item[]>([])

  useEffect(() => {
    let vivo = true
    supabase.rpc('checar_pre_voo', { p_operacao: operacaoId }).then(({ data, error }) => {
      if (!vivo) return
      if (error || !data) return setErro(true)
      setItens((data as { itens?: Item[] }).itens ?? [])
      setNfes((data as { nfes_cliente?: { quantidade: number; valor_total: number } }).nfes_cliente ?? null)
    })
    return () => {
      vivo = false
    }
  }, [operacaoId])

  useEffect(() => {
    supabase
      .from('operacao_nfes')
      .select('destinatario_cnpj')
      .eq('operacao_id', operacaoId)
      .then(({ data }) => setDestinatarios(new Set((data ?? []).map((n) => n.destinatario_cnpj).filter(Boolean)).size))
  }, [operacaoId])

  useEffect(() => {
    let vivo = true
    void (async () => {
      const { data: op } = await supabase.from('operacoes').select('pessoa_alocada_id, veiculo_id, cavalo_veiculo_id').eq('id', operacaoId).maybeSingle()
      if (!vivo || !op?.pessoa_alocada_id) return setCadastro([])
      const [{ data: p }, { data: v }] = await Promise.all([
        supabase.from('pessoas').select('pix, celular').eq('id', op.pessoa_alocada_id).maybeSingle(),
        supabase.from('veiculos').select('crlv_foto_url').eq('id', (op.cavalo_veiculo_id ?? op.veiculo_id) as string).maybeSingle(),
      ])
      if (!vivo) return
      const falta: Item[] = []
      if (!p?.pix) falta.push({ doc: 'Motorista', item: 'cadastro_pix', ok: false, motivo: 'sem chave Pix no cadastro (o pagamento ao motorista precisa dela)', tipo: 'aviso' })
      if (!p?.celular) falta.push({ doc: 'Motorista', item: 'cadastro_celular', ok: false, motivo: 'sem celular no cadastro (o link da viagem não chega)', tipo: 'aviso' })
      if (op.veiculo_id && !v?.crlv_foto_url) falta.push({ doc: 'Veículo', item: 'cadastro_crlv', ok: false, motivo: 'sem foto do CRLV no cadastro', tipo: 'aviso' })
      setCadastro(falta)
    })()
    return () => {
      vivo = false
    }
  }, [operacaoId])

  useEffect(() => {
    const hoje = new Date().toISOString().slice(0, 10)
    supabase
      .from('apolices_seguro')
      .select('teto_cobertura_por_embarque')
      .eq('tipo', 'RCTR-C')
      .lte('vigencia_inicio', hoje)
      .gte('vigencia_fim', hoje)
      .limit(1)
      .maybeSingle()
      .then(({ data }) => setTeto(data?.teto_cobertura_por_embarque != null ? Number(data.teto_cobertura_por_embarque) : null))
  }, [])

  if (erro || !itens) return null
  const apolice: SituacaoApolice | null = nfes && teto ? situacaoApolice(Number(nfes.valor_total), 0, teto) : null
  const doc = tipo === 'cte' ? 'CT-e' : tipo === 'mdfe' ? 'MDF-e' : null
  const relevantes = tipo === 'todos' ? itens : itens.filter((i) => i.doc === 'Geral' || (doc && i.doc === doc) || (tipo === 'mdfe' && i.doc === 'Risco'))
  const faltam = [...relevantes.filter((i) => !i.ok), ...(tipo === 'nfse' ? [] : cadastro)]
  const bloqueiam = faltam.filter((i) => i.tipo !== 'aviso')

  return (
    <div className="rounded-lg px-3 py-2 text-xs" style={{ background: faltam.length ? '#FDF1DC' : '#E7F5EC', color: faltam.length ? '#8A5A00' : 'var(--rbr-positive)' }}>
      <div className="font-bold mb-1">{bloqueiam.length
          ? `Pré-voo: ${bloqueiam.length} pendência(s) antes de emitir`
          : faltam.length
            ? `Pré-voo: ${faltam.length} aviso(s) — não impedem a emissão`
            : '✓ Pré-voo fiscal ok: nada impede a emissão. Cadastro do motorista e do veículo (Pix, celular, CRLV) sem pendência.'}</div>
      {nfes && tipo !== 'nfse' && <div className="mb-1 tabular-nums">{resumoNfes(Number(nfes.quantidade), Number(nfes.valor_total))}</div>}
      {destinatarios > 1 && tipo !== 'nfse' && (
        <div className="mb-1 font-bold" style={{ color: '#8A5A00' }}>
          Atenção: as notas têm {destinatarios} destinatários diferentes. Vários destinatários no mesmo caminhão (multi-CT-e) ainda não é suportado: confira antes de emitir.
        </div>
      )}
      {apolice && apolice.nivel !== 'ok' && tipo !== 'nfse' && (
        <div className="mb-1 font-bold" style={{ color: apolice.nivel === 'travado' ? 'var(--rbr-danger)' : '#8A5A00' }}>
          Apólice: {apolice.percentual.toFixed(0)}% do limite. {apolice.motivo}
        </div>
      )}
      {faltam.length > 0 && (
        <ul className="list-disc pl-4">
          {faltam.map((i) => (
            <li key={i.doc + i.item}>
              {i.tipo === 'aviso' ? 'Aviso · ' : ''}{i.doc}: {i.motivo}
              {onIr && (
                <button type="button" onClick={() => onIr(abaDaPendencia(i.item))} className="ml-2 font-bold underline">
                  {ROTULO_ABA[abaDaPendencia(i.item)]}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
