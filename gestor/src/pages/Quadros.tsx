import { nomeCidade, nomeEmpresa } from '../lib/radarVendedor'
import { useEffect, useMemo, useState, type DragEvent, type KeyboardEvent, type ReactNode } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '@rbr/shared/supabaseClient'
import { mensagemClara } from '../lib/mensagemClara'
import { formatMoney, MOTIVO_PERDA_LABEL } from '@rbr/shared/format'
import { haQuanto } from '../components/inicio/util'
import Cotacao from './Cotacao'
import { faixaDaMargem } from '../components/cotacao/PrecoVisual'
import { PainelSobreposto } from '../components/PainelSobreposto'
import { numeroServico } from '../lib/numeroServico'
import { useNumerosOperacoes } from '../lib/numeroServicoDb'
import { assumirOperacao } from '../lib/assumirOperacao'
import { registrar } from '../lib/prospeccaoTrabDb'
import { textoRetorno } from '../lib/prospeccaoTrab'
import {
  COLUNAS_COMERCIAL,
  COLUNAS_OPERACAO,
  colunaComercial,
  DIAS_FECHADAS_NO_QUADRO,
  colunaDoTrabalho,
  ETAPAS_ANTES_DA_COTACAO,
  LEADS_ABERTOS,
  aoSoltarComercial,
  esperaAssumir,
  posicaoOperacao,
  problemaAberto,
  type ColunaComercial,
  type DocOp,
  type LinkOp,
  type PosicaoOperacao,
} from '../lib/quadros'

// Quadros do Comercial e da Operação (decisão de 02/12/2026). O cartão anda sozinho pelo estado real;
// só "Ganha"/"Perdida" no Comercial são movidos por pessoa. Fiscal não é coluna: é trava, e aparece duas vezes
// na Operação (saída e baixa). Visual igual ao Funil de Serviços (colunas cinza, cartões brancos).

const CINZA = '#f0f2f5'
// Tabelas do link do motorista ainda não estão nos tipos gerados do banco (migration 20261202-0100).
type Resp = { data: unknown; error: { message: string } | null }
type Q = PromiseLike<Resp> & { in: (k: string, v: string[]) => Q; order: (c: string, o: { ascending: boolean }) => Q; limit: (n: number) => Q }
const db = supabase as unknown as { from: (t: string) => { select: (c: string) => Q } }
// Cartão: branco, linha fina na borda e sombra leve (pedido do Pedro, 22/12: efeito de profundidade). A cor da etapa fica só no pontinho do título.
const SOMBRA = 'border border-[#d9dee7] shadow-[0_1px_2px_rgba(31,36,48,.06),0_4px_10px_rgba(31,36,48,.08)] transition-shadow hover:shadow-[0_2px_4px_rgba(31,36,48,.08),0_10px_20px_rgba(31,36,48,.14)]'
const POR_COLUNA = 8

function nomeCliente(c?: { razao_social: string | null; nome_fantasia: string | null } | null) {
  return c?.nome_fantasia || c?.razao_social || 'Cliente'
}
const idade = (iso: string) => haQuanto(iso).replace(/^há /, '')
// Cotação aberta sem mexer há 3 dias ou mais: o gestor cobra a equipe por aqui.
const parado = (iso: string) => Date.now() - new Date(iso).getTime() >= 3 * 86_400_000

function Coluna({ larga, rotulo, cor, n, trava, perigo, alvo, onSoltar, nota, children }: { larga?: boolean; rotulo: string; nota?: string; cor?: string; n: number; dica?: string; trava?: boolean; perigo?: boolean; /** aceita o cartão que está sendo arrastado: fica destacada */ alvo?: boolean; onSoltar?: (e: DragEvent) => void; children: ReactNode }) {
  const [sobre, setSobre] = useState(false)
  const fundo = perigo ? '#fdeceb' : trava ? 'repeating-linear-gradient(135deg, #eef0fa 0 10px, #e4e8f4 10px 20px)' : CINZA
  return (
    <div
      className={`rounded-[14px] p-2 lg:p-1.5 flex flex-col gap-2 lg:gap-1.5 min-h-[120px] flex-shrink-0 w-[230px] ${larga ? '' : 'lg:w-auto lg:flex-1 lg:min-w-0'}`}
      style={{ background: fundo, border: trava ? '1.5px dashed #b9c0dc' : perigo ? '1.5px solid #f2c4c0' : '1.5px solid transparent', outline: alvo ? (sobre ? '2px solid var(--ac)' : '2px dashed var(--ac)') : undefined, outlineOffset: -2 }}
      onDragOver={onSoltar ? (e) => { e.preventDefault(); setSobre(true) } : undefined}
      onDragLeave={onSoltar ? (e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSobre(false) } : undefined}
      onDrop={onSoltar ? (e) => { e.preventDefault(); setSobre(false); onSoltar(e) } : undefined}
    >
      <h3 className="flex items-center justify-between px-1.5 pt-1 text-[13px] font-bold" style={{ color: perigo ? '#b42318' : 'var(--tinta)' }}>
        {cor && <span aria-hidden className="w-2 h-2 rounded-full flex-shrink-0 mr-1.5" style={{ background: cor }} />}
        <span className="truncate flex-1">{trava ? '🔒 ' : ''}{rotulo}</span>
        <span className="text-[12px] font-semibold ml-2" style={{ color: perigo ? '#b42318' : 'var(--mudo)' }}>{n}</span>
      </h3>
      {nota && <div className="text-[11px] px-1.5 -mt-1.5" style={{ color: 'var(--mudo)' }}>{nota}</div>}
      {children}
    </div>
  )
}

