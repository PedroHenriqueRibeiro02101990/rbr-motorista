import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '@rbr/shared/supabaseClient'
import { formatMoney } from '@rbr/shared/format'
import type { FrotaMapLinha, FrotaMapPonto } from '@rbr/shared/FrotaMap'
import { COR_SINAL, type CargaMapa, type MotoristaMapa } from '../components/mapa/MapaOperacional'
import { DetalheMotorista, DetalheViagem } from '../components/inicio/DetalheViagem'
import { Agenda, Esteira, Viagens } from '../components/inicio/PainelCargas'
import PendenciasInicio from '../components/inicio/PendenciasInicio'
import RetornosDoDia from '../components/inicio/RetornosDoDia'
import { haQuanto } from '../components/inicio/util'
import { useAoVivo } from '../lib/aoVivo'
import type { CargaDia } from '../lib/cargasDoDia'
import { lerCargasDoDia } from '../lib/cargasDoDiaDb'
import { blocosDaFuncao, funcaoInicial, type FuncaoInicio } from '../lib/inicioPorFuncao'
import { plural } from '../lib/plural'
import InicioFuncao from './InicioFuncao'

const FrotaMap = lazy(() => import('@rbr/shared/FrotaMap'))

// Início do gestor: como está o negócio agora, sem lista de cobrança. Quatro números, onde estão as cargas, quem está na estrada e
// o que coleta e entrega. O que espera alguém fica em um cartão só, no fim (PendenciasInicio).

type Painel = {
  gerado_em: string
  operacao: { ativas: number; coletas_hoje: number; entregas_hoje: number; motoristas_online: number }
  caixa: { saldo_contas: number; receber_30: number; pagar_30: number; saldo_minimo: number | null }
}
type Selecao = { tipo: 'viagem' | 'motorista'; id: string } | null

const NA_RUA = new Set(['carregando', 'em_transito', 'em_viagem', 'entregue'])
const LINHA = { borderColor: 'var(--linha)' }

function n(v: unknown): number {
  const x = Number(v ?? 0)
  return Number.isFinite(x) ? x : 0
}
const coord = (c: [number, number] | null) => (c ? ([Number(c[0]), Number(c[1])] as [number, number]) : null)
const reais = (v: number) => formatMoney(v).replace(/,\d{2}$/, '')

function Numero({ rotulo, valor, nota, para, ruim }: { rotulo: string; valor: string; nota: string; para: string; ruim?: boolean }) {
  return (
    <Link to={para} className="bg-white border rounded-2xl px-5 py-4 block transition-shadow hover:shadow-[0_6px_18px_rgba(31,36,48,.08)]" style={LINHA}>
      <span className="block text-[13px]" style={{ color: 'var(--mudo)' }}>{rotulo}</span>
      <span className="block text-[26px] sm:text-[30px] leading-tight font-bold tabular-nums mt-1 whitespace-nowrap" style={{ fontFamily: 'Archivo, sans-serif', color: ruim ? '#b42318' : 'var(--tinta)' }}>{valor}</span>
      <span className="block text-[13px] mt-1" style={{ color: 'var(--mudo)' }}>{nota}</span>
    </Link>
  )
}

export default function Inicio({ nome, papel }: { nome?: string; papel?: string }) {
  // F05: visão por função. O gestor vê sempre a geral (as áreas já estão no menu do topo); os outros, a da própria função.
  const [funcaoPessoa, setFuncaoPessoa] = useState<FuncaoInicio>('geral')
  useEffect(() => {
    let vivo = true
    void (async () => {
      const { data: eu } = await supabase.rpc('current_pessoa_id')
      if (!eu) return
      const { data } = await supabase.from('funcoes_pessoa' as never).select('funcao').eq('pessoa_id', eu).eq('ativo', true)
      if (vivo) setFuncaoPessoa(funcaoInicial(((data ?? []) as unknown as { funcao: string }[]).map((x) => x.funcao), null))
    })()
    return () => {
      vivo = false
    }
  }, [])
  const visao: FuncaoInicio = papel === 'gestor_rbr' ? 'geral' : papel === 'operacao' || papel === 'fiscal' || papel === 'comercial' ? papel : funcaoPessoa
  if (visao === 'operacao' || visao === 'fiscal' || visao === 'comercial') {
    return (
      <div className="flex flex-col gap-3">
        {visao === 'comercial' && <RetornosDoDia />}
        <InicioFuncao funcao={visao} nome={nome} />
      </div>
    )
  }
  return <InicioGeral nome={nome} visao={visao} />
}

