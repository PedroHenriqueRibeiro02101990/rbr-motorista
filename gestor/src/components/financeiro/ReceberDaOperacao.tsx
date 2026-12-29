import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@rbr/shared/supabaseClient'
import { type Apoio, type Lancamento, brl, erroMsg, fmtData } from '../../lib/financeiro'
import { useNumerosOperacoes } from '../../lib/numeroServicoDb'
import { Aviso, Carregando, Modal, Pill, Vazio, inputClass, inputStyle } from './ui'
import { LancamentoForm, type LancamentoInicial } from './LancamentoModais'

interface SemConta { id: string; cliente_id: string | null; cliente: string; rota: string; valor: number }

/**
 * "Lançar da operação": escolhe a carga e o cartão abre com quem paga, valor, vencimento e forma para confirmar.
 * A carga já cria a própria conta a receber, então aqui se confirma essa conta. Só cria outra quando a carga não tem nenhuma, para não cobrar em dobro.
 */
export default function ReceberDaOperacao({ apoio, onFechar, onMudou }: { apoio: Apoio; onFechar: () => void; onMudou: () => void }) {
  const [contas, setContas] = useState<Lancamento[] | null>(null)
  const [semConta, setSemConta] = useState<SemConta[]>([])
  const [busca, setBusca] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [editar, setEditar] = useState<Lancamento | null>(null)
  const [nova, setNova] = useState<LancamentoInicial | null>(null)

  useEffect(() => {
    void (async () => {
      const [l, o] = await Promise.all([
        supabase.from('v_lancamentos').select('*').eq('tipo', 'receber').eq('eh_teste', false).not('operacao_id', 'is', null).neq('status', 'cancelado').order('created_at', { ascending: false }).limit(800),
        supabase.from('operacoes').select('id, cliente_id, cotacao_id').is('deleted_at', null).eq('eh_teste', false).neq('status', 'cancelada').order('created_at', { ascending: false }).limit(300),
      ])
      if (l.error || o.error) return setErro(erroMsg(l.error ?? o.error))
      const comConta = new Set(l.data.map((x) => x.operacao_id))
      const faltam = o.data.filter((x) => !comConta.has(x.id) && x.cotacao_id)
      const cots = faltam.length ? ((await supabase.from('cotacoes').select('id, cidade_origem, cidade_destino, valor_total').in('id', faltam.map((x) => x.cotacao_id!))).data ?? []) : []
      setSemConta(
        faltam.flatMap((x) => {
          const c = cots.find((k) => k.id === x.cotacao_id)
          const cli = apoio.clientes.find((k) => k.id === x.cliente_id)
          return c && Number(c.valor_total) > 0 ? [{ id: x.id, cliente_id: x.cliente_id, cliente: cli?.nome_fantasia ?? cli?.razao_social ?? 'Cliente', rota: `${c.cidade_origem ?? '—'} → ${c.cidade_destino ?? '—'}`, valor: Number(c.valor_total) }] : []
        }),
      )
      setContas(l.data.filter((x) => x.status === 'aberto' || x.status === 'previsto'))
    })()
  }, [apoio.clientes])

  const numeroDe = useNumerosOperacoes([...(contas ?? []).map((l) => l.operacao_id!), ...semConta.map((o) => o.id)])
  const acha = (...t: (string | null)[]) => t.join(' ').toLowerCase().includes(busca.trim().toLowerCase())
  const listaContas = useMemo(() => contas ?? [], [contas]).filter((l) => acha(numeroDe(l.operacao_id!), l.contraparte, l.descricao))
  const listaSem = semConta.filter((o) => acha(numeroDe(o.id), o.cliente, o.rota))

  if (editar) return <LancamentoForm tipoInicial="receber" apoio={apoio} editar={editar} onFechar={() => setEditar(null)} onSalvo={() => { onMudou(); onFechar() }} />
  if (nova) return <LancamentoForm tipoInicial="receber" apoio={apoio} inicial={nova} onFechar={() => setNova(null)} onSalvo={() => { onMudou(); onFechar() }} />

  const LINHA = 'w-full text-left flex items-center gap-3 rounded-xl border px-3.5 py-3 min-h-11 hover:bg-[color:var(--rbr-muted-bg)]'
  return (
    <Modal titulo="Lançar recebimento da operação" onFechar={onFechar} largura="max-w-2xl">
      <div className="text-[13px] text-[color:var(--rbr-muted)]">Escolha a carga. O cliente, o valor e o prazo combinado já vêm preenchidos para você confirmar.</div>
      <input autoFocus value={busca} onChange={(e) => setBusca(e.target.value)} className={inputClass} style={inputStyle} placeholder="Número da carga ou cliente" aria-label="Buscar carga" />
      {erro && <Aviso>{erro}</Aviso>}
      {!contas ? (
        !erro && <Carregando />
      ) : listaContas.length + listaSem.length === 0 ? (
        <Vazio>Nenhuma carga com recebimento em aberto.</Vazio>
      ) : (
        <div className="flex flex-col gap-2 max-h-[55vh] overflow-y-auto">
          {listaSem.map((o) => (
            <button key={o.id} type="button" className={LINHA} style={{ borderColor: 'var(--ac)' }} onClick={() => setNova({ operacao_id: o.id, cliente_id: o.cliente_id, descricao: `Frete ${o.rota}`, valor_total: o.valor, categoria_id: apoio.categorias.find((c) => c.codigo === 'receita_frete')?.id } as LancamentoInicial)}>
              <span className="flex-1 min-w-0">
                <span className="block text-[13px] font-bold truncate">{numeroDe(o.id)} · {o.cliente}</span>
                <span className="block text-xs text-[color:var(--rbr-muted)] truncate">{o.rota} · ainda sem conta a receber</span>
              </span>
              <span className="text-[13px] font-bold tabular-nums">{brl(o.valor)}</span>
            </button>
          ))}
          {listaContas.map((l) => (
            <button key={l.id} type="button" className={LINHA} style={{ borderColor: 'var(--rbr-border)' }} onClick={() => setEditar(l)}>
              <span className="flex-1 min-w-0">
                <span className="block text-[13px] font-bold truncate">{numeroDe(l.operacao_id!)} · {l.contraparte ?? '—'}</span>
                <span className="block text-xs text-[color:var(--rbr-muted)] truncate">vence {fmtData(l.data_vencimento)}{l.vencimento_estimado ? ' (estimado)' : ''}{l.forma_pagamento ? ` · ${l.forma_pagamento}` : ''}</span>
              </span>
              <span className="flex flex-col items-end gap-1">
                <span className="text-[13px] font-bold tabular-nums">{brl(l.saldo_aberto)}</span>
                <Pill situacao={l.situacao ?? ''} />
              </span>
            </button>
          ))}
        </div>
      )}
    </Modal>
  )
}
