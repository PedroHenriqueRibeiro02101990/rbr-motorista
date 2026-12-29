import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@rbr/shared/supabaseClient'
import { formatMoney, MOTIVO_PERDA_LABEL } from '@rbr/shared/format'
import { MARGEM_VERMELHO_ATE } from '../components/cotacao/PrecoVisual'

// Relatório comercial (visual aprovado "Relatorio-Comercial"): funil do período, motivos de perda e fechado no mês, com dados reais das cotações.
// Margem e lucro (antes na tela Serviços, que saiu) aparecem só para o gestor, e as colunas só são pedidas ao banco para ele.
// Pedidos recebidos, tempo até a 1ª cotação e canal não existem no sistema e ficaram de fora até existirem.
type Cot = { status: string; valor_total: number | null; motivo_perda: string | null; created_at: string; updated_at: string; eh_teste: boolean; margem_ajustada?: number | null; lucro_rbr?: number | null }
type Per = 'semana' | 'mes' | 'trimestre'
const DIAS: Record<Per, number> = { semana: 7, mes: 30, trimestre: 90 }

function Barra({ rotulo, n, max, cor }: { rotulo: string; n: number; max: number; cor: string }) {
  return (
    <div className="grid grid-cols-[110px_1fr_36px] items-center gap-3 text-[13px]">
      <span className="font-semibold" style={{ color: 'var(--mudo)' }}>{rotulo}</span>
      <span className="h-3 rounded-full" style={{ background: '#eceef2' }}>
        <span className="block h-3 rounded-full" style={{ width: `${max ? (n / max) * 100 : 0}%`, background: cor }} />
      </span>
      <b className="text-right tabular-nums">{n}</b>
    </div>
  )
}

