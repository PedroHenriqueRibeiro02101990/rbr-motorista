import { useCallback, useEffect, useState } from 'react'
import { docEmLista } from '@rbr/shared/documento'
import { supabase } from '@rbr/shared/supabaseClient'
import { type Apoio, type Lancamento, brl, fmtData, hojeISO, lerParametro, whatsappLink } from '../../lib/financeiro'
import { montarRelatorio, relatorioCsv, type OperacaoRetencao } from '../../lib/relatorioRetencoes'
import type { RegrasRetencao } from '../../lib/retencoesFrete'
import { avisoComprovante, mesesInss, nomeMes, resumoMes, type LinhaInss, type MesInss } from '../../lib/inss'
import { useConfirmacao } from '../Confirmacao'
import { BaixaModal } from './LancamentoModais'
import { Aviso, Botao, Campo, Card, Modal, inputClass, inputStyle } from './ui'

// INSS descontado do motorista autônomo. Fica dentro do Contas a pagar: é dinheiro do motorista que a RBR guarda e recolhe até o dia 20.

const SITUACAO = {
  pago: { texto: 'Recolhido', cor: 'var(--rbr-positive)' },
  a_pagar: { texto: 'A recolher', cor: 'var(--ac-texto)' },
  vencido: { texto: 'Vencido', cor: 'var(--rbr-danger)' },
  sem_conta: { texto: 'Conferir com o contador', cor: '#8A5A00' },
}

export function FaixaInss({ apoio, versao, onMudou }: { apoio: Apoio; versao: number; onMudou: () => void }) {
  const [meses, setMeses] = useState<MesInss[]>([])
  const [contas, setContas] = useState<Lancamento[]>([])
  const [erro, setErro] = useState<string | null>(null)
  const [aberto, setAberto] = useState(false)
  const [pagar, setPagar] = useState<Lancamento[] | null>(null)

  const carregar = useCallback(async () => {
    const [l, c] = await Promise.all([
      supabase.from('v_inss_retido_mensal').select('*').order('competencia', { ascending: false }),
      supabase.from('v_lancamentos').select('*').like('origem_chave', 'op:%:inss').neq('status', 'cancelado').limit(1000),
    ])
    setErro(l.error || c.error ? 'Não consegui carregar o INSS retido.' : null)
    const doInss = (c.data ?? []).filter((x) => x.origem_chave?.endsWith(':inss'))
    setContas(doInss)
    setMeses(mesesInss((l.data ?? []) as LinhaInss[], doInss.map((x) => ({ id: x.id!, competencia: x.competencia!, saldo_aberto: Number(x.saldo_aberto ?? 0) })), apoio.feriados, hojeISO()))
  }, [apoio.feriados])
  useEffect(() => { void carregar() }, [carregar, versao])

  if (erro) return <Aviso>{erro}</Aviso>
  if (!meses.length) return null
  // Em destaque: o mais antigo que ainda falta recolher.
  const pendente = meses.filter((m) => m.situacao === 'vencido' || m.situacao === 'a_pagar').at(-1)

  return (
    <>
      <div className="rounded-xl border px-4 py-3 flex items-center justify-between gap-3 flex-wrap bg-white" style={{ borderColor: 'var(--rbr-border)' }}>
        <div className="text-[13px] min-w-0">
          <b>INSS descontado dos motoristas.</b>{' '}
          {pendente ? <span style={{ color: SITUACAO[pendente.situacao].cor }}>{resumoMes(pendente)}.</span> : <span className="text-[color:var(--rbr-muted)]">Nenhuma guia em aberto.</span>}
        </div>
        <Botao variante="secundario" onClick={() => setAberto(true)}>Ver por mês</Botao>
      </div>
      {aberto && !pagar && (
        <Modal titulo="INSS descontado dos motoristas" onFechar={() => setAberto(false)} largura="max-w-2xl">
          <div className="text-[13px] text-[color:var(--rbr-muted)]">
            O motorista autônomo recebe o frete já com o desconto. A RBR recolhe até o dia 20 do mês seguinte e manda o comprovante para ele.
          </div>
          <div className="flex flex-col gap-3 max-h-[62vh] overflow-y-auto">
            {meses.map((m) => (
              <Mes key={m.competencia} m={m} onPagar={() => setPagar(contas.filter((c) => c.competencia === m.competencia && Number(c.saldo_aberto) > 0))} />
            ))}
          </div>
        </Modal>
      )}
      {pagar && <BaixaModal lancamentos={pagar} apoio={apoio} onFechar={() => setPagar(null)} onFeito={() => { setPagar(null); onMudou() }} />}
    </>
  )
}

