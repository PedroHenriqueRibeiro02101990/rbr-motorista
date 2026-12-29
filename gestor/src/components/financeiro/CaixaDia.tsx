import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@rbr/shared/supabaseClient'
import type { Json } from '@rbr/shared/database.types'
import { type Apoio, type Baixa, type Lancamento, type TipoLanc, FORMA_LABEL, addDias, brl, enviarDocumento, erroMsg, hojeISO, parseValor } from '../../lib/financeiro'
import CampoMoeda from '../campos/CampoMoeda'
import { OpcoesCategoria } from './CategoriaOpcoes'
import { BaixaModal, DetalheLancamento } from './LancamentoModais'
import NumeroOp from './NumeroOp'
import { useNumerosOperacoes } from '../../lib/numeroServicoDb'
import { Aviso, Botao, Campo, Card, Carregando, Vazio, inputClass, inputStyle } from './ui'

/**
 * Caixa do dia: tudo o que entrou e saiu das contas naquele dia, com um lançamento rápido para gasto pequeno.
 * Não é um livro à parte: grava no mesmo Contas a pagar/receber, já como pago, e por isso entra sozinho no fluxo, no Resultado e na conciliação.
 */
type Movimento = { baixa: Baixa; l: Lancamento }

export default function CaixaDia({ apoio, versao, onMudou }: { apoio: Apoio; versao: number; onMudou: () => void }) {
  const hoje = hojeISO()
  const [dia, setDia] = useState(hoje)
  const [movs, setMovs] = useState<Movimento[] | null>(null)
  const [vencem, setVencem] = useState<Lancamento[]>([])
  const [saldo, setSaldo] = useState<number | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [detalhe, setDetalhe] = useState<string | null>(null)
  const [baixa, setBaixa] = useState<Lancamento | null>(null)

  useEffect(() => {
    let vivo = true
    void (async () => {
      const [b, v, f] = await Promise.all([
        supabase.from('baixas_financeiras').select('*').eq('data', dia).eq('estornada', false).order('created_at', { ascending: false }).limit(300),
        supabase.from('v_lancamentos').select('*').eq('eh_teste', false).eq('status', 'aberto').eq('data_vencimento', dia).order('valor', { ascending: false }).limit(100),
        dia < hoje ? supabase.rpc('fluxo_caixa', { p_de: dia, p_ate: dia }) : null,
      ])
      const ids = [...new Set((b.data ?? []).map((x) => x.lancamento_id))]
      const l = ids.length ? await supabase.from('v_lancamentos').select('*').in('id', ids) : { data: [] as Lancamento[], error: null }
      if (!vivo) return
      const falhou = b.error ?? v.error ?? l.error ?? f?.error
      setErro(falhou ? erroMsg(falhou) : null)
      setMovs((b.data ?? []).flatMap((x) => { const k = (l.data ?? []).find((y) => y.id === x.lancamento_id); return k ? [{ baixa: x, l: k }] : [] }))
      setVencem(v.data ?? [])
      setSaldo(f ? Number((f.data as { saldo: number }[] | null)?.[0]?.saldo ?? 0) : apoio.contas.filter((c) => c.ativa).reduce((s, c) => s + Number(c.saldo_atual ?? 0), 0))
    })()
    return () => { vivo = false }
  }, [dia, hoje, versao, apoio.contas])

  const numeroDe = useNumerosOperacoes([...(movs ?? []).map((m) => m.l.operacao_id ?? ''), ...vencem.map((l) => l.operacao_id ?? '')])
  const soma = (t: TipoLanc) => (movs ?? []).filter((m) => m.l.tipo === t).reduce((s, m) => s + Number(m.baixa.valor), 0)
  const entrou = soma('receber')
  const saiu = soma('pagar')
  // Pagamento sem conta bancária não mexe no saldo das contas.
  const comConta = (movs ?? []).filter((m) => m.baixa.conta_bancaria_id).reduce((s, m) => s + (m.l.tipo === 'receber' ? 1 : -1) * Number(m.baixa.valor), 0)
  const titulo = dia === hoje ? 'Hoje' : dia === addDias(hoje, -1) ? 'Ontem' : new Date(`${dia}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'long' })

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2 flex-wrap">
        <Botao variante="secundario" onClick={() => setDia(addDias(dia, -1))}>‹ Dia anterior</Botao>
        <input type="date" aria-label="Dia do caixa" value={dia} max={hoje} onChange={(e) => e.target.value && setDia(e.target.value)} className={`${inputClass} !w-auto`} style={inputStyle} />
        {dia < hoje && <Botao variante="secundario" onClick={() => setDia(addDias(dia, 1))}>Próximo dia ›</Botao>}
        {dia < hoje && <Botao variante="fantasma" onClick={() => setDia(hoje)}>Voltar para hoje</Botao>}
        <span className="text-sm font-bold first-letter:uppercase inline-block">{titulo}</span>
      </div>
      {erro && <Aviso>{erro}</Aviso>}

      <Rapido key={dia} dia={dia} apoio={apoio} onMudou={onMudou} onBaixar={setBaixa} />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {([['Começou com', saldo == null || !movs ? null : saldo - comConta], ['Entrou', entrou, 'var(--rbr-positive)'], ['Saiu', saiu, 'var(--rbr-danger)'], [dia === hoje ? 'Tem agora' : 'Terminou com', saldo]] as [string, number | null, string?][]).map(([rotulo, v, cor]) => (
          <div key={rotulo} className="rounded-xl border bg-white px-3.5 py-3" style={{ borderColor: 'var(--rbr-border)' }}>
            <div className="text-xs text-[color:var(--rbr-muted)]">{rotulo}</div>
            <div className="text-[17px] font-bold tabular-nums" style={{ color: v ? cor : undefined }}>{v == null ? '…' : brl(v)}</div>
          </div>
        ))}
      </div>

      <Card titulo="O que entrou e saiu">
        {!movs ? <Carregando /> : movs.length === 0 ? <Vazio>Nada lançado neste dia.</Vazio> : (
          <div className="flex flex-col divide-y" style={{ borderColor: 'var(--rbr-border)' }}>
            {movs.map(({ baixa: b, l }) => (
              <button key={b.id} type="button" className="flex items-center gap-3 py-2.5 text-left min-h-11" onClick={() => setDetalhe(l.id!)}>
                <span className="flex-1 min-w-0">
                  <span className="block text-[13px] font-semibold truncate"><NumeroOp id={l.operacao_id} numeroDe={numeroDe} />{l.descricao}</span>
                  <span className="block text-xs text-[color:var(--rbr-muted)] truncate">{[l.contraparte !== l.descricao ? l.contraparte : null, l.categoria_nome, apoio.contas.find((c) => c.id === b.conta_bancaria_id)?.nome ?? 'sem conta informada'].filter(Boolean).join(' · ')}</span>
                </span>
                <span className="text-[13px] font-bold tabular-nums whitespace-nowrap" style={{ color: l.tipo === 'receber' ? 'var(--rbr-positive)' : undefined }}>{l.tipo === 'receber' ? '+' : '−'} {brl(Number(b.valor))}</span>
              </button>
            ))}
          </div>
        )}
      </Card>

      {vencem.length > 0 && (
        <Card titulo={dia === hoje ? 'Vence hoje' : 'Vencia neste dia e continua em aberto'}>
          <div className="flex flex-col divide-y" style={{ borderColor: 'var(--rbr-border)' }}>
            {vencem.map((l) => (
              <div key={l.id} className="flex items-center gap-3 py-2">
                <span className="flex-1 min-w-0">
                  <span className="block text-[13px] font-semibold truncate"><NumeroOp id={l.operacao_id} numeroDe={numeroDe} />{l.contraparte ?? l.descricao}</span>
                  <span className="block text-xs text-[color:var(--rbr-muted)] truncate">{l.descricao}</span>
                </span>
                <span className="text-[13px] font-bold tabular-nums">{brl(l.saldo_aberto)}</span>
                <Botao variante="secundario" onClick={() => setBaixa(l)}>{l.tipo === 'pagar' ? 'Pagar' : 'Receber'}</Botao>
              </div>
            ))}
          </div>
        </Card>
      )}
      {detalhe && <DetalheLancamento id={detalhe} apoio={apoio} onFechar={() => setDetalhe(null)} onMudou={onMudou} />}
      {baixa && <BaixaModal lancamentos={[baixa]} apoio={apoio} onFechar={() => setBaixa(null)} onFeito={onMudou} />}
    </div>
  )
}

function Rapido({ dia, apoio, onMudou, onBaixar }: { dia: string; apoio: Apoio; onMudou: () => void; onBaixar: (l: Lancamento) => void }) {
  const ativas = apoio.contas.filter((c) => c.ativa)
  const [tipo, setTipo] = useState<TipoLanc>('pagar')
  const [valor, setValor] = useState('')
  const [descricao, setDescricao] = useState('')
  const [categoria, setCategoria] = useState('')
  const [conta, setConta] = useState(ativas.find((c) => c.padrao)?.id ?? ativas[0]?.id ?? '')
  const [forma, setForma] = useState('pix')
  const [recibo, setRecibo] = useState<File | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [msg, setMsg] = useState<{ tipo: 'erro' | 'ok'; texto: string } | null>(null)
  const [parecidas, setParecidas] = useState<Lancamento[]>([])

  const lancar = useCallback(async (mesmoAssim: boolean) => {
    setMsg(null)
    const v = parseValor(valor)
    if (!Number.isFinite(v) || v <= 0) return setMsg({ tipo: 'erro', texto: 'Informe o valor.' })
    if (!descricao.trim()) return setMsg({ tipo: 'erro', texto: 'Diga o que foi.' })
    if (!categoria) return setMsg({ tipo: 'erro', texto: 'Escolha a categoria, para o gasto entrar certo no Resultado.' })
    setSalvando(true)
    try {
      if (!mesmoAssim) {
        // Conta já lançada com o mesmo valor: paga a que existe, em vez de contar duas vezes.
        const { data, error } = await supabase.from('v_lancamentos').select('*').eq('tipo', tipo).eq('eh_teste', false).in('status', ['aberto', 'previsto']).eq('saldo_aberto', v).gte('data_vencimento', addDias(dia, -45)).lte('data_vencimento', addDias(dia, 45)).limit(3)
        if (error) throw error
        if (data.length) return setParecidas(data)
      }
      const doc = recibo ? await enviarDocumento(recibo, { direcao: tipo === 'pagar' ? 'recebido' : 'emitido', tipo: 'comprovante' }) : null
      const { error } = await supabase.rpc('criar_lancamentos', {
        p: {
          tipo, status: 'aberto', descricao: descricao.trim(), contraparte_nome: descricao.trim(), categoria_id: categoria, valor_total: v, data_emissao: dia, competencia: `${dia.slice(0, 7)}-01`,
          forma_pagamento: forma, conta_bancaria_id: conta || null, parcelas: [{ vencimento: dia, valor: v }], documento_ids: doc ? [doc.id] : [], pago: { data: dia, conta_bancaria_id: conta || null },
        } as unknown as Json,
      })
      if (error) throw error
      setMsg({ tipo: 'ok', texto: `Lançado: ${descricao.trim()}, ${brl(v)}.` })
      setValor('')
      setDescricao('')
      setRecibo(null)
      setParecidas([])
      onMudou()
    } catch (e) {
      setMsg({ tipo: 'erro', texto: erroMsg(e) })
    } finally {
      setSalvando(false)
    }
  }, [valor, descricao, categoria, tipo, dia, recibo, forma, conta, onMudou])

  return (
    <Card>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void lancar(false) }}>
        <div className="flex gap-2" role="radiogroup" aria-label="Entrou ou saiu">
          {([['pagar', 'Saiu dinheiro'], ['receber', 'Entrou dinheiro']] as const).map(([v, r]) => (
            <button key={v} type="button" role="radio" aria-checked={tipo === v} onClick={() => { setTipo(v); setCategoria(''); setParecidas([]) }} className="text-[13px] font-bold px-4 min-h-10 rounded-lg border flex-1 sm:flex-none" style={tipo === v ? { background: 'var(--ac)', borderColor: 'var(--ac)', color: '#fff' } : { borderColor: 'var(--rbr-border)' }}>{r}</button>
          ))}
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-[130px_minmax(0,1.5fr)_minmax(0,1.3fr)_minmax(0,1fr)_120px] gap-2.5">
          <Campo label="Valor (R$)"><CampoMoeda aria-label="Valor (R$)" value={valor} onChange={(e) => { setValor(e.target.value); setParecidas([]) }} className={inputClass} style={inputStyle} /></Campo>
          <Campo label="O que foi"><input aria-label="O que foi" value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder={tipo === 'pagar' ? 'Almoço, combustível…' : 'Reembolso, estadia…'} className={inputClass} style={inputStyle} /></Campo>
          <Campo label="Categoria" className="col-span-2 lg:col-span-1">
            <select aria-label="Categoria" value={categoria} onChange={(e) => setCategoria(e.target.value)} className={inputClass} style={inputStyle}>
              <option value="">Escolha…</option>
              <OpcoesCategoria categorias={apoio.categorias} tipo={tipo === 'pagar' ? 'despesa' : 'receita'} />
            </select>
          </Campo>
          <Campo label="Conta">
            <select aria-label="Conta" value={conta} onChange={(e) => setConta(e.target.value)} className={inputClass} style={inputStyle}>
              {ativas.map((c) => <option key={c.id} value={c.id!}>{c.nome}</option>)}
            </select>
          </Campo>
          <Campo label="Forma">
            <select aria-label="Forma" value={forma} onChange={(e) => setForma(e.target.value)} className={inputClass} style={inputStyle}>
              {Object.entries(FORMA_LABEL).map(([k, r]) => <option key={k} value={k}>{r}</option>)}
            </select>
          </Campo>
        </div>
        {parecidas.length > 0 && (
          <Aviso tipo="atencao">
            <div className="flex flex-col gap-2">
              <b>Já existe conta em aberto com esse valor. É esta?</b>
              {parecidas.map((l) => (
                <div key={l.id} className="flex items-center justify-between gap-2 flex-wrap">
                  <span>{l.contraparte ?? l.descricao}: {l.descricao}</span>
                  <Botao onClick={() => { setParecidas([]); onBaixar(l) }}>{tipo === 'pagar' ? 'É esta, pagar' : 'É esta, receber'}</Botao>
                </div>
              ))}
              <button type="button" className="text-xs font-bold underline self-start min-h-8" onClick={() => void lancar(true)}>Não, é outra coisa. Lançar mesmo assim</button>
            </div>
          </Aviso>
        )}
        {msg && <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>}
        <div className="flex items-center gap-3 flex-wrap">
          <Botao type="submit" disabled={salvando}>{salvando ? 'Lançando…' : 'Lançar'}</Botao>
          <label className="text-[13px] font-semibold cursor-pointer min-h-10 inline-flex items-center" style={{ color: 'var(--ac-texto)' }}>
            {recibo ? `Recibo: ${recibo.name}` : 'Juntar foto do recibo'}
            <input type="file" accept="image/*,application/pdf" className="sr-only" onChange={(e) => setRecibo(e.target.files?.[0] ?? null)} />
          </label>
        </div>
      </form>
    </Card>
  )
}