export default function RelatorioComercial() {
  const [cots, setCots] = useState<Cot[] | null>(null)
  const [ops, setOps] = useState<number | null>(null)
  const [per, setPer] = useState<Per>('mes')
  const [gestor, setGestor] = useState<boolean | null>(null)

  useEffect(() => {
    void supabase.rpc('current_papel').then(({ data }) => setGestor((data as unknown as string) === 'gestor_rbr'))
  }, [])

  useEffect(() => {
    if (gestor === null) return
    let vivo = true
    const desde = new Date(Date.now() - 90 * 86_400_000).toISOString()
    void (async () => {
      const [c, o] = await Promise.all([
        supabase.from('cotacoes').select(gestor ? 'status, valor_total, motivo_perda, created_at, updated_at, eh_teste, margem_ajustada, lucro_rbr' : 'status, valor_total, motivo_perda, created_at, updated_at, eh_teste').gte('created_at', desde).is('cancelada_em', null).eq('eh_teste', false).limit(3000),
        supabase.from('operacoes').select('id', { count: 'exact', head: true }).gte('created_at', desde).eq('eh_teste', false),
      ])
      if (!vivo) return
      setCots((c.data ?? []) as unknown as Cot[])
      setOps(o.count ?? 0)
    })()
    return () => {
      vivo = false
    }
  }, [gestor])

  const dados = useMemo(() => {
    const lim = Date.now() - DIAS[per] * 86_400_000
    const doPer = (cots ?? []).filter((k) => new Date(k.created_at).getTime() >= lim)
    const enviadas = doPer.filter((k) => k.status !== 'rascunho')
    const aprovadas = doPer.filter((k) => k.status === 'convertida')
    const perdidas = doPer.filter((k) => k.status === 'perdida')
    const motivos = new Map<string, number>()
    for (const k of perdidas) motivos.set(k.motivo_perda ?? 'outro', (motivos.get(k.motivo_perda ?? 'outro') ?? 0) + 1)
    const decididas = aprovadas.length + perdidas.length
    const comMargem = enviadas.filter((k) => k.margem_ajustada != null)
    const margem = {
      media: comMargem.length ? comMargem.reduce((a, k) => a + Number(k.margem_ajustada), 0) / comMargem.length : null,
      vermelhas: comMargem.filter((k) => Number(k.margem_ajustada) < MARGEM_VERMELHO_ATE).length,
      comMargem: comMargem.length,
      lucroFechado: aprovadas.reduce((a, k) => a + Number(k.lucro_rbr ?? 0), 0),
    }
    return { margem, total: doPer.length, enviadas: enviadas.length, aprovadas: aprovadas.length, perdidas: perdidas.length, motivos: [...motivos.entries()].sort((a, b) => b[1] - a[1]), taxa: decididas ? Math.round((aprovadas.length / decididas) * 100) : null, fechado: aprovadas.reduce((a, k) => a + Number(k.valor_total ?? 0), 0) }
  }, [cots, per])

  const kpi = (r: string, v: string, perigo?: boolean) => (
    <div className="bg-white border rounded-2xl px-4 py-3 flex-1 min-w-[150px]" style={{ borderColor: perigo ? '#f2c4c0' : 'var(--rbr-border)', background: perigo ? '#fdeceb' : '#fff' }}>
      <div className="text-[11px]" style={{ color: 'var(--rbr-muted)' }}>{r}</div>
      <div className="text-[26px] font-extrabold leading-tight tabular-nums">{v}</div>
    </div>
  )
  const maxFunil = Math.max(dados.total, 1)
  const maxPerda = Math.max(...dados.motivos.map((m) => m[1]), 1)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-[20px] leading-tight font-bold text-[color:var(--tinta)]">Relatório comercial</h1>
          <div className="text-[13px] mt-1" style={{ color: 'var(--mudo)' }}>Últimos {DIAS[per]} dias · toda a equipe (testes ficam de fora)</div>
        </div>
        <div className="flex p-1 rounded-xl" style={{ background: '#eceef2' }} role="group" aria-label="Período">
          {(['semana', 'mes', 'trimestre'] as Per[]).map((p) => (
            <button key={p} type="button" onClick={() => setPer(p)} aria-pressed={per === p} className="text-[13px] font-bold px-4 py-1.5 rounded-lg" style={per === p ? { background: '#fff', color: 'var(--ac-texto)', boxShadow: '0 1px 3px rgba(31,36,48,.14)' } : { color: 'var(--mudo)' }}>
              {p === 'semana' ? 'Semana' : p === 'mes' ? 'Mês' : 'Trimestre'}
            </button>
          ))}
        </div>
      </div>
      {cots === null ? (
        <div className="p-8 text-center text-sm text-[color:var(--rbr-muted)]">Carregando…</div>
      ) : (
        <>
          <div className="flex gap-3 flex-wrap">
            {kpi('Cotações enviadas', String(dados.enviadas))}
            {kpi('Aprovação', dados.taxa == null ? '—' : `${dados.taxa}%`)}
            {kpi('Fechado no período', formatMoney(dados.fechado))}
            {gestor && kpi('Margem média das enviadas', dados.margem.media == null ? '—' : `${(dados.margem.media * 100).toFixed(1).replace('.', ',')}%`)}
            {gestor && kpi('Enviadas com margem baixa', `${dados.margem.vermelhas} de ${dados.margem.comMargem}`, dados.margem.vermelhas > 0)}
            {gestor && kpi('Lucro das aprovadas', formatMoney(dados.margem.lucroFechado))}
          </div>
          <div className="grid gap-3.5 items-start">
            <div className="bg-white border rounded-2xl p-5 flex flex-col gap-3" style={{ borderColor: 'var(--rbr-border)' }}>
              <div className="text-[11px] font-extrabold tracking-[0.08em]" style={{ color: 'var(--rbr-muted)' }}>FUNIL DO PERÍODO</div>
              <Barra rotulo="Cotações criadas" n={dados.total} max={maxFunil} cor="var(--ac)" />
              <Barra rotulo="Enviadas" n={dados.enviadas} max={maxFunil} cor="var(--ac)" />
              <Barra rotulo="Aprovadas" n={dados.aprovadas} max={maxFunil} cor="var(--ac)" />
              <Barra rotulo="Operações geradas" n={Math.min(ops ?? 0, dados.aprovadas)} max={maxFunil} cor="var(--ac)" />
              <div className="text-[11px] font-extrabold tracking-[0.08em] pt-3" style={{ color: 'var(--rbr-muted)' }}>POR QUE PERDEMOS · {dados.perdidas} COTAÇÕES</div>
              {dados.motivos.length === 0 ? <div className="text-[13px]" style={{ color: 'var(--rbr-muted)' }}>Nenhuma cotação perdida no período.</div> : dados.motivos.map(([m, n]) => <Barra key={m} rotulo={(MOTIVO_PERDA_LABEL as Record<string, string>)[m] ?? m} n={n} max={maxPerda} cor="#7f86bd" />)}
              {dados.motivos[0] && <div className="text-[12px]" style={{ color: 'var(--rbr-muted)' }}>{(MOTIVO_PERDA_LABEL as Record<string, string>)[dados.motivos[0][0]] ?? dados.motivos[0][0]} é o motivo número um.</div>}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