/** Faixa de números do topo: o que o gestor quer ver antes de olhar os cartões. */
function Faixa({ itens }: { itens: { rotulo: string; valor: string; nota?: string; alerta?: boolean }[] }) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5" aria-label="Resumo do Quadro">
      {itens.map((t) => (
        <div key={t.rotulo} className="rounded-[12px] px-4 py-3 bg-white border" style={{ borderColor: 'var(--linha)' }}>
          <div className="text-[12px]" style={{ color: 'var(--mudo)' }}>{t.rotulo}</div>
          <div className="text-[22px] leading-tight font-bold" style={{ color: t.alerta ? 'var(--rbr-danger)' : 'var(--tinta)', fontFamily: 'Archivo, sans-serif' }}>{t.valor}</div>
          {t.nota && <div className="text-[11px]" style={{ color: 'var(--mudo)' }}>{t.nota}</div>}
        </div>
      ))}
    </div>
  )
}

/** Aviso curto no rodapé: por que o cartão não andou, ou o que acabou de acontecer. */
function useAviso() {
  const [aviso, setAviso] = useState('')
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(''), 6000); return () => clearTimeout(t) }, [aviso])
  return { avisar: setAviso, faixa: aviso ? <div role="status" className="fixed left-1/2 -translate-x-1/2 bottom-6 z-50 max-w-[92vw] rounded-xl px-4 py-3 text-[13px] text-white shadow-lg" style={{ background: 'var(--tinta)' }}>{aviso}</div> : null }
}
const abreComTeclado = (abrir: () => void) => ({ role: 'button' as const, tabIndex: 0, onClick: abrir, onKeyDown: (e: KeyboardEvent) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); abrir() } } })

function Mais({ n }: { n: number }) {
  return n > 0 ? <div className="text-[12px] px-1.5" style={{ color: '#8a91ad' }}>+ {n}</div> : null
}

// ------------------------------------------------------------------ Comercial
type CartaoCom = { id: string; numero: number | null; coluna: ColunaComercial; cliente: string; rota: string; valor: number; margem: number | null; atualizada: string; motivo: string | null; teste: boolean; /** só nas ganhas: como está na Operação */ naOperacao: string | null }

// Cartões que ainda não são cotação: empresa reservada na Prospecção ou lead aberto. Só leitura; o trabalho é feito na Prospecção.
type CartaoAntes = { chave: string; cnpj: string | null; coluna: ColunaComercial; titulo: string; linha: string; quem: string | null; atualizada: string; ir: string; /** "Ligar depois" marcado na ficha */ retorno: ReturnType<typeof textoRetorno>; retornarEm: string | null }
const rotuloLead: Record<string, string> = { novo: 'Lead novo', em_contato: 'Em contato', qualificado: 'Qualificado' }

async function carregarAntes(): Promise<CartaoAntes[]> {
  const saida: CartaoAntes[] = []
  // Funções novas ainda não estão nos tipos gerados do banco; se não existirem ou não houver permissão, as colunas ficam vazias.
  // (precisa chamar como método: solto de `supabase`, o rpc perde o `this` e falha sem avisar)
  const trab = await (supabase as unknown as { rpc: (f: string) => PromiseLike<{ data: unknown; error: unknown }> }).rpc('prospeccao_trab_quadro')
  if (!trab.error && Array.isArray(trab.data)) {
    for (const t of trab.data as { cnpj: string; empresa: string; municipio: string | null; uf: string | null; nota: number | null; status: string; retornar_em: string | null; atualizado_em: string; responsavel_nome: string | null }[]) {
      const coluna = colunaDoTrabalho(t.status)
      if (coluna) saida.push({ chave: `p-${t.cnpj}`, cnpj: t.cnpj, coluna, titulo: nomeEmpresa(t.empresa), linha: [t.municipio && `${nomeCidade(t.municipio)}/${t.uf ?? ''}`, t.nota != null && `nota ${(t.nota / 10).toFixed(1).replace('.', ',')}`].filter(Boolean).join(' · '), quem: t.responsavel_nome, atualizada: t.atualizado_em, ir: `/prospeccao?empresa=${t.cnpj}`, retorno: textoRetorno(t, new Date()), retornarEm: t.retornar_em })
    }
  }
  const { data: leads } = await supabase.from('leads').select('id, nome, empresa, origem, status, atualizado_em, origem_cidade, origem_uf').in('status', [...LEADS_ABERTOS]).order('atualizado_em', { ascending: false }).limit(100)
  for (const l of (leads ?? []) as unknown as { id: string; nome: string | null; empresa: string | null; origem: string | null; status: string; atualizado_em: string; origem_cidade: string | null; origem_uf: string | null }[]) {
    saida.push({ chave: `l-${l.id}`, cnpj: null, coluna: 'conversa', titulo: l.empresa || l.nome || 'Lead', linha: [rotuloLead[l.status] ?? l.status, l.origem, l.origem_cidade && `${l.origem_cidade}/${l.origem_uf ?? ''}`].filter(Boolean).join(' · '), quem: null, atualizada: l.atualizado_em, ir: '/cotacao?nova=1', retorno: null, retornarEm: null })
  }
  // retorno que venceu ou é hoje sobe para o topo da coluna
  const peso = (c: CartaoAntes) => (c.retorno && c.retorno.tom !== 'futuro' ? Date.parse(c.retornarEm!) : Infinity)
  saida.sort((a, b) => (peso(a) === peso(b) ? 0 : peso(a) - peso(b)))
  return saida
}

