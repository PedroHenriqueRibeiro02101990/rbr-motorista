import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '@rbr/shared/supabaseClient'
import { formatMoney } from '@rbr/shared/format'
import type { DetalheOperacao, Pessoa, Veiculo } from '../../lib/operacaoDetalhe'
import { buscarCandidatos, ehCavalo, montarCandidatos, type Candidato, type ViagemFeita } from '../../lib/alocacao'

// Uma lista só: buscar, conferir e alocar motorista, veículo e carreta em um toque. "Mandar a carga" (WhatsApp) é opcional, na mesma linha.
const db = supabase as unknown as SupabaseClient // funções do aviso de carga e colunas do histórico: sem tipos gerados
type Cand = Candidato<Veiculo, Pessoa>
const LINHA = 'var(--linha)'
const dia = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' })

export default function AlocarMotorista({ d, salvando, executar, aoAlocar, aoFechar }: {
  d: DetalheOperacao
  salvando: boolean
  executar: (fn: () => Promise<void>, sucesso?: string) => Promise<void>
  aoAlocar: () => void
  aoFechar?: () => void
}) {
  const o = d.operacao
  const [base, setBase] = useState<{ veiculos: Veiculo[]; pessoas: Pessoa[]; ocupados: Set<string>; viagens: ViagemFeita[] } | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [busca, setBusca] = useState('')
  const [todos, setTodos] = useState(false)
  const [pendentes, setPendentes] = useState(false)
  const [carretaDe, setCarretaDe] = useState<Record<string, string>>({})
  const [avisados, setAvisados] = useState<Map<string, string | null>>(new Map()) // só quem o banco deixa avisar entra aqui
  const [avisando, setAvisando] = useState<string | null>(null)
  const [piso, setPiso] = useState<{ piso: number | null; frete: number | null; abaixo: boolean } | null>(null)

  const ler = useCallback(async () => {
    const [v, p, ops, feitas, rebs] = await Promise.all([
      supabase.from('veiculos').select('*').eq('ativo', true).is('deleted_at', null).order('placa'),
      supabase.from('pessoas').select('*').in('papel', ['titular_motorista', 'condutor']).eq('status', 'ativo').is('deleted_at', null).order('nome'),
      supabase.from('operacoes').select('id, veiculo_id, pessoa_alocada_id').in('status', ['aguardando_liberacao_fiscal', 'liberada_coleta', 'carregando', 'em_transito']).neq('id', o.id).is('deleted_at', null),
      supabase.from('operacoes').select('id, veiculo_id, pessoa_alocada_id, created_at, cotacoes(cidade_origem, cidade_destino)').not('pessoa_alocada_id', 'is', null).neq('status', 'cancelada').neq('id', o.id).order('created_at', { ascending: false }).limit(300),
      supabase.from('operacao_reboques').select('operacao_id, veiculo_id'),
    ])
    const falha = v.error ?? p.error
    if (falha) { setErro('Não consegui carregar os motoristas. Confira a internet e tente de novo.'); return }
    const carretas = new Map<string, string[]>()
    for (const r of rebs.data ?? []) carretas.set(r.operacao_id, [...(carretas.get(r.operacao_id) ?? []), r.veiculo_id])
    const ocupados = new Set<string>()
    for (const x of ops.data ?? []) for (const id of [x.veiculo_id, x.pessoa_alocada_id, ...(carretas.get(x.id) ?? [])]) if (id) ocupados.add(id)
    const viagens = ((feitas.data ?? []) as unknown as (Omit<ViagemFeita, 'carretas'> & { id: string; cotacoes: { cidade_origem: string | null; cidade_destino: string | null } | null })[])
      .map((x) => ({ ...x, carretas: carretas.get(x.id) ?? [], cidade_origem: x.cotacoes?.cidade_origem, cidade_destino: x.cotacoes?.cidade_destino }))
    setErro(null)
    setBase({ veiculos: v.data ?? [], pessoas: p.data ?? [], ocupados, viagens })
  }, [o.id])
  useEffect(() => { void ler() }, [ler])
  useEffect(() => {
    let vivo = true
    void supabase.rpc('checar_piso_operacao', { p_operacao: o.id }).then(({ data }) => { if (vivo) setPiso((data as typeof piso) ?? null) })
    // Quem não pode avisar (outro papel, carga já alocada) recebe lista vazia ou recusa: o botão do WhatsApp só não aparece.
    void db.rpc('sugestoes_motoristas_operacao', { p_operacao: o.id }).then(({ data }) => { if (vivo) setAvisados(new Map(((data ?? []) as { pessoa_id: string; veiculo_id: string; ja_avisado_em: string | null }[]).map((s) => [`${s.veiculo_id}:${s.pessoa_id}`, s.ja_avisado_em]))) })
    return () => { vivo = false }
  }, [o.id])

  const c = d.cotacao
  const candidatos = useMemo(() => !base ? [] : montarCandidatos<Veiculo, Pessoa>({ ...base, carga: {
    peso: o.peso_bruto ?? c?.peso_bruto_kg, cidadeOrigem: c?.cidade_origem, ufOrigem: c?.uf_origem, cidadeDestino: c?.cidade_destino,
    satelite: !!(o.carga_complexa_eixo1_perigosa || o.carga_complexa_eixo3_seguro_excedido),
  } }), [base, o, c])
  const achados = buscarCandidatos(candidatos, busca)
  const prontos = achados.filter((x) => !x.faltas.length), comFalta = achados.filter((x) => x.faltas.length)
  const buscando = busca.trim().length > 0
  const mostrarFalta = pendentes || buscando || prontos.length === 0
  const carretaSel = (x: Cand) => carretaDe[x.chave] ?? (x.veiculo.id === o.veiculo_id ? d.reboques[0]?.id : undefined) ?? x.carretaSugerida ?? ''

  async function alocar(x: Cand) {
    const carreta = ehCavalo(x.veiculo) ? carretaSel(x) : ''
    await executar(async () => {
      const { error } = await supabase.from('operacoes').update({ veiculo_id: x.veiculo.id, pessoa_alocada_id: x.pessoa.id }).eq('id', o.id)
      if (error) throw error
      // A carreta acompanha o cavalo: trocou o cavalo, a carreta antiga sai da carga.
      const trocouCavalo = !!o.veiculo_id && o.veiculo_id !== x.veiculo.id
      const jaEsta = d.reboques.length > 0 && d.reboques[0].id === carreta
      if (d.reboques.length && !jaEsta && (carreta || trocouCavalo)) {
        const { error: e } = await supabase.from('operacao_reboques').delete().eq('operacao_id', o.id)
        if (e) throw e
      }
      if (carreta && !jaEsta) {
        const { error: e } = await supabase.from('operacao_reboques').insert({ operacao_id: o.id, veiculo_id: carreta, ordem: 1 })
        if (e) throw new Error(`${x.pessoa.nome} foi alocado, mas a carreta não entrou: ${e.message}`)
      }
      aoAlocar()
    }, `${x.pessoa.nome} alocado com ${x.veiculo.placa}${carreta ? ` e a carreta ${x.carretas.find((r) => r.id === carreta)?.placa ?? ''}` : ''}.`)
  }

  async function mandarCarga(x: Cand) {
    if (avisando) return
    // Abre a janela dentro do clique, senão o navegador bloqueia; o endereço vem depois.
    const janela = window.open('', '_blank')
    if (!janela) return setErro('O navegador bloqueou a janela do WhatsApp. Libere janelas pop-up para este site.')
    setErro(null); setAvisando(x.chave)
    const quem = { p_operacao: o.id, p_pessoa: x.pessoa.id, p_veiculo: x.veiculo.id }
    try {
      const { data, error } = await db.rpc('montar_aviso_carga', quem)
      const aviso = ((data ?? []) as { mensagem_id: string; texto: string; whatsapp: string }[])[0]
      if (error || !aviso) throw new Error(error?.message ?? 'Não consegui montar a mensagem. Tente de novo.')
      janela.location.href = `https://wa.me/${aviso.whatsapp}?text=${encodeURIComponent(aviso.texto)}`
      const reg = await db.rpc('registrar_aviso_carga', { ...quem, p_mensagem: aviso.mensagem_id, p_texto_final: aviso.texto })
      if (reg.error) throw new Error(reg.error.message)
      setAvisados((m) => new Map(m).set(x.chave, new Date().toISOString()))
    } catch (e) {
      janela.close()
      setErro(e instanceof Error ? e.message : 'Não foi possível avisar o motorista. Tente de novo.')
    } finally { setAvisando(null) }
  }

  const linha = (x: Cand) => {
    const atual = x.veiculo.id === o.veiculo_id && x.pessoa.id === o.pessoa_alocada_id
    const cavalo = ehCavalo(x.veiculo), carreta = carretaSel(x), avisado = avisados.get(x.chave)
    const sinais = [
      x.mesmaRota ? 'já fez esta rota' : null,
      x.viagens ? `${x.viagens} ${x.viagens === 1 ? 'carga' : 'cargas'} com a RBR, última em ${dia(x.ultima!)}` : 'ainda não carregou com a RBR',
      x.pessoa.cidade ? `${x.pessoa.cidade}/${x.pessoa.uf ?? '?'}` : null,
    ].filter(Boolean)
    return (
      <li key={x.chave} className="px-3.5 py-3 flex flex-col gap-2 md:flex-row md:items-center md:gap-4 border-t first:border-t-0" style={{ borderColor: LINHA, background: atual ? '#f3faf5' : undefined }}>
        <div className="min-w-0 flex-1">
          <div className="text-[14px] font-semibold" style={{ color: 'var(--tinta)' }}>
            {x.pessoa.nome}
            {x.pessoa.status_online && <span className="ml-1.5 inline-block w-2 h-2 rounded-full align-middle" style={{ background: '#1a9b57' }} title="Com o app aberto" />}
            {x.pessoa.papel === 'condutor' && <span className="font-normal text-[12px]" style={{ color: 'var(--mudo)' }}> · dirige para {x.titular?.nome}</span>}
          </div>
          <div className="text-[12px]" style={{ color: 'var(--mudo)' }}>{sinais.join(' · ')}</div>
          {x.faltas.length > 0 && <div className="text-[12px] mt-0.5" style={{ color: '#b42318' }}>Falta: {x.faltas.join(', ')}</div>}
        </div>
        <div className="md:w-[230px] flex-shrink-0 text-[13px] flex flex-col gap-1">
          <span style={{ color: 'var(--tinta)' }}><b className="font-semibold">{x.veiculo.placa}</b> · {x.veiculo.tipo_veiculo ?? 'veículo'}</span>
          {cavalo && (
            <select aria-label={`Carreta para ${x.pessoa.nome}`} value={carreta} onChange={(e) => setCarretaDe((m) => ({ ...m, [x.chave]: e.target.value }))} className="border rounded-lg px-2 py-1.5 text-[12px] bg-white w-full" style={{ borderColor: carreta ? LINHA : '#e0a21c' }}>
              <option value="">Escolher a carreta</option>
              {x.carretas.map((r) => <option key={r.id} value={r.id}>{r.placa} · {r.tipo_carroceria ?? r.tipo_veiculo ?? 'carreta'}{base?.ocupados.has(r.id) ? ' (em outra carga)' : ''}</option>)}
            </select>
          )}
        </div>
        <div className="md:w-[220px] flex-shrink-0 flex items-center gap-2 md:justify-end flex-wrap">
          {avisado !== undefined && !atual && (avisado
            ? <span className="text-[12px]" style={{ color: '#1a6b3c' }}>avisado {dia(avisado)}</span>
            : <button type="button" disabled={!!avisando} onClick={() => void mandarCarga(x)} title="Abre o WhatsApp com a rota, a janela e o frete" className="text-[12px] font-semibold px-3 py-2 rounded-lg border bg-white disabled:opacity-60" style={{ borderColor: LINHA, color: 'var(--tinta)' }}>{avisando === x.chave ? 'Abrindo…' : 'WhatsApp'}</button>)}
          {atual && (!cavalo || carreta === (d.reboques[0]?.id ?? ''))
            ? <span className="text-[12px] font-semibold px-2.5 py-1 rounded-full" style={{ background: '#e8f5ec', color: '#1a6b3c' }}>✓ alocado</span>
            : <button type="button" disabled={salvando} onClick={() => void alocar(x)} className="text-[13px] font-semibold px-4 py-2 rounded-lg border disabled:opacity-60" style={x.faltas.length ? { borderColor: '#f0c9c5', color: '#b42318', background: '#fff' } : { borderColor: 'var(--ac)', background: 'var(--ac)', color: '#fff' }}>{atual ? 'Trocar a carreta' : x.faltas.length ? 'Alocar mesmo assim' : 'Alocar'}</button>}
        </div>
      </li>
    )
  }

  return (
    <div className="flex flex-col gap-2.5">
      {piso?.abaixo && <div className="text-[12px] rounded-lg px-3 py-2.5" style={{ background: '#fdf1dc', color: '#7a5200' }}>O frete do motorista ({formatMoney(piso.frete)}) está abaixo do piso mínimo ({formatMoney(piso.piso)}). O CIOT fica bloqueado abaixo do piso: ajuste antes de fechar com ele.</div>}
      {erro && <div role="alert" className="text-[12px] rounded-lg px-3 py-2.5 flex items-center justify-between gap-2" style={{ background: '#fbe9e9', color: '#b42318' }}><span>{erro}</span><button type="button" onClick={() => { setErro(null); if (!base) void ler() }} className="font-semibold underline">{base ? 'Fechar' : 'Tentar de novo'}</button></div>}
      <div className="flex items-center gap-2">
        <input type="search" aria-label="Buscar motorista" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome, placa ou cidade" className="border rounded-lg px-3 py-2 text-[13px] bg-white flex-1 min-w-0" style={{ borderColor: LINHA }} />
        {aoFechar && <button type="button" onClick={aoFechar} className="text-[13px] font-semibold px-3 py-2" style={{ color: 'var(--mudo)' }}>Cancelar</button>}
      </div>
      {!base ? !erro && <div className="text-[13px] py-4 text-center" style={{ color: 'var(--mudo)' }}>Carregando motoristas…</div> : (
        <>
          {prontos.length > 0 && <ul className="border rounded-xl overflow-hidden bg-white" style={{ borderColor: LINHA }}>{(todos || buscando ? prontos : prontos.slice(0, 5)).map(linha)}</ul>}
          {prontos.length === 0 && <div className="text-[13px]" style={{ color: 'var(--mudo)' }}>{buscando ? (comFalta.length ? 'Encontrado, mas com pendência no cadastro:' : 'Ninguém encontrado com essa busca.') : 'Ninguém com o cadastro em dia e livre agora.'}</div>}
          {mostrarFalta && comFalta.length > 0 && <ul className="border rounded-xl overflow-hidden bg-white" style={{ borderColor: LINHA }}>{(pendentes || buscando ? comFalta : comFalta.slice(0, 5)).map(linha)}</ul>}
          <div className="flex items-center gap-4 flex-wrap text-[12px] font-semibold" style={{ color: 'var(--ac-texto)' }}>
            {!buscando && prontos.length > 5 && <button type="button" onClick={() => setTodos((v) => !v)}>{todos ? 'Ver só os 5 primeiros' : `Ver os ${prontos.length} prontos`}</button>}
            {!buscando && comFalta.length > 0 && <button type="button" aria-expanded={pendentes} onClick={() => setPendentes((v) => !v)}>{pendentes ? 'Esconder os com pendência' : `Ver ${comFalta.length} com pendência no cadastro`}</button>}
            <Link to="/cadastros?aba=motoristas">Cadastrar motorista</Link>
          </div>
        </>
      )}
    </div>
  )
}