function Mes({ m, onPagar }: { m: MesInss; onPagar: () => void }) {
  const s = SITUACAO[m.situacao]
  const [erro, setErro] = useState<string | null>(null)

  async function comprovante(l: LinhaInss) {
    setErro(null)
    try {
      const [{ comprovanteInssPdf }, empresa] = await Promise.all([import('../../lib/comprovanteInssPdf'), lerParametro<{ razao_social?: string; cnpj?: string }>('dados_empresa')])
      const url = URL.createObjectURL(comprovanteInssPdf(l, empresa ?? {}))
      Object.assign(document.createElement('a'), { href: url, download: `INSS-${l.competencia.slice(0, 7)}-${l.parceiro_nome.split(' ')[0]}.pdf` }).click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
    } catch {
      setErro('Não consegui gerar o comprovante. Tente de novo.')
    }
  }
  /** Planilha do mês para a contabilidade: uma linha por carga, com INSS, SEST, SENAT, IRRF e líquido, e o total por CPF. */
  async function planilha() {
    setErro(null)
    try {
      const mes = m.competencia.slice(0, 7)
      const vizinho = (d: number) => { const t = new Date(`${mes}-15T12:00:00Z`); t.setUTCMonth(t.getUTCMonth() + d); return `${t.toISOString().slice(0, 7)}-01` }
      // O imposto é do mês do pagamento: busca as cargas entregues no mês anterior, no mês e no seguinte, e a planilha separa pelo pagamento.
      const { data: cond, error } = await supabase.from('condicoes_pagamento_operacao').select('operacao_id, parceiro_id, frete_bruto, inss_base, inss_retido, retencao_aplica').in('inss_competencia', [vizinho(-1), vizinho(0), vizinho(1)]).eq('retencao_aplica', true)
      if (error) throw error
      const ids = (cond ?? []).map((c) => c.operacao_id as string)
      const parceiros = [...new Set((cond ?? []).map((c) => c.parceiro_id as string))]
      const pagTipos = (supabase as unknown as { from: (t: string) => { select: (c: string) => { in: (k: string, v: string[]) => { in: (k: string, v: string[]) => Promise<{ data: { operacao_id: string; valor: number | null; payload_sanitizado: { dataPagamento?: string } | null }[] | null }> } } } }).from('repom_operacoes').select('operacao_id, valor, payload_sanitizado').in('operacao_id', ids).in('tipo', ['autorizacao_adiantamento', 'autorizacao_saldo'])
      const [ops, ciots, pes, regras, pags] = await Promise.all([
        supabase.from('operacoes').select('id, entregue_em, cotacoes!operacoes_cotacao_id_fkey(numero_servico)').in('id', ids),
        supabase.from('operacao_ciot_vpo').select('operacao_id, ciot, ciot_origem').in('operacao_id', ids),
        supabase.from('pessoas').select('id, nome, cpf').in('id', parceiros),
        lerParametro<RegrasRetencao>('retencoes_frete_regras'),
        pagTipos,
      ])
      const op = new Map((ops.data ?? []).map((o) => [o.id as string, o as unknown as { entregue_em: string | null; cotacoes: { numero_servico: number | null } | null }]))
      const ci = new Map((ciots.data ?? []).map((c) => [c.operacao_id as string, c]))
      const pe = new Map((pes.data ?? []).map((x) => [x.id as string, x]))
      const pg = new Map<string, { data: string; valor: number }[]>()
      for (const x of pags.data ?? []) { const d = x.payload_sanitizado?.dataPagamento; if (d && x.valor) pg.set(x.operacao_id, [...(pg.get(x.operacao_id) ?? []), { data: d.slice(0, 10), valor: Number(x.valor) }]) }
      const linhas: OperacaoRetencao[] = (cond ?? []).map((c) => {
        const o = op.get(c.operacao_id as string); const k = ci.get(c.operacao_id as string); const p = pe.get(c.parceiro_id as string)
        return { operacao_id: c.operacao_id as string, numero: o?.cotacoes?.numero_servico ? `S-${String(o.cotacoes.numero_servico).padStart(4, '0')}` : String(c.operacao_id).slice(0, 8), parceiro_id: c.parceiro_id as string, parceiro_nome: p?.nome ?? '—', cpf: p?.cpf ?? null, ciot: (k?.ciot as string | null) ?? null, emissora: (k?.ciot_origem as string | null) ?? null, data: o?.entregue_em?.slice(0, 10) ?? null, pagamentos: pg.get(c.operacao_id as string), frete_bruto: Number(c.frete_bruto ?? 0), inss_base: Number(c.inss_base ?? 0), inss_retido: Number(c.inss_retido ?? 0), retencao_aplica: !!c.retencao_aplica }
      })
      const csv = relatorioCsv(mes, montarRelatorio(mes, linhas, regras))
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
      Object.assign(document.createElement('a'), { href: url, download: `retencoes-frete-${mes}.csv` }).click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
    } catch {
      setErro('Não consegui montar a planilha do mês. Tente de novo.')
    }
  }
  async function avisar(l: LinhaInss) {
    // Abre a janela já no clique: depois do await o navegador bloquearia.
    const janela = window.open('', '_blank')
    const { data } = await supabase.from('pessoas').select('celular').eq('id', l.parceiro_id).maybeSingle()
    const link = whatsappLink(data?.celular, avisoComprovante(l))
    if (janela) janela.location.href = link
    else window.location.href = link
  }

  return (
    <div className="rounded-xl border p-3.5 flex flex-col gap-2" style={{ borderColor: 'var(--rbr-border)' }}>
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <div className="text-sm font-bold first-letter:uppercase">{nomeMes(m.competencia)}</div>
          <div className="text-xs text-[color:var(--rbr-muted)]">vence {fmtData(m.vencimento)} · <span className="font-semibold" style={{ color: s.cor }}>{s.texto}</span></div>
        </div>
        <div className="flex items-center gap-3">
          <Botao variante="secundario" onClick={() => void planilha()}>Planilha para o contador</Botao>
          <span className="text-[15px] font-bold tabular-nums">{brl(m.total)}</span>
          {(m.situacao === 'a_pagar' || m.situacao === 'vencido') && <Botao onClick={onPagar}>Marcar como recolhido</Botao>}
        </div>
      </div>
      {m.situacao === 'sem_conta' && <div className="text-xs" style={{ color: '#8A5A00' }}>Este mês é de antes da regra: o sistema calculou o desconto, mas não lançou a guia. Confirme com o contador se foi recolhido.</div>}
      {m.linhas.map((l) => (
        <div key={l.parceiro_id} className="border-t pt-2 flex items-center justify-between gap-2 flex-wrap" style={{ borderColor: 'var(--rbr-border)' }}>
          <div className="min-w-0">
            <div className="text-[13px] font-semibold truncate">{l.parceiro_nome}</div>
            <div className="text-xs text-[color:var(--rbr-muted)] tabular-nums">{docEmLista(l.parceiro_cpf) || 'sem CPF'} · frete {brl(Number(l.frete_bruto))} · INSS <b className="text-[color:var(--tinta)]">{brl(Number(l.inss_retido))}</b></div>
          </div>
          <div className="flex gap-2">
            <Botao variante="secundario" onClick={() => void comprovante(l)}>Comprovante</Botao>
            <Botao variante="secundario" onClick={() => void avisar(l)}>WhatsApp</Botao>
          </div>
        </div>
      ))}
      {erro && <Aviso>{erro}</Aviso>}
    </div>
  )
}