/** Como estão na Operação as cotações ganhas: esperando alguém assumir ou com quem está. */
async function situacaoNaOperacao(cotacaoIds: string[]): Promise<Map<string, string>> {
  const saida = new Map<string, string>()
  if (!cotacaoIds.length) return saida
  const { data } = await supabase.from('operacoes').select('id, cotacao_id, status, pessoa_alocada_id, assumida_por').in('cotacao_id', cotacaoIds).is('deleted_at', null).neq('status', 'cancelada')
  const ops = (data ?? []) as unknown as { cotacao_id: string; status: string; pessoa_alocada_id: string | null; assumida_por: string | null }[]
  const nomes = await nomesDe(ops.map((o) => o.assumida_por))
  for (const o of ops) {
    if (esperaAssumir(o)) saida.set(o.cotacao_id, 'Esperando assumir')
    else if (!saida.has(o.cotacao_id)) saida.set(o.cotacao_id, o.assumida_por && nomes.get(o.assumida_por) ? `Com ${nomes.get(o.assumida_por)}` : 'Na Operação')
  }
  return saida
}
async function nomesDe(ids: (string | null)[]): Promise<Map<string, string>> {
  const unicos = [...new Set(ids.filter((x): x is string => !!x))]
  if (!unicos.length) return new Map()
  const { data } = await supabase.from('pessoas').select('id, nome').in('id', unicos)
  return new Map(((data ?? []) as { id: string; nome: string | null }[]).map((p) => [p.id, (p.nome ?? '').split(' ')[0]]))
}

