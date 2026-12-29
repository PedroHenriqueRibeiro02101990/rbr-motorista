import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '@rbr/shared/supabaseClient'
import { formatMoney } from '@rbr/shared/format'

// Meus clientes (visual aprovado "Meus-Clientes"): a carteira de quem vende. O banco (RLS) já mostra só os clientes da pessoa;
// o gestor vê todos. Cliente sem cotação há mais de 30 dias aparece para reativar.
type Cli = { id: string; razao_social: string | null; nome_fantasia: string | null; cidade: string | null; uf: string | null; celular_whatsapp: string | null; condicoes_pagamento_prazo: string | null; created_at: string }
type Cot = { cliente_id: string | null; valor_total: number | null; created_at: string }
type Filtro = 'todos' | 'ativos' | 'reativar' | 'novos'

const DIA = 86_400_000
const soDigitos = (s: string | null) => (s ?? '').replace(/\D/g, '')

export default function MeusClientes() {
  const nav = useNavigate()
  const [clis, setClis] = useState<Cli[] | null>(null)
  const [cots, setCots] = useState<Cot[]>([])
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [busca, setBusca] = useState('')
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    let vivo = true
    void (async () => {
      const [c, k] = await Promise.all([
        supabase.from('clientes').select('id, razao_social, nome_fantasia, cidade, uf, celular_whatsapp, condicoes_pagamento_prazo, created_at').is('deleted_at', null).order('razao_social').limit(500),
        supabase.from('cotacoes').select('cliente_id, valor_total, created_at').eq('eh_teste', false).is('cancelada_em', null).order('created_at', { ascending: false }).limit(2000),
      ])
      if (!vivo) return
      if (c.error) setErro('Não consegui ler os clientes agora.')
      setClis((c.data ?? []) as unknown as Cli[])
      setCots((k.data ?? []) as unknown as Cot[])
    })()
    return () => {
      vivo = false
    }
  }, [])

  const linhas = useMemo(() => {
    const mes = new Date().toISOString().slice(0, 7)
    return (clis ?? []).map((c) => {
      const minhas = cots.filter((k) => k.cliente_id === c.id)
      const ultima = minhas[0]?.created_at ?? null
      const dias = ultima ? Math.floor((Date.now() - new Date(ultima).getTime()) / DIA) : null
      const noMes = minhas.filter((k) => k.created_at.startsWith(mes)).reduce((a, k) => a + Number(k.valor_total ?? 0), 0)
      const novo = Date.now() - new Date(c.created_at).getTime() < 30 * DIA
      const reativar = dias != null ? dias > 30 : !novo
      return { c, ultima, dias, noMes, novo, reativar }
    })
  }, [clis, cots])

  const cont = (f: Filtro) => linhas.filter((l) => (f === 'todos' ? true : f === 'ativos' ? !l.reativar : f === 'reativar' ? l.reativar : l.novo)).length
  const q = busca.trim().toLowerCase()
  const lista = linhas.filter((l) => (filtro === 'todos' ? true : filtro === 'ativos' ? !l.reativar : filtro === 'reativar' ? l.reativar : l.novo) && (!q || `${l.c.razao_social ?? ''} ${l.c.nome_fantasia ?? ''}`.toLowerCase().includes(q)))

  const TINTA = 'var(--tinta)', LINHA = 'var(--linha)'
  const pill = (id: Filtro, rotulo: string) => (
    <button key={id} type="button" onClick={() => setFiltro(id)} aria-pressed={filtro === id} className="text-[13px] font-semibold px-3.5 py-2 rounded-full border whitespace-nowrap" style={filtro === id ? { background: 'var(--ac-suave)', color: 'var(--ac-texto)', borderColor: 'transparent' } : { background: '#fff', color: 'var(--mudo)', borderColor: LINHA }}>
      {rotulo} · {cont(id)}
    </button>
  )
  const ha = (l: (typeof linhas)[number]) => (l.ultima ? (l.dias === 0 ? 'Última cotação hoje' : `Última cotação há ${l.dias} ${l.dias === 1 ? 'dia' : 'dias'}`) : 'Ainda sem cotação')

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar cliente" aria-label="Buscar clientes" className="flex-1 min-w-0 text-[14px] bg-white border rounded-[10px] px-2.5 py-2" style={{ borderColor: LINHA }} />
        <Link to="/cadastros?aba=clientes" className="text-[13px] font-semibold px-3.5 py-2 rounded-[10px] text-white whitespace-nowrap" style={{ background: 'var(--ac)' }}>+ Novo cliente</Link>
      </div>
      <div className="flex items-center gap-1.5 overflow-x-auto rbr-sem-barra">
        {pill('todos', 'Todos')}
        {pill('ativos', 'Ativos')}
        {pill('reativar', 'Para reativar')}
        {pill('novos', 'Novos')}
      </div>
      {erro && <div className="text-xs text-[color:var(--rbr-danger)]">{erro}</div>}
      <div className="bg-white border rounded-[14px] px-3" style={{ borderColor: LINHA }}>
        {clis === null ? (
          <div className="p-8 text-center text-sm text-[color:var(--rbr-muted)]">Carregando…</div>
        ) : lista.length === 0 ? (
          <div className="p-8 text-center text-sm text-[color:var(--rbr-muted)]">Nenhum cliente nesta lista.</div>
        ) : (
          lista.map((l, i) => {
            const nome = l.c.nome_fantasia ?? l.c.razao_social ?? 'Cliente'
            const zap = soDigitos(l.c.celular_whatsapp)
            return (
              <div key={l.c.id} className="flex items-center gap-2.5 py-2.5" style={{ borderTop: i ? `1px solid ${LINHA}` : undefined }}>
                <span className="w-[38px] h-[38px] rounded-full grid place-items-center flex-shrink-0 text-[13px] font-semibold" style={{ background: '#f0f2f5', color: 'var(--mudo)' }}>{nome[0]?.toUpperCase()}</span>
                <div className="flex-1 min-w-0">
                  <b className="block text-[14px] truncate">{nome}</b>
                  <small className="block truncate" style={{ color: 'var(--rbr-muted)' }}>{ha(l)}{l.noMes > 0 ? ` · ${formatMoney(l.noMes)} no mês` : ''}</small>
                  {l.reativar && <span className="inline-block text-[11px] font-semibold rounded-full px-2 py-0.5 mt-0.5" style={{ background: '#fbefd6', color: '#8a5f14' }}>sem cotação há mais de 30 dias — reativar</span>}
                </div>
                {l.reativar && zap && (
                  <a href={`https://wa.me/${zap.startsWith('55') ? zap : `55${zap}`}`} target="_blank" rel="noreferrer" className="hidden sm:inline-block text-[12px] font-semibold px-2.5 py-1.5 rounded-[10px] border" style={{ borderColor: LINHA, color: TINTA }}>Mensagem</a>
                )}
                <button type="button" onClick={() => nav(`/cotacao?nova=1&cliente=${l.c.id}`)} className="text-[12px] font-semibold px-2.5 py-1.5 rounded-[10px] whitespace-nowrap" style={{ background: 'var(--ac-suave)', color: 'var(--ac-texto)' }}>Nova cotação</button>
              </div>
            )
          })
        )}
      </div>
      <p className="text-[12px]" style={{ color: 'var(--rbr-muted)' }}>Cliente atual pula a Prospecção e já entra na cotação preenchida. Só os seus clientes aparecem aqui; se alguém precisar cotar para um cliente seu, o gestor faz a transferência.</p>
    </div>
  )
}