type Parametros = {
  inss_aliquota_retencao: number
  inss_base_frete: number
  inss_teto_salario_contribuicao: number | null
  sest_senat_ativo: boolean
  irrf_ativo: boolean
}
const numero = (s: string) => {
  const v = Number(s.replace(/\./g, '').replace(',', '.'))
  return s.trim() === '' || !Number.isFinite(v) ? null : v
}

export function ParametrosRetencao() {
  const [p, setP] = useState<Parametros | null>(null)
  const [teto, setTeto] = useState('')
  const [aliq, setAliq] = useState('')
  const [base, setBase] = useState('')
  const { confirmacao, rodar, ocupado } = useConfirmacao()

  const carregar = useCallback(async () => {
    const v = await lerParametro<Parametros>('retencoes_parceiro')
    setP(v)
    setTeto(v?.inss_teto_salario_contribuicao != null ? String(v.inss_teto_salario_contribuicao).replace('.', ',') : '')
    setAliq(v ? String(v.inss_aliquota_retencao * 100).replace('.', ',') : '11')
    setBase(v ? String(v.inss_base_frete * 100).replace('.', ',') : '20')
  }, [])
  useEffect(() => { void carregar() }, [carregar])

  if (!p) return null
  return (
    <Card titulo="INSS descontado do motorista autônomo">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <Campo label="INSS retido (%)">
          <input value={aliq} onChange={(e) => setAliq(e.target.value)} inputMode="decimal" className={inputClass} style={inputStyle} />
        </Campo>
        <Campo label="Base: % do frete bruto">
          <input value={base} onChange={(e) => setBase(e.target.value)} inputMode="decimal" className={inputClass} style={inputStyle} />
        </Campo>
        <Campo label="Teto do INSS no mês (R$)" dica="Em 2026 é R$ 8.475,55 e muda todo janeiro. Vazio = sem limite.">
          <input value={teto} onChange={(e) => setTeto(e.target.value)} inputMode="decimal" className={inputClass} style={inputStyle} />
        </Campo>
      </div>
      <div className="text-xs text-[color:var(--rbr-muted)] mt-2">
        SEST/SENAT: {p.sest_senat_ativo ? 'ligado' : 'desligado, a confirmar com o contador'}. IRRF: {p.irrf_ativo ? 'ligado' : 'não calculado, a confirmar com o contador'}. O pedágio não entra na base.
      </div>
      {confirmacao}
      <div className="mt-2">
        <Botao
          disabled={ocupado}
          onClick={() =>
            void rodar('Regra do INSS salva. Vale para as próximas condições de pagamento.', async () => {
              const a = numero(aliq)
              const b = numero(base)
              if (a == null || a <= 0 || a > 100) throw new Error('Percentual do INSS inválido.')
              if (b == null || b <= 0 || b > 100) throw new Error('Percentual da base inválido.')
              const novo = { ...p, inss_aliquota_retencao: a / 100, inss_base_frete: b / 100, inss_teto_salario_contribuicao: numero(teto) }
              const { error } = await supabase.from('parametros_sistema').update({ valor: novo }).eq('chave', 'retencoes_parceiro')
              if (error) throw error
              await carregar()
            })
          }
        >
          {ocupado ? 'Salvando…' : 'Salvar regra do INSS'}
        </Botao>
      </div>
    </Card>
  )
}