function QuadroComercial({ gestor, testes, recarga }: { gestor: boolean; testes: boolean; recarga: number }) {
  const nav = useNavigate()
  const [cards, setCards] = useState<CartaoCom[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [perder, setPerder] = useState<CartaoCom | null>(null)
  const [enviada, setEnviada] = useState<CartaoCom | null>(null)
  const [arrastando, setArrastando] = useState<ColunaComercial | null>(null)
  const { avisar, faixa } = useAviso()
  const [interno, setInterno] = useState(0)
  const [antes, setAntes] = useState<CartaoAntes[]>([])

  useEffect(() => {
    let vivo = true
    void carregarAntes().then((a) => { if (vivo) setAntes(a) }, () => undefined)
    void (async () => {
      const { data, error } = await supabase
        .from('cotacoes')
        .select('id, numero_servico, status, cidade_origem, cidade_destino, origem, valor_total, margem_ajustada, cliente_id, eh_teste, updated_at, perdida_em, cancelada_em, motivo_perda')
        .in('status', ['rascunho', 'enviada', 'convertida', 'perdida'])
        .is('cancelada_em', null)
        .order('updated_at', { ascending: false })
        .limit(400)
      if (error) { if (vivo) setErro(error.message); return }
      const cots = (data ?? []) as unknown as { id: string; numero_servico: number | null; status: string; cidade_origem: string | null; cidade_destino: string | null; origem: string | null; valor_total: number | null; margem_ajustada: number | null; cliente_id: string | null; eh_teste: boolean; updated_at: string; perdida_em: string | null; cancelada_em: string | null; motivo_perda: string | null }[]
      const ids = [...new Set(cots.map((k) => k.cliente_id).filter((x): x is string => !!x))]
      const clis = ids.length ? ((await supabase.from('clientes').select('id, razao_social, nome_fantasia').in('id', ids)).data ?? []) : []
      const nome = new Map(clis.map((k) => [k.id, nomeCliente(k)]))
      const [naOperacao, negociando] = await Promise.all([
        situacaoNaOperacao(cots.filter((k) => k.status === 'convertida').map((k) => k.id)),
        // Coluna nova (migration 20261222-1000): sem ela a consulta dá erro e vale só a regra dos 2 dias.
        db.from('cotacoes').select('id, em_negociacao_em').in('id', cots.filter((k) => k.status === 'enviada').map((k) => k.id)),
      ])
      const negociacao = new Map(((negociando.error ? [] : (negociando.data ?? [])) as { id: string; em_negociacao_em: string | null }[]).map((k) => [k.id, k.em_negociacao_em]))
      const agora = new Date()
      const saida: CartaoCom[] = []
      for (const k of cots) {
        const coluna = colunaComercial({ ...k, em_negociacao_em: negociacao.get(k.id) }, agora)
        if (!coluna) continue
        saida.push({ id: k.id, numero: k.numero_servico, coluna, cliente: nome.get(k.cliente_id ?? '') ?? 'Cliente', rota: `${k.cidade_origem ?? k.origem ?? '—'} → ${k.cidade_destino ?? '—'}`, valor: Number(k.valor_total ?? 0), margem: k.margem_ajustada, atualizada: k.updated_at, motivo: k.motivo_perda, teste: k.eh_teste, naOperacao: naOperacao.get(k.id) ?? null })
      }
      if (vivo) { setCards(saida); setErro(null) }
    })()
    return () => { vivo = false }
  }, [recarga, interno])

  const visiveis = useMemo(() => (cards ?? []).filter((c) => testes || !c.teste), [cards, testes])

  const recarregar = () => setInterno((n) => n + 1)

  /** Um lugar só para arrastar e para os botões do cartão: `chave` é o id da cotação ou a chave do cartão de antes dela. */
  async function mover(chave: string, para: ColunaComercial) {
    const cot = visiveis.find((x) => x.id === chave)
    const pre = antes.find((x) => x.chave === chave)
    const de = cot?.coluna ?? pre?.coluna
    if (!de || de === para) return
    const acao = aoSoltarComercial(de, para)
    if (typeof acao === 'object') return avisar(acao.nao)
    if (pre) {
      if (acao === 'cotar') return void nav('/cotacao?nova=1')
      if (acao !== 'conversou' || !pre.cnpj) return
      try { await registrar(pre.cnpj, 'nota', 'atendeu', 'Marcada como "Em conversa" no Quadro.'); avisar(`${pre.titulo}: em conversa.`); recarregar() } catch (e) { avisar(e instanceof Error ? e.message : 'Não deu certo.') }
      return
    }
    if (!cot) return
    if (acao === 'perdida') setPerder(cot)
    else if (acao === 'ganha') nav(`/cotacao?id=${cot.id}&ganhar=1&volta=quadro`) // abre direto a confirmação de "Enviar para a Operação"
    else if (acao === 'enviada') setEnviada(cot)
    else if (acao === 'negociacao') {
      const { error } = await supabase.from('cotacoes').update({ em_negociacao_em: new Date().toISOString() } as never).eq('id', cot.id)
      if (error) avisar(/em_negociacao_em/.test(error.message) ? 'Por enquanto o cartão passa sozinho para Negociação 2 dias depois do envio.' : mensagemClara(error))
      else recarregar()
    }
  }
  const arrasto = (chave: string, coluna: ColunaComercial) => ({
    draggable: true,
    onDragStart: (e: DragEvent) => { e.dataTransfer.setData('text/plain', chave); e.dataTransfer.effectAllowed = 'move'; setArrastando(coluna) },
    onDragEnd: () => setArrastando(null),
  })
  const recebe = (para: ColunaComercial) => ({
    alvo: !!arrastando && arrastando !== para && typeof aoSoltarComercial(arrastando, para) === 'string',
    onSoltar: (e: DragEvent) => { setArrastando(null); void mover(e.dataTransfer.getData('text/plain'), para) },
  })

  if (erro) return <div className="p-6 text-sm" style={{ color: '#b42318' }}>Não consegui carregar as cotações: {erro}</div>
  if (cards === null) return <div className="p-8 text-center text-sm text-[color:var(--rbr-muted)]">Carregando…</div>

  const aberto = visiveis.filter((c) => ['novo', 'enviada', 'esperando'].includes(c.coluna)).reduce((a, c) => a + c.valor, 0)
  const ganhas = visiveis.filter((c) => c.coluna === 'ganha').length
  const decididas = ganhas + visiveis.filter((c) => c.coluna === 'perdida').length
  const abertas = visiveis.filter((c) => ['novo', 'enviada', 'esperando'].includes(c.coluna))
  const paradas = abertas.filter((c) => parado(c.atualizada)).length
  const leads = antes.length
  return (
    <>
      <Faixa itens={[
        { rotulo: 'Em aberto', valor: formatMoney(aberto), nota: `${abertas.length} ${abertas.length === 1 ? 'cotação' : 'cotações'} no preço ou com o cliente` },
        { rotulo: 'Leads para trabalhar', valor: String(leads), nota: 'Prospecção e Em conversa' },
        { rotulo: 'Ganhamos (30 dias)', valor: decididas ? `${Math.round((ganhas / decididas) * 100)}%` : '—', nota: decididas ? `${ganhas} de ${decididas} decididas` : 'Ainda sem cotação decidida' },
        { rotulo: 'Paradas há 3+ dias', valor: String(paradas), nota: paradas ? 'Vale uma ligação hoje' : 'Nada parado', alerta: paradas > 0 },
      ]} />
      <div className="flex gap-2.5 lg:gap-2 overflow-x-auto pb-2 items-start rbr-sem-barra">
        {COLUNAS_COMERCIAL.map((col) => {
          const doCol = visiveis.filter((c) => c.coluna === col.id)
          if (ETAPAS_ANTES_DA_COTACAO.includes(col.id)) {
            const cartoes = antes.filter((a) => a.coluna === col.id)
            return (
              <Coluna key={col.id} rotulo={col.rotulo} cor={col.cor} n={cartoes.length} dica={col.dica} {...recebe(col.id)}>
                {cartoes.slice(0, POR_COLUNA).map((a) => (
                  <div key={a.chave} {...arrasto(a.chave, a.coluna)} className={`bg-white rounded-[12px] p-[10px] lg:p-2 cursor-grab active:cursor-grabbing ${SOMBRA}`}>
                    <div {...abreComTeclado(() => nav(a.ir))} className="text-left w-full">
                      <b className="block text-[13px] truncate">{a.titulo}</b>
                      <small className="block truncate" style={{ color: 'var(--rbr-muted)' }}>{a.linha}</small>
                      {a.retorno && <span className="inline-block max-w-full truncate text-[10px] font-semibold rounded-full px-2 py-0.5 mt-1" style={a.retorno.tom === 'vencido' ? { background: '#fbe9e9', color: '#9a2a2a' } : { background: 'var(--ac-suave)', color: 'var(--ac-texto)' }}>{a.retorno.texto.replace('Era para ligar', 'Atrasou').replace(' às ', ' ')}</span>}
                      <div className="flex items-center justify-between mt-1">
                        <span className="text-[11px]" style={{ color: '#4a5275' }}>{a.quem ?? ''}</span>
                        <span className="text-[10px]" style={{ color: '#8a91ad' }}>{idade(a.atualizada)}</span>
                      </div>
                    </div>
                    {col.id === 'conversa' && <button type="button" onClick={() => nav('/cotacao?nova=1')} className="mt-2 w-full text-[11px] font-semibold rounded-lg py-1.5" style={{ background: 'var(--ac-suave)', color: 'var(--ac-texto)' }}>+ Nova cotação</button>}
                  </div>
                ))}
                <Mais n={cartoes.length - POR_COLUNA} />
              </Coluna>
            )
          }
          return (
            <Coluna key={col.id} rotulo={col.rotulo} cor={col.cor} n={doCol.length} dica={col.dica} nota={col.id === 'ganha' || col.id === 'perdida' ? `últimos ${DIAS_FECHADAS_NO_QUADRO} dias` : undefined} {...recebe(col.id)}>
              {doCol.slice(0, POR_COLUNA).map((c) => {
                const aberta = c.coluna !== 'ganha' && c.coluna !== 'perdida'
                const f = faixaDaMargem(c.margem)
                return (
                  <div
                    key={c.id}
                    {...(aberta ? arrasto(c.id, c.coluna) : {})}
                    className={`bg-white rounded-[12px] p-[10px] lg:p-2 ${SOMBRA} ${aberta ? 'cursor-grab active:cursor-grabbing' : ''}`}
                  >
                    <div {...abreComTeclado(() => nav(`/cotacao?id=${c.id}&volta=quadro`))} className="text-left w-full cursor-[inherit]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium" style={{ color: 'var(--mudo)' }}>{numeroServico(c.numero)}{c.teste ? ' · teste' : ''}</span>
                        {c.margem != null && <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" title={gestor ? `Lucro líquido ${(c.margem * 100).toFixed(1).replace('.', ',')}%` : `Margem ${f.nome}`} style={{ background: f.nome === 'verde' ? '#1a9b57' : f.nome === 'amarelo' ? '#e0a21c' : '#d64545' }} />}
                      </div>
                      <b className="block text-[13px] truncate">{c.cliente}</b>
                      {aberta && parado(c.atualizada) && <span className="inline-block text-[10px] font-semibold rounded-full px-2 py-0.5 mb-0.5" style={{ background: '#fbefd6', color: '#8a5f14' }}>parada há {idade(c.atualizada)}</span>}
                      <small className="block truncate" style={{ color: 'var(--rbr-muted)' }}>{c.coluna === 'perdida' ? `Perdida: ${MOTIVO_PERDA_LABEL[c.motivo ?? ''] ?? 'sem motivo'}` : c.coluna === 'ganha' ? (c.naOperacao ?? 'Falta abrir a operação') : `${c.rota}${c.valor > 0 ? ` · ${formatMoney(c.valor)}` : ' · sem preço'}`}</small>
                    </div>
                    {aberta && (
                      <div className="flex gap-1.5 mt-2">
                        <button type="button" onClick={() => mover(c.id, 'ganha')} className="flex-[1.5] whitespace-nowrap text-[11px] font-semibold rounded-lg py-1" title="Cliente fechou: enviar para a Operação" style={{ background: '#e8f5ee', color: '#1f6e47' }}>Operação →</button>
                        <button type="button" onClick={() => mover(c.id, 'perdida')} className="flex-1 text-[11px] font-semibold rounded-lg py-1" style={{ border: '1px solid var(--linha)', color: '#9a2a2a' }}>Perdida</button>
                      </div>
                    )}
                  </div>
                )
              })}
              <Mais n={doCol.length - POR_COLUNA} />
            </Coluna>
          )
        })}
      </div>
      <p className="text-[12px]" style={{ color: 'var(--rbr-muted)' }}>
        Arraste o cartão de uma coluna para outra. Em <b>Ganha</b>, a carga vai para a Operação, e alguém de lá assume. Depois de {DIAS_FECHADAS_NO_QUADRO} dias, a cotação fechada sai do Quadro e continua em Cotações.
      </p>
      {perder && <JanelaPerdida cartao={perder} onFechar={() => setPerder(null)} onFeito={() => { setPerder(null); recarregar() }} />}
      {enviada && <JanelaEnviada cartao={enviada} onFechar={() => setEnviada(null)} onFeito={() => { setEnviada(null); recarregar() }} />}
      {faixa}
    </>
  )
}

/** Soltou em "Enviada": ou a proposta já foi (só marca), ou abre a cotação para enviar. */
function JanelaEnviada({ cartao, onFechar, onFeito }: { cartao: CartaoCom; onFechar: () => void; onFeito: () => void }) {
  const nav = useNavigate()
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const temPreco = cartao.valor > 0
  async function marcar() {
    setSalvando(true)
    const { error } = await supabase.from('cotacoes').update({ status: 'enviada' }).eq('id', cartao.id)
    setSalvando(false)
    if (error) { setErro(mensagemClara(error)); return }
    onFeito()
  }
  return (
    <PainelSobreposto titulo="Proposta enviada?" onFechar={onFechar} largura={460} rodape={false}>
      <div className="flex flex-col gap-3 p-1">
        <div className="text-[13px]"><b>{cartao.cliente}</b> · {cartao.rota}{temPreco ? ` · ${formatMoney(cartao.valor)}` : ''}</div>
        {!temPreco && <div className="text-[13px]" style={{ color: '#8a5f14' }}>Esta cotação ainda está sem preço. Abra, coloque o preço e envie.</div>}
        {erro && <div className="text-[12px]" style={{ color: '#b42318' }}>{erro}</div>}
        <div className="flex gap-2 flex-wrap">
          <button type="button" onClick={() => nav(`/cotacao?id=${cartao.id}&volta=quadro`)} className="text-[13px] font-semibold rounded-xl px-4 py-2 text-white" style={{ background: 'var(--ac)' }}>Abrir para enviar</button>
          {temPreco && <button type="button" disabled={salvando} onClick={() => void marcar()} className="text-[13px] font-semibold rounded-xl px-4 py-2 border" style={{ borderColor: 'var(--linha)' }}>{salvando ? 'Salvando…' : 'Já enviei, só marcar'}</button>}
        </div>
      </div>
    </PainelSobreposto>
  )
}

function JanelaPerdida({ cartao, onFechar, onFeito }: { cartao: CartaoCom; onFechar: () => void; onFeito: () => void }) {
  const [motivo, setMotivo] = useState('')
  const [detalhe, setDetalhe] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  async function salvar() {
    if (!motivo) { setErro('Escolha o motivo: ele é obrigatório.'); return }
    if (motivo === 'outro' && detalhe.trim().length < 3) { setErro('Conte em poucas palavras o que aconteceu.'); return }
    setSalvando(true)
    const { error } = await supabase.from('cotacoes').update({ status: 'perdida', motivo_perda: motivo, motivo_perda_detalhe: detalhe.trim() || null, perdida_em: new Date().toISOString() }).eq('id', cartao.id)
    setSalvando(false)
    if (error) { setErro(error.message); return }
    onFeito()
  }
  return (
    <PainelSobreposto titulo="Marcar como perdida" onFechar={onFechar} largura={520} rodape={false}>
      <div className="flex flex-col gap-3 p-1">
        <div className="text-[13px]" style={{ color: '#4a5275' }}><b>{cartao.cliente}</b> · {cartao.rota}</div>
        <label className="text-[12px] font-bold" style={{ color: '#4a5275' }}>Por que perdemos?</label>
        <div className="grid grid-cols-2 gap-2">
          {Object.entries(MOTIVO_PERDA_LABEL).map(([k, v]) => (
            <button key={k} type="button" onClick={() => setMotivo(k)} aria-pressed={motivo === k} className="text-[13px] font-bold rounded-xl px-3 py-2 border text-left" style={motivo === k ? { background: 'var(--rbr-navy)', color: '#fff', borderColor: 'var(--rbr-navy)' } : { background: '#fff', color: 'var(--rbr-navy)', borderColor: 'var(--rbr-border)' }}>{v}</button>
          ))}
        </div>
        <textarea value={detalhe} onChange={(e) => setDetalhe(e.target.value)} rows={3} placeholder="Detalhe (opcional, obrigatório em Outro)" className="border rounded-xl px-3 py-2 text-[13px]" style={{ borderColor: 'var(--rbr-border)' }} />
        {erro && <div className="text-[12px]" style={{ color: '#b42318' }}>{erro}</div>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onFechar} className="text-[13px] font-bold rounded-xl px-4 py-2" style={{ color: '#4a5275' }}>Cancelar</button>
          <button type="button" disabled={salvando} onClick={() => void salvar()} className="text-[13px] font-bold rounded-xl px-4 py-2 text-white" style={{ background: '#b42318', opacity: salvando ? 0.6 : 1 }}>{salvando ? 'Salvando…' : 'Marcar como perdida'}</button>
        </div>
      </div>
    </PainelSobreposto>
  )
}

// ------------------------------------------------------------------ Operação
type CartaoOp = { id: string; pos: PosicaoOperacao; cliente: string; rota: string; motorista: string | null; placa: string | null; abriuLink: string | null; saldoPago: boolean; teste: boolean; atualizada: string; responsavel: string | null }
const COR_DONO: Record<string, { bg: string; fg: string }> = {
  Cliente: { bg: '#fff0d6', fg: '#7a5200' },
  Motorista: { bg: '#e0ecfb', fg: '#1f5a99' },
  Eduardo: { bg: '#dfe3f5', fg: '#1c2559' },
  Karen: { bg: '#f3e3f7', fg: '#6b2a7a' },
  Alan: { bg: '#e2f2ee', fg: '#1d5f52' },
  Pedro: { bg: '#fdeceb', fg: '#b42318' },
}

/** Quadro da Operação: é a vista "Quadro" da tela Operações. */
export function QuadroOperacao({ testes, recarga: recargaDeFora, onAbrir, onAssumiu }: { testes: boolean; recarga: number; onAbrir: (id: string) => void; onAssumiu: () => void }) {
  const recarga = useMinuto() + recargaDeFora
  const [cards, setCards] = useState<CartaoOp[] | null>(null)
  const numeroDe = useNumerosOperacoes((cards ?? []).map((c) => c.id))
  const [erro, setErro] = useState<string | null>(null)
  const [arrastando, setArrastando] = useState(false)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const { avisar, faixa } = useAviso()

  useEffect(() => {
    let vivo = true
    void (async () => {
      const { data, error } = await supabase
        .from('operacoes')
        .select('id, status, cotacao_id, cliente_id, pessoa_alocada_id, assumida_por, veiculo_id, entregue_em, comprovante_entrega_path, finalizada_em, pagamento_pos_entrega_confirmado_em, updated_at, eh_teste')
        .is('deleted_at', null)
        .neq('status', 'cancelada')
        .order('updated_at', { ascending: false })
        .limit(300)
      if (error) { if (vivo) setErro(error.message); return }
      const ops = (data ?? []) as unknown as { id: string; status: string; cotacao_id: string | null; cliente_id: string | null; pessoa_alocada_id: string | null; assumida_por: string | null; veiculo_id: string | null; entregue_em: string | null; comprovante_entrega_path: string | null; finalizada_em: string | null; pagamento_pos_entrega_confirmado_em: string | null; updated_at: string; eh_teste: boolean }[]
      const idsOp = ops.map((o) => o.id)
      const uniq = (xs: (string | null)[]) => [...new Set(xs.filter((x): x is string => !!x))]
      const [docs, cv, cots, clis, pesPor, veics, links] = await Promise.all([
        idsOp.length ? supabase.from('documentacao_operacao').select('operacao_id, tipo, status, numero_documento, encerrado_em, mensagem_erro, atualizado_em').in('operacao_id', idsOp) : null,
        idsOp.length ? supabase.from('operacao_ciot_vpo').select('operacao_id, ciot, ciot_verificador, ciot_status, ciot_ambiente, vpo_idvpo, vpo_valor').in('operacao_id', idsOp) : null,
        uniq(ops.map((o) => o.cotacao_id)).length ? supabase.from('cotacoes').select('id, cidade_origem, cidade_destino, origem').in('id', uniq(ops.map((o) => o.cotacao_id))) : null,
        uniq(ops.map((o) => o.cliente_id)).length ? supabase.from('clientes').select('id, razao_social, nome_fantasia').in('id', uniq(ops.map((o) => o.cliente_id))) : null,
        nomesDe(ops.flatMap((o) => [o.pessoa_alocada_id, o.assumida_por])),
        uniq(ops.map((o) => o.veiculo_id)).length ? supabase.from('veiculos').select('id, placa').in('id', uniq(ops.map((o) => o.veiculo_id))) : null,
        // Link do motorista: se a tabela ainda não existir no banco, o quadro funciona sem ele.
        idsOp.length ? db.from('links_motorista').select('id, operacao_id, cheguei_em, estou_aqui_em, canhoto_em, canhoto_path, ultima_abertura_em, revogado_em').in('operacao_id', idsOp) : null,
      ])
      const linkRows = (links?.error ? [] : (links?.data ?? [])) as unknown as (LinkOp & { id: string; operacao_id: string })[]
      const eventos = linkRows.length ? (((await db.from('links_motorista_eventos').select('operacao_id, tipo, detalhe, criado_em').in('operacao_id', linkRows.map((l) => l.operacao_id)).order('criado_em', { ascending: false }).limit(1000)).data ?? []) as unknown as { operacao_id: string; tipo: string; detalhe: string | null; criado_em: string }[]) : []
      const porOp = <T extends { operacao_id: string }>(rows: T[]) => { const m = new Map<string, T[]>(); for (const r of rows) m.set(r.operacao_id, [...(m.get(r.operacao_id) ?? []), r]); return m }
      const docsPor = porOp((docs?.data ?? []) as unknown as (DocOp & { operacao_id: string })[])
      const cvPor = new Map(((cv?.data ?? []) as unknown as { operacao_id: string }[]).map((r) => [r.operacao_id, r]))
      const linkPor = new Map(linkRows.map((l) => [l.operacao_id, l]))
      const evPor = porOp(eventos)
      const cotPor = new Map(((cots?.data ?? []) as { id: string; cidade_origem: string | null; cidade_destino: string | null; origem: string | null }[]).map((c) => [c.id, c]))
      const cliPor = new Map(((clis?.data ?? []) as { id: string; razao_social: string | null; nome_fantasia: string | null }[]).map((c) => [c.id, nomeCliente(c)]))
      const veiPor = new Map(((veics?.data ?? []) as { id: string; placa: string | null }[]).map((v) => [v.id, v.placa]))
      const agora = new Date()
      const saida: CartaoOp[] = []
      for (const o of ops) {
        const link = linkPor.get(o.id) ?? null
        const pos = posicaoOperacao({ ...o, docs: docsPor.get(o.id) ?? [], ciotVpo: (cvPor.get(o.id) ?? null) as never, link, problema: problemaAberto(evPor.get(o.id) ?? []) }, agora)
        if (!pos) continue
        const cot = cotPor.get(o.cotacao_id ?? '')
        saida.push({ id: o.id, pos, cliente: cliPor.get(o.cliente_id ?? '') ?? 'Cliente', rota: cot ? `${cot.cidade_origem ?? cot.origem ?? '—'} → ${cot.cidade_destino ?? '—'}` : '—', motorista: pesPor.get(o.pessoa_alocada_id ?? '') ?? null, placa: veiPor.get(o.veiculo_id ?? '') ?? null, abriuLink: link?.ultima_abertura_em ?? null, saldoPago: !!o.pagamento_pos_entrega_confirmado_em, teste: o.eh_teste, atualizada: o.updated_at, responsavel: pesPor.get(o.assumida_por ?? '') ?? null })
      }
      if (vivo) { setCards(saida); setErro(null) }
    })()
    return () => { vivo = false }
  }, [recarga])

  const visiveis = useMemo(() => (cards ?? []).filter((c) => testes || !c.teste), [cards, testes])
  if (erro) return <div className="p-6 text-sm" style={{ color: '#b42318' }}>Não consegui carregar as operações: {erro}</div>
  if (cards === null) return <div className="p-8 text-center text-sm text-[color:var(--rbr-muted)]">Carregando…</div>

  const travados = visiveis.filter((c) => c.pos.coluna === 'travado')
  const andando = visiveis.filter((c) => !['finalizada', 'travado'].includes(c.pos.coluna)).length

  // Assumiu: já abre a operação, que é onde a esteira continua (motorista, coleta, documentos).
  async function assumir(id: string) {
    setOcupado(id)
    const falhou = await assumirOperacao(id)
    setOcupado(null)
    if (falhou) return avisar(falhou)
    onAssumiu()
    onAbrir(id)
  }

  const cartao = (c: CartaoOp) => {
    const assume = c.pos.coluna === 'para_assumir'
    return (
    <div
      key={c.id}
      {...abreComTeclado(() => onAbrir(c.id))}
      {...(assume ? { draggable: true, onDragStart: (e: DragEvent) => { e.dataTransfer.setData('text/plain', c.id); setArrastando(true) }, onDragEnd: () => setArrastando(false) } : {})}
      className={`text-left bg-white rounded-xl px-3 py-2.5 ${assume ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'} ${SOMBRA}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-extrabold tracking-wide" style={{ color: 'var(--rbr-navy)' }}>{numeroDe(c.id)}{c.teste ? ' · teste' : ''}</span>
        <span className="flex gap-0.5" title={`Fiscal de saída: ${c.pos.fiscalConcluidas} de 4`}>
          {[0, 1, 2, 3].map((i) => <span key={i} className="w-1.5 h-1.5 rounded-full" style={{ background: i < c.pos.fiscalConcluidas ? '#1a9b57' : '#cfd5e6' }} />)}
        </span>
      </div>
      <div className="text-[13px] font-extrabold truncate">{c.cliente}</div>
      <div className="text-[11px] truncate" style={{ color: 'var(--rbr-muted)' }}>{c.rota}</div>
      {c.responsavel && <div className="text-[11px] truncate mt-0.5" style={{ color: 'var(--ac-texto)' }}>Com {c.responsavel}</div>}
      {(c.motorista || c.placa) && <div className="text-[11px] truncate mt-0.5" style={{ color: '#4a5275' }}>{[c.motorista, c.placa].filter(Boolean).join(' · ')}</div>}
      {c.pos.travado && (
        <div className="mt-1.5 flex flex-col gap-1">
          <span className="self-start text-[10px] font-extrabold rounded-full px-2 py-0.5" style={{ background: COR_DONO[c.pos.travado.dono].bg, color: COR_DONO[c.pos.travado.dono].fg }}>Com: {c.pos.travado.dono}</span>
          <span className="text-[11px]" style={{ color: '#b42318' }}>{c.pos.travado.motivo}</span>
        </div>
      )}
      {!c.pos.travado && c.pos.faltam.length > 0 && (c.pos.coluna === 'trava_saida' || c.pos.coluna === 'trava_baixa') && (
        <div className="text-[11px] mt-1.5" style={{ color: '#7a5200' }}>Falta: {c.pos.faltam.join(', ')}</div>
      )}
      {c.pos.coluna === 'finalizada' && (
        <div className="text-[11px] mt-1.5 font-bold" style={{ color: c.saldoPago ? '#1a6b3c' : '#7a5200' }}>{c.saldoPago ? 'Saldo pago' : 'Saldo a liberar (Financeiro)'}</div>
      )}
      <div className="flex items-center justify-between mt-1.5 text-[10px]" style={{ color: '#8a91ad' }}>
        <span>{c.abriuLink ? `abriu o link há ${idade(c.abriuLink)}` : c.pos.coluna === 'aguardando_canhoto' ? 'cobrar o canhoto' : ''}</span>
        <span>{idade(c.atualizada)}</span>
      </div>
      {assume && (
        <button type="button" disabled={ocupado === c.id} onClick={(e) => { e.stopPropagation(); void assumir(c.id) }} className="mt-2 w-full text-[12px] font-semibold rounded-lg py-1.5 text-white disabled:opacity-60" style={{ background: 'var(--ac)' }}>{ocupado === c.id ? 'Assumindo…' : 'Assumir'}</button>
      )}
    </div>
    )
  }

  return (
    <>
      <div className="text-[13px]" style={{ color: 'var(--mudo)' }}>
        <b style={{ color: 'var(--tinta)' }}>{andando}</b> {andando === 1 ? 'carga andando' : 'cargas andando'}
        {travados.length ? <> · <b style={{ color: '#b42318' }}>{travados.length} travada{travados.length > 1 ? 's' : ''}</b></> : null}
        {' '}· o cartão anda sozinho com os documentos e o link do motorista.
      </div>
      {travados.length > 0 && (
        <Coluna rotulo="Travado" cor="#d64545" n={travados.length} dica="Algo impede a carga de andar. O selo diz com quem está." perigo>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{travados.map(cartao)}</div>
        </Coluna>
      )}
      <div className="flex gap-2.5 lg:gap-2 overflow-x-auto pb-2 items-start rbr-sem-barra">
        {COLUNAS_OPERACAO.map((col) => {
          const doCol = visiveis.filter((c) => c.pos.coluna === col.id)
          return (
            <Coluna key={col.id} rotulo={col.rotulo} cor={col.cor} n={doCol.length} dica={col.dica} trava={col.trava} {...(col.id === 'sem_motorista' ? { alvo: arrastando, onSoltar: (e: DragEvent) => { setArrastando(false); void assumir(e.dataTransfer.getData('text/plain')) } } : {})} larga>
              {doCol.slice(0, POR_COLUNA).map(cartao)}
              <Mais n={doCol.length - POR_COLUNA} />
            </Coluna>
          )
        })}
      </div>
      {faixa}
    </>
  )
}

// ------------------------------------------------------------------ Página
/** O cartão anda sozinho: o quadro se atualiza a cada minuto. */
function useMinuto(): number {
  const [n, setN] = useState(0)
  useEffect(() => { const t = window.setInterval(() => setN((x) => x + 1), 60_000); return () => window.clearInterval(t) }, [])
  return n
}

export default function Quadros() {
  const nav = useNavigate()
  const [params] = useSearchParams()
  const [papel, setPapel] = useState<string | null>(null)
  const [testes, setTestes] = useState(false)
  const [atualizado, setAtualizado] = useState(0)
  const recarga = useMinuto() + atualizado
  useEffect(() => {
    void supabase.rpc('current_papel').then(({ data }) => setPapel((data as unknown as string) ?? null))
  }, [])
  // O Quadro da Operação mora na tela Operações; links antigos continuam funcionando.
  const q = params.get('q')
  if (q === 'operacao' || (!q && (papel === 'operacao' || papel === 'fiscal'))) return <Navigate to="/operacoes" replace />
  if (params.get('vista') === 'lista') return <div className="flex flex-col gap-3 min-w-0"><Cotacao /></div>

  return (
    <div className="flex flex-col gap-3 min-w-0">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-[20px] font-bold">Quadro</h1>
        <button type="button" onClick={() => nav('/cotacao?nova=1')} className="text-[13px] font-semibold px-3.5 py-2 rounded-[10px] text-white" style={{ background: 'var(--ac)' }}>+ Nova cotação</button>
      </div>
      <QuadroComercial gestor={papel === 'gestor_rbr'} testes={testes} recarga={recarga} />
      <div className="flex items-center gap-3 text-[12px]" style={{ color: 'var(--rbr-muted)' }}>
        <label className="flex items-center gap-1.5"><input type="checkbox" checked={testes} onChange={(e) => setTestes(e.target.checked)} /> Mostrar testes</label>
        <button type="button" onClick={() => setAtualizado((n) => n + 1)} className="underline">Atualizar</button>
      </div>
    </div>
  )
}