function InicioGeral({ nome, visao }: { nome?: string; visao: FuncaoInicio }) {
  const blocos = blocosDaFuncao(visao)
  const [painel, setPainel] = useState<Painel | null>(null)
  const [mapa, setMapa] = useState<CargaMapa[]>([])
  const [motoristas, setMotoristas] = useState<MotoristaMapa[]>([])
  const [cargas, setCargas] = useState<CargaDia[] | null>(null)
  const [erroCargas, setErroCargas] = useState(false)
  const [carregado, setCarregado] = useState(false)
  const [erro, setErro] = useState(false)
  const [verMapa, setVerMapa] = useState(false)
  const [sel, setSel] = useState<Selecao>(null)
  const [vendas, setVendas] = useState<{ total: number; margem: number | null; qtd: number } | null>(null)
  const [resumo, setResumo] = useState<{ texto: string; em: string } | null>(null)
  const [gerandoResumo, setGerandoResumo] = useState(false)
  const [erroResumo, setErroResumo] = useState<string | null>(null)
  const ocupado = useRef(false)

  const lerCargas = useCallback(() => lerCargasDoDia().then((l) => { setCargas(l); setErroCargas(false) }, () => setErroCargas(true)), [])
  const lerVendas = useCallback(async () => {
    const ini = new Date()
    ini.setDate(1)
    ini.setHours(0, 0, 0, 0)
    // Fechadas neste mês. Margem: média ponderada pelo valor (só leitura).
    const { data, error } = await supabase.from('cotacoes').select('valor_total, margem_ajustada').eq('status', 'convertida').eq('eh_teste', false).gte('updated_at', ini.toISOString())
    if (error) return
    const l = (data ?? []).filter((c) => Number(c.valor_total) > 0), comMargem = l.filter((c) => c.margem_ajustada != null)
    const soma = (x: typeof l) => x.reduce((a, c) => a + Number(c.valor_total), 0)
    const base = soma(comMargem)
    setVendas({ total: soma(l), qtd: l.length, margem: base > 0 ? comMargem.reduce((a, c) => a + Number(c.margem_ajustada) * Number(c.valor_total), 0) / base : null })
  }, [])
  const carregar = useCallback(async () => {
    if (ocupado.current) return
    ocupado.current = true
    const [p, m] = await Promise.all([supabase.rpc('painel_inicio'), supabase.rpc('mapa_operacional'), lerCargas(), lerVendas()])
    ocupado.current = false
    setCarregado(true)
    setErro(!!(p.error ?? m.error))
    if (!p.error) setPainel(p.data as unknown as Painel)
    if (!m.error) {
      const d = m.data as unknown as { cargas?: CargaMapa[]; motoristas?: MotoristaMapa[] } | null
      setMapa(d?.cargas ?? [])
      setMotoristas(d?.motoristas ?? [])
    }
  }, [lerCargas, lerVendas])

  useEffect(() => { void carregar() }, [carregar])
  useAoVivo(() => void carregar())

  async function gerarResumo() {
    setGerandoResumo(true)
    setErroResumo(null)
    const { data, error } = await supabase.functions.invoke('resumo-dia', { body: {} })
    setGerandoResumo(false)
    if (error || !data?.ok) {
      let texto = 'Não foi possível gerar o resumo agora.'
      try {
        texto = (await (error as unknown as { context: Response }).context.json())?.erro ?? texto
      } catch {
        texto = data?.erro ?? texto
      }
      return setErroResumo(texto)
    }
    setResumo({ texto: data.texto, em: data.gerado_em })
  }

  const viagens = useMemo(() => mapa.filter((c) => c.status === 'liberada_coleta' || NA_RUA.has(c.status)), [mapa])
  // Na estrada primeiro; depois quem está na coleta ou já entregou.
  const ordenadas = useMemo(() => {
    const peso = (c: CargaMapa) => (['em_transito', 'em_viagem'].includes(c.status) ? 0 : c.status === 'entregue' ? 2 : 1)
    return [...viagens].sort((a, b) => peso(a) - peso(b))
  }, [viagens])
  const viagemSel = sel?.tipo === 'viagem' ? (viagens.find((c) => c.id === sel.id) ?? null) : null
  const motoristaSel = sel?.tipo === 'motorista' ? (motoristas.find((m) => m.id === sel.id) ?? null) : null
  const semSinal = useMemo(() => viagens.filter((c) => c.sinal === 'alerta'), [viagens])

  // O prefixo do id diz o que foi clicado no mapa (c = caminhão, m = motorista livre).
  const pontos = useMemo<FrotaMapPonto[]>(() => [
    ...viagens.flatMap((c): FrotaMapPonto[] => (c.ultima ? [{ id: `c:${c.id}`, lat: Number(c.ultima.lat), lng: Number(c.ultima.lng), nome: c.motorista ?? `${c.origem} → ${c.destino}`, subtitulo: c.placa ?? undefined, capturadoEm: c.ultima.em, fonte: c.ultima.fonte === 'wialon' ? 'wialon' : 'app_celular', cor: COR_SINAL[c.sinal ?? 'sem'] ?? COR_SINAL.sem }] : [])),
    ...motoristas.map((m): FrotaMapPonto => ({ id: `m:${m.id}`, lat: Number(m.lat), lng: Number(m.lng), nome: m.nome, subtitulo: 'disponível', capturadoEm: m.em, fonte: m.fonte === 'wialon' ? 'wialon' : 'app_celular', cor: COR_SINAL.sem, discreto: true })),
  ], [viagens, motoristas])
  const { linhas, foco } = useMemo(() => {
    const c = viagemSel
    if (!c) return { linhas: [] as FrotaMapLinha[], foco: undefined }
    const atual = c.ultima ? ([Number(c.ultima.lat), Number(c.ultima.lng)] as [number, number]) : null
    const o = coord(c.origem_coord), d = coord(c.destino_coord)
    const ls: FrotaMapLinha[] = []
    if (c.trilha.length > 1) ls.push({ id: 'trilha', pontos: c.trilha.map((t) => [Number(t[0]), Number(t[1])] as [number, number]) })
    const de = atual ?? o
    if (de && d) ls.push({ id: 'falta', pontos: [de, d], tracejada: true })
    return { linhas: ls, foco: [atual, o, d].filter((p): p is [number, number] => !!p) }
  }, [viagemSel])

  const op = painel?.operacao, caixa = painel?.caixa
  const saldo = n(caixa?.saldo_contas), projecao30 = saldo + n(caixa?.receber_30) - n(caixa?.pagar_30)
  const minimo = caixa?.saldo_minimo != null ? n(caixa.saldo_minimo) : null
  const naRua = viagens.filter((c) => NA_RUA.has(c.status)).length
  const hora = new Date().getHours()
  const saudacao = hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite'
  const primeiroNome = (nome ?? '').split(' ')[0]
  const hoje = [op?.coletas_hoje && plural(op.coletas_hoje, 'coleta', 'coletas'), op?.entregas_hoje && plural(op.entregas_hoje, 'entrega', 'entregas')].filter(Boolean).join(' e ')
  const frase = carregado ? `${naRua ? plural(naRua, 'caminhão', 'caminhões') : 'Nenhum caminhão'} na rua agora${hoje ? ` e ${hoje} para hoje` : ''}.` : 'Carregando o dia…'

  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-end justify-between gap-3 flex-wrap pt-1">
        <div>
          <h1 className="text-[26px] sm:text-[30px] leading-tight font-bold" style={{ color: 'var(--tinta)' }}>{saudacao}{primeiroNome ? `, ${primeiroNome}` : ''}</h1>
          <p className="text-[15px] mt-1" style={{ color: 'var(--mudo)' }}>{frase}</p>
        </div>
        <button type="button" onClick={() => void gerarResumo()} disabled={gerandoResumo} className="text-[13px] font-semibold px-4 min-h-10 rounded-xl border bg-white disabled:opacity-60" style={{ ...LINHA, color: 'var(--ac-texto)' }}>{gerandoResumo ? 'Escrevendo o resumo…' : 'Resumo do dia com IA'}</button>
      </header>

      {(resumo || erroResumo) && (
        <section role="status" className="rounded-2xl px-5 py-4 flex items-start gap-4 bg-white border" style={LINHA}>
          <div className="flex-1 min-w-0">
            {resumo && <p className="text-[14px] leading-relaxed max-w-[75ch]" style={{ color: 'var(--tinta)' }}>{resumo.texto}</p>}
            {resumo && <div className="text-[12px] mt-1.5" style={{ color: 'var(--mudo)' }}>Escrito pela IA {haQuanto(resumo.em)}</div>}
            {erroResumo && <p className="text-[13px]" style={{ color: '#b42318' }}>{erroResumo}</p>}
          </div>
          <button type="button" onClick={() => { setResumo(null); setErroResumo(null) }} className="text-[13px] font-semibold min-h-8" style={{ color: 'var(--mudo)' }}>Fechar</button>
        </section>
      )}
      {erro && <div role="alert" className="text-[13px]" style={{ color: '#b42318' }}>Não consegui atualizar os números agora. Tento de novo em um minuto.</div>}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Numero rotulo="Caminhões na rua" valor={carregado ? String(naRua) : '…'} nota={op ? plural(op.ativas, 'carga aberta', 'cargas abertas') : ' '} para="/operacoes" />
        {blocos.comercial && <Numero rotulo="Vendido no mês" valor={vendas ? reais(vendas.total) : '…'} nota={vendas ? plural(vendas.qtd, 'cotação fechada', 'cotações fechadas') : ' '} para="/cotacao" />}
        {blocos.comercial && <Numero rotulo="Margem do mês" valor={!vendas ? '…' : vendas.margem == null ? 'Sem vendas' : `${(vendas.margem * 100).toFixed(1).replace('.', ',')}%`} nota="média das cotações fechadas" para="/relatorio-comercial" />}
        {blocos.caixa && <Numero rotulo="Saldo nas contas" valor={caixa ? reais(saldo) : '…'} nota={caixa ? `${reais(projecao30)} em 30 dias` : ' '} para="/financeiro" ruim={minimo != null && minimo > 0 && saldo < minimo} />}
      </div>

      {blocos.atalhos.length > 0 && (
        <div className="flex gap-2 flex-wrap">
          {blocos.atalhos.map((a) => <Link key={a.para} to={a.para} className="text-[13px] font-semibold px-4 min-h-10 inline-flex items-center rounded-xl bg-white border" style={{ ...LINHA, color: 'var(--ac-texto)' }}>{a.rotulo}</Link>)}
        </div>
      )}

      {blocos.mapa && cargas && <Esteira cargas={cargas} />}

      {blocos.mapa && (
        <div className="grid lg:grid-cols-[minmax(0,1fr)_340px] gap-4">
          <section className="bg-white border rounded-2xl overflow-hidden flex flex-col min-w-0 lg:min-h-[400px]" style={LINHA}>
            <div className="flex items-center justify-between gap-3 px-5 py-3">
              <h2 className="text-[16px] font-bold" style={{ color: 'var(--tinta)' }}>Viagens</h2>
              <div className="flex gap-1 p-1 rounded-xl" style={{ background: '#f1f3f6' }}>
                {([[false, 'Rotas'], [true, 'Mapa']] as [boolean, string][]).map(([v, l]) => (
                  <button key={l} type="button" aria-pressed={verMapa === v} onClick={() => setVerMapa(v)} className="text-[13px] font-semibold px-4 min-h-8 rounded-lg" style={verMapa === v ? { background: '#fff', color: 'var(--ac-texto)', boxShadow: '0 1px 3px rgba(31,36,48,.14)' } : { color: 'var(--mudo)' }}>{l}</button>
                ))}
              </div>
            </div>
            {verMapa ? (
              <div className="relative flex-1 min-h-[400px] border-t" style={{ ...LINHA, background: '#e9edf3' }}>
                <Suspense fallback={<div className="p-5 text-[13px]" style={{ color: 'var(--mudo)' }}>Abrindo o mapa…</div>}>
                  <div className="absolute inset-0"><FrotaMap pontos={pontos} tema="claro" height="100%" mostrarVazio rolagem selecionadoId={viagemSel ? `c:${viagemSel.id}` : motoristaSel ? `m:${motoristaSel.id}` : null} onSelecionar={(id) => setSel({ tipo: id.startsWith('m') ? 'motorista' : 'viagem', id: id.slice(2) })} linhas={linhas} foco={foco} /></div>
                </Suspense>
                {import.meta.env.VITE_DEMO === 'true' && <div className="absolute bottom-3 left-3 right-3 z-[1000] rounded-xl bg-white px-4 py-2.5 text-[13px]" style={{ color: 'var(--tinta)' }}>Na prévia o fundo do mapa não carrega. No sistema ele aparece normalmente.</div>}
              </div>
            ) : <Viagens viagens={ordenadas} carregando={!carregado} onAbrir={(id) => setSel({ tipo: 'viagem', id })} />}
          </section>
          <aside className="bg-white border rounded-2xl flex flex-col min-h-0 overflow-hidden lg:max-h-[560px]" style={LINHA}>
            {viagemSel ? <div className="p-5 overflow-y-auto"><DetalheViagem c={viagemSel} onFechar={() => setSel(null)} /></div>
              : motoristaSel ? <div className="p-5 overflow-y-auto"><DetalheMotorista m={motoristaSel} onFechar={() => setSel(null)} /></div>
                : <Agenda cargas={cargas} />}
          </aside>
        </div>
      )}

      <PendenciasInicio cargas={cargas} semSinal={semSinal} comercial={blocos.comercial} erro={erroCargas} />
    </div>
  )
}
