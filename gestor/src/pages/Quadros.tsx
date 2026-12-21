import { useCallback, useEffect, useMemo, useState, type DragEvent, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '@rbr/shared/supabaseClient'
import { formatMoney, MOTIVO_PERDA_LABEL } from '@rbr/shared/format'
import { haQuanto } from '../components/inicio/util'
import Cotacao from './Cotacao'
import RelatorioComercial from './RelatorioComercial'
import { faixaDaMargem } from '../components/cotacao/PrecoVisual'
import { PainelSobreposto } from '../components/PainelSobreposto'
import { numeroServico } from '../lib/numeroServico'
import { useNumerosOperacoes } from '../lib/numeroServicoDb'
import {
  COLUNAS_COMERCIAL,
  COLUNAS_OPERACAO,
  colunaComercial,
  colunaDoTrabalho,
  ETAPAS_ANTES_DA_COTACAO,
  LEADS_ABERTOS,
  podeMoverComercial,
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

type Quadro = 'comercial' | 'operacao'
const CINZA = '#eceef6'
// Tabelas do link do motorista ainda não estão nos tipos gerados do banco (migration 20261202-0100).
type Resp = { data: unknown; error: { message: string } | null }
type Q = PromiseLike<Resp> & { in: (k: string, v: string[]) => Q; order: (c: string, o: { ascending: boolean }) => Q; limit: (n: number) => Q }
const db = supabase as unknown as { from: (t: string) => { select: (c: string) => Q } }
// Cartão do protótipo: branco, borda fina e faixa dourada à esquerda (verde = ganha, vermelho = perdida).
const SOMBRA = 'border border-[#e3e6f0] border-l-4 border-l-[#B8863B]'
const FAIXA: Record<string, string> = { ganha: '#2a8a5a', perdida: '#b44' }
const POR_COLUNA = 8

function nomeCliente(c?: { razao_social: string | null; nome_fantasia: string | null } | null) {
  return c?.nome_fantasia || c?.razao_social || 'Cliente'
}
const idade = (iso: string) => haQuanto(iso).replace(/^há /, '')
// Cotação aberta sem mexer há 3 dias ou mais: o gestor cobra a equipe por aqui.
const parado = (iso: string) => Date.now() - new Date(iso).getTime() >= 3 * 86_400_000

function Coluna({ rotulo, cor, n, trava, perigo, alvo, onSoltar, children }: { rotulo: string; cor?: string; n: number; dica?: string; trava?: boolean; perigo?: boolean; alvo?: boolean; onSoltar?: (e: DragEvent) => void; children: ReactNode }) {
  const [sobre, setSobre] = useState(false)
  const fundo = perigo ? '#fdeceb' : trava ? 'repeating-linear-gradient(135deg, #eef0fa 0 10px, #e4e8f4 10px 20px)' : CINZA
  return (
    <div
      className="rounded-[14px] p-2 flex flex-col gap-2 min-h-[120px] flex-shrink-0 w-[230px]"
      style={{ background: fundo, border: trava ? '1.5px dashed #b9c0dc' : perigo ? '1.5px solid #f2c4c0' : '1.5px solid transparent', boxShadow: cor ? `inset 0 4px 0 ${cor}` : undefined, paddingTop: cor ? 12 : undefined, outline: sobre && alvo ? '2px solid #1E2761' : undefined }}
      onDragOver={alvo ? (e) => { e.preventDefault(); setSobre(true) } : undefined}
      onDragLeave={alvo ? () => setSobre(false) : undefined}
      onDrop={alvo ? (e) => { setSobre(false); onSoltar?.(e) } : undefined}
    >
      <h3 className="flex items-center justify-between px-1.5 pt-1 text-[13px] font-bold" style={{ color: perigo ? '#b42318' : '#1E2761' }}>
        <span className="truncate">{trava ? '🔒 ' : ''}{rotulo}</span>
        <span className="text-[11px] font-semibold text-white rounded-full px-2 ml-2" style={{ background: perigo ? '#b42318' : '#1E2761' }}>{n}</span>
      </h3>
      {children}
    </div>
  )
}

/** Faixa de números do topo: o que o gestor quer ver antes de olhar os cartões. */
function Faixa({ itens }: { itens: { rotulo: string; valor: string; nota?: string; alerta?: boolean }[] }) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5" aria-label="Resumo do Quadro">
      {itens.map((t) => (
        <div key={t.rotulo} className="rounded-[16px] px-4 py-3 text-white relative overflow-hidden" style={{ background: 'linear-gradient(135deg,#12173D 0%,#1E2761 70%,#2b3680 100%)', boxShadow: '0 6px 18px rgba(18,23,61,.18)' }}>
          <span aria-hidden className="absolute -right-6 -top-6 w-20 h-20 rounded-full" style={{ background: 'radial-gradient(circle,rgba(211,165,90,.35),transparent 70%)' }} />
          <div className="text-[11px] font-semibold tracking-wide uppercase" style={{ color: '#aab2dd' }}>{t.rotulo}</div>
          <div className="text-[24px] leading-tight font-extrabold" style={{ color: t.alerta ? '#ffb4a8' : '#D3A55A', fontFamily: 'Archivo, sans-serif' }}>{t.valor}</div>
          {t.nota && <div className="text-[11px]" style={{ color: '#c9cff0' }}>{t.nota}</div>}
        </div>
      ))}
    </div>
  )
}

function Mais({ n }: { n: number }) {
  return n > 0 ? <div className="text-[12px] px-1.5" style={{ color: '#8a91ad' }}>+ {n}</div> : null
}

// ------------------------------------------------------------------ Comercial
type CartaoCom = { id: string; numero: number | null; coluna: ColunaComercial; cliente: string; rota: string; valor: number; margem: number | null; atualizada: string; motivo: string | null; teste: boolean }

// Cartões que ainda não são cotação: empresa reservada na Prospecção ou lead aberto. Só leitura; o trabalho é feito na Prospecção.
type CartaoAntes = { chave: string; coluna: ColunaComercial; titulo: string; linha: string; quem: string | null; atualizada: string; ir: string }
const rotuloLead: Record<string, string> = { novo: 'Lead novo', em_contato: 'Em contato', qualificado: 'Qualificado' }

async function carregarAntes(): Promise<CartaoAntes[]> {
  const saida: CartaoAntes[] = []
  // Funções novas ainda não estão nos tipos gerados do banco; se não existirem ou não houver permissão, as colunas ficam vazias.
  // (precisa chamar como método: solto de `supabase`, o rpc perde o `this` e falha sem avisar)
  const trab = await (supabase as unknown as { rpc: (f: string) => PromiseLike<{ data: unknown; error: unknown }> }).rpc('prospeccao_trab_quadro')
  if (!trab.error && Array.isArray(trab.data)) {
    for (const t of trab.data as { cnpj: string; empresa: string; municipio: string | null; uf: string | null; nota: number | null; status: string; atualizado_em: string; responsavel_nome: string | null }[]) {
      const coluna = colunaDoTrabalho(t.status)
      if (coluna) saida.push({ chave: `p-${t.cnpj}`, coluna, titulo: t.empresa, linha: [t.municipio && `${t.municipio}/${t.uf ?? ''}`, t.nota != null && `nota ${t.nota}`].filter(Boolean).join(' · '), quem: t.responsavel_nome, atualizada: t.atualizado_em, ir: '/prospeccao' })
    }
  }
  const { data: leads } = await supabase.from('leads').select('id, nome, empresa, origem, status, atualizado_em, origem_cidade, origem_uf').in('status', [...LEADS_ABERTOS]).order('atualizado_em', { ascending: false }).limit(100)
  for (const l of (leads ?? []) as unknown as { id: string; nome: string | null; empresa: string | null; origem: string | null; status: string; atualizado_em: string; origem_cidade: string | null; origem_uf: string | null }[]) {
    saida.push({ chave: `l-${l.id}`, coluna: 'conversa', titulo: l.empresa || l.nome || 'Lead', linha: [rotuloLead[l.status] ?? l.status, l.origem, l.origem_cidade && `${l.origem_cidade}/${l.origem_uf ?? ''}`].filter(Boolean).join(' · '), quem: null, atualizada: l.atualizado_em, ir: '/cotacao?nova=1' })
  }
  return saida
}

function QuadroComercial({ gestor, testes, recarga }: { gestor: boolean; testes: boolean; recarga: number }) {
  const nav = useNavigate()
  const [cards, setCards] = useState<CartaoCom[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [perder, setPerder] = useState<CartaoCom | null>(null)
  const [arrastando, setArrastando] = useState<string | null>(null)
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
      const agora = new Date()
      const saida: CartaoCom[] = []
      for (const k of cots) {
        const coluna = colunaComercial(k, agora)
        if (!coluna) continue
        saida.push({ id: k.id, numero: k.numero_servico, coluna, cliente: nome.get(k.cliente_id ?? '') ?? 'Cliente', rota: `${k.cidade_origem ?? k.origem ?? '—'} → ${k.cidade_destino ?? '—'}`, valor: Number(k.valor_total ?? 0), margem: k.margem_ajustada, atualizada: k.updated_at, motivo: k.motivo_perda, teste: k.eh_teste })
      }
      if (vivo) { setCards(saida); setErro(null) }
    })()
    return () => { vivo = false }
  }, [recarga, interno])

  const visiveis = useMemo(() => (cards ?? []).filter((c) => testes || !c.teste), [cards, testes])

  function mover(id: string, para: ColunaComercial) {
    const c = visiveis.find((x) => x.id === id)
    if (!c || !podeMoverComercial(c.coluna, para)) return
    if (para === 'perdida') setPerder(c)
    else nav(`/cotacao?id=${c.id}`) // "Ganha" = converter em operação, que é feito dentro da cotação
  }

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
      <div className="flex gap-2.5 overflow-x-auto pb-2 items-start rbr-sem-barra">
        {COLUNAS_COMERCIAL.map((col) => {
          const doCol = visiveis.filter((c) => c.coluna === col.id)
          if (ETAPAS_ANTES_DA_COTACAO.includes(col.id)) {
            const cartoes = antes.filter((a) => a.coluna === col.id)
            return (
              <Coluna key={col.id} rotulo={col.rotulo} cor={col.cor} n={cartoes.length} dica={col.dica} alvo={false} onSoltar={() => undefined}>
                {cartoes.slice(0, POR_COLUNA).map((a) => (
                  <div key={a.chave} className={`bg-white rounded-[12px] p-[10px] ${SOMBRA} transition-shadow hover:shadow-[0_6px_16px_rgba(18,23,61,.14)]`}>
                    <button type="button" onClick={() => nav(a.ir)} className="text-left w-full">
                      <b className="block text-[13px] truncate">{a.titulo}</b>
                      <small className="block truncate" style={{ color: 'var(--rbr-muted)' }}>{a.linha}</small>
                      <div className="flex items-center justify-between mt-1">
                        <span className="text-[11px]" style={{ color: '#4a5275' }}>{a.quem ?? ''}</span>
                        <span className="text-[10px]" style={{ color: '#8a91ad' }}>{idade(a.atualizada)}</span>
                      </div>
                    </button>
                    {col.id === 'conversa' && <button type="button" onClick={() => nav('/cotacao?nova=1')} className="mt-2 w-full text-[11px] font-semibold rounded-lg py-1 text-white" style={{ background: '#B8863B' }}>+ Nova cotação</button>}
                  </div>
                ))}
                <Mais n={cartoes.length - POR_COLUNA} />
              </Coluna>
            )
          }
          const alvo = !!arrastando && (col.id === 'ganha' || col.id === 'perdida')
          return (
            <Coluna key={col.id} rotulo={col.rotulo} cor={col.cor} n={doCol.length} dica={col.dica} alvo={alvo} onSoltar={(e) => mover(e.dataTransfer.getData('text/plain'), col.id)}>
              {doCol.slice(0, POR_COLUNA).map((c) => {
                const aberta = c.coluna !== 'ganha' && c.coluna !== 'perdida'
                const f = faixaDaMargem(c.margem)
                return (
                  <div
                    key={c.id}
                    draggable={aberta}
                    onDragStart={(e) => { e.dataTransfer.setData('text/plain', c.id); setArrastando(c.id) }}
                    onDragEnd={() => setArrastando(null)}
                    className={`bg-white rounded-[12px] p-[10px] ${SOMBRA} transition-shadow hover:shadow-[0_6px_16px_rgba(18,23,61,.14)] ${aberta ? 'cursor-grab' : ''}`}
                    style={FAIXA[c.coluna] ? { borderLeftColor: FAIXA[c.coluna] } : undefined}
                  >
                    <button type="button" onClick={() => nav(`/cotacao?id=${c.id}`)} className="text-left w-full">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold" style={{ color: '#B8863B', fontFamily: 'Archivo, sans-serif' }}>{numeroServico(c.numero)}{c.teste ? ' · teste' : ''}</span>
                        {c.margem != null && <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" title={gestor ? `Lucro líquido ${(c.margem * 100).toFixed(1).replace('.', ',')}%` : `Margem ${f.nome}`} style={{ background: f.nome === 'verde' ? '#1a9b57' : f.nome === 'amarelo' ? '#e0a21c' : '#d64545' }} />}
                      </div>
                      <b className="block text-[13px] truncate">{c.cliente}</b>
                      {aberta && parado(c.atualizada) && <span className="inline-block text-[10px] font-semibold rounded-full px-2 py-0.5 mb-0.5" style={{ background: '#fbefd6', color: '#8a5f14' }}>parada há {idade(c.atualizada)}</span>}
                      <small className="block truncate" style={{ color: 'var(--rbr-muted)' }}>{c.coluna === 'perdida' ? `Perdida: ${MOTIVO_PERDA_LABEL[c.motivo ?? ''] ?? 'sem motivo'}` : c.coluna === 'ganha' ? 'Carga fechada · virou operação' : `${c.rota}${c.valor > 0 ? ` · ${formatMoney(c.valor)}` : ' · sem preço'}`}</small>
                    </button>
                    {aberta && (
                      <div className="flex gap-1.5 mt-2">
                        <button type="button" onClick={() => mover(c.id, 'ganha')} className="flex-1 text-[11px] font-semibold rounded-lg py-1" style={{ background: '#dff3e8', color: '#1f6e47' }}>Ganha</button>
                        <button type="button" onClick={() => mover(c.id, 'perdida')} className="flex-1 text-[11px] font-semibold rounded-lg py-1" style={{ background: '#fbe3e3', color: '#9a2a2a' }}>Perdida</button>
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
        Um fluxo só, do lead até virar operação. Arraste o cartão para <b>Ganha</b> ou <b>Perdida</b>; o resto anda sozinho.
      </p>
      {perder && <JanelaPerdida cartao={perder} onFechar={() => setPerder(null)} onFeito={() => { setPerder(null); setInterno((n) => n + 1) }} />}
    </>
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
            <button key={k} type="button" onClick={() => setMotivo(k)} aria-pressed={motivo === k} className="text-[13px] font-bold rounded-xl px-3 py-2 border text-left" style={motivo === k ? { background: '#1c2559', color: '#fff', borderColor: '#1c2559' } : { background: '#fff', color: '#1c2559', borderColor: 'var(--rbr-border)' }}>{v}</button>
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
type CartaoOp = { id: string; pos: PosicaoOperacao; cliente: string; rota: string; motorista: string | null; placa: string | null; abriuLink: string | null; saldoPago: boolean; teste: boolean; atualizada: string }
const COR_DONO: Record<string, { bg: string; fg: string }> = {
  Cliente: { bg: '#fff0d6', fg: '#7a5200' },
  Motorista: { bg: '#e0ecfb', fg: '#1f5a99' },
  Eduardo: { bg: '#dfe3f5', fg: '#1c2559' },
  Karen: { bg: '#f3e3f7', fg: '#6b2a7a' },
  Alan: { bg: '#e2f2ee', fg: '#1d5f52' },
  Pedro: { bg: '#fdeceb', fg: '#b42318' },
}

function QuadroOperacao({ testes, recarga }: { testes: boolean; recarga: number }) {
  const nav = useNavigate()
  const [cards, setCards] = useState<CartaoOp[] | null>(null)
  const numeroDe = useNumerosOperacoes((cards ?? []).map((c) => c.id))
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    let vivo = true
    void (async () => {
      const { data, error } = await supabase
        .from('operacoes')
        .select('id, status, cotacao_id, cliente_id, pessoa_alocada_id, veiculo_id, entregue_em, comprovante_entrega_path, finalizada_em, pagamento_pos_entrega_confirmado_em, updated_at, eh_teste')
        .is('deleted_at', null)
        .neq('status', 'cancelada')
        .order('updated_at', { ascending: false })
        .limit(300)
      if (error) { if (vivo) setErro(error.message); return }
      const ops = (data ?? []) as unknown as { id: string; status: string; cotacao_id: string | null; cliente_id: string | null; pessoa_alocada_id: string | null; veiculo_id: string | null; entregue_em: string | null; comprovante_entrega_path: string | null; finalizada_em: string | null; pagamento_pos_entrega_confirmado_em: string | null; updated_at: string; eh_teste: boolean }[]
      const idsOp = ops.map((o) => o.id)
      const uniq = (xs: (string | null)[]) => [...new Set(xs.filter((x): x is string => !!x))]
      const [docs, cv, cots, clis, pess, veics, links] = await Promise.all([
        idsOp.length ? supabase.from('documentacao_operacao').select('operacao_id, tipo, status, numero_documento, encerrado_em, mensagem_erro, atualizado_em').in('operacao_id', idsOp) : null,
        idsOp.length ? supabase.from('operacao_ciot_vpo').select('operacao_id, ciot, ciot_verificador, ciot_status, ciot_ambiente, vpo_idvpo, vpo_valor').in('operacao_id', idsOp) : null,
        uniq(ops.map((o) => o.cotacao_id)).length ? supabase.from('cotacoes').select('id, cidade_origem, cidade_destino, origem').in('id', uniq(ops.map((o) => o.cotacao_id))) : null,
        uniq(ops.map((o) => o.cliente_id)).length ? supabase.from('clientes').select('id, razao_social, nome_fantasia').in('id', uniq(ops.map((o) => o.cliente_id))) : null,
        uniq(ops.map((o) => o.pessoa_alocada_id)).length ? supabase.from('pessoas').select('id, nome').in('id', uniq(ops.map((o) => o.pessoa_alocada_id))) : null,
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
      const pesPor = new Map(((pess?.data ?? []) as { id: string; nome: string | null }[]).map((p) => [p.id, (p.nome ?? '').split(' ')[0] || null]))
      const veiPor = new Map(((veics?.data ?? []) as { id: string; placa: string | null }[]).map((v) => [v.id, v.placa]))
      const agora = new Date()
      const saida: CartaoOp[] = []
      for (const o of ops) {
        const link = linkPor.get(o.id) ?? null
        const pos = posicaoOperacao({ ...o, docs: docsPor.get(o.id) ?? [], ciotVpo: (cvPor.get(o.id) ?? null) as never, link, problema: problemaAberto(evPor.get(o.id) ?? []) }, agora)
        if (!pos) continue
        const cot = cotPor.get(o.cotacao_id ?? '')
        saida.push({ id: o.id, pos, cliente: cliPor.get(o.cliente_id ?? '') ?? 'Cliente', rota: cot ? `${cot.cidade_origem ?? cot.origem ?? '—'} → ${cot.cidade_destino ?? '—'}` : '—', motorista: pesPor.get(o.pessoa_alocada_id ?? '') ?? null, placa: veiPor.get(o.veiculo_id ?? '') ?? null, abriuLink: link?.ultima_abertura_em ?? null, saldoPago: !!o.pagamento_pos_entrega_confirmado_em, teste: o.eh_teste, atualizada: o.updated_at })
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

  const cartao = (c: CartaoOp) => (
    <button key={c.id} type="button" onClick={() => nav(`/operacoes?op=${c.id}`)} className={`text-left bg-white rounded-xl px-3 py-2.5 ${SOMBRA}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-extrabold tracking-wide" style={{ color: '#1c2559' }}>{numeroDe(c.id)}{c.teste ? ' · teste' : ''}</span>
        <span className="flex gap-0.5" title={`Fiscal de saída: ${c.pos.fiscalConcluidas} de 4`}>
          {[0, 1, 2, 3].map((i) => <span key={i} className="w-1.5 h-1.5 rounded-full" style={{ background: i < c.pos.fiscalConcluidas ? '#1a9b57' : '#cfd5e6' }} />)}
        </span>
      </div>
      <div className="text-[13px] font-extrabold truncate">{c.cliente}</div>
      <div className="text-[11px] truncate" style={{ color: 'var(--rbr-muted)' }}>{c.rota}</div>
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
    </button>
  )

  return (
    <>
      <div className="text-[13px]" style={{ color: '#4a5275' }}>
        <b style={{ color: 'var(--rbr-navy-dark)' }}>{andando}</b> cargas andando
        {travados.length ? <> · <b style={{ color: '#b42318' }}>{travados.length} travada{travados.length > 1 ? 's' : ''}</b></> : null}
        {' '}· a coluna vem dos documentos e do link do motorista, não do status salvo.
      </div>
      {travados.length > 0 && (
        <Coluna rotulo="Travado" cor="#d64545" n={travados.length} dica="Algo impede a carga de andar. O selo diz com quem está." perigo>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{travados.map(cartao)}</div>
        </Coluna>
      )}
      <div className="flex gap-2.5 overflow-x-auto pb-2 items-start rbr-sem-barra">
        {COLUNAS_OPERACAO.map((col) => {
          const doCol = visiveis.filter((c) => c.pos.coluna === col.id)
          return (
            <Coluna key={col.id} rotulo={col.rotulo} cor={col.cor} n={doCol.length} dica={col.dica} trava={col.trava}>
              {doCol.slice(0, POR_COLUNA).map(cartao)}
              <Mais n={doCol.length - POR_COLUNA} />
            </Coluna>
          )
        })}
      </div>
    </>
  )
}

// ------------------------------------------------------------------ Página
export default function Quadros() {
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const [papel, setPapel] = useState<string | null>(null)
  const [testes, setTestes] = useState(false)
  const [recarga, setRecarga] = useState(0)
  useEffect(() => {
    void supabase.rpc('current_papel').then(({ data }) => setPapel((data as unknown as string) ?? null))
  }, [])
  const padrao: Quadro = papel === 'operacao' || papel === 'fiscal' ? 'operacao' : 'comercial'
  const lista = params.get('vista') === 'lista'
  const quadro: Quadro = params.get('q') === 'operacao' ? 'operacao' : params.get('q') === 'comercial' ? 'comercial' : padrao
  const atualizar = useCallback(() => setRecarga((n) => n + 1), [])
  // O cartão anda sozinho: o quadro se atualiza a cada minuto.
  useEffect(() => {
    const t = window.setInterval(atualizar, 60_000)
    return () => window.clearInterval(t)
  }, [atualizar])

  const [relatorio, setRelatorio] = useState(false)
  const botao = 'text-[13px] font-semibold px-3.5 py-2 rounded-[10px]'
  return (
    <div className="flex flex-col gap-3 min-w-0">
      {quadro === 'operacao' && <h1 className="text-[22px] leading-tight text-[color:var(--rbr-navy-dark)]">Quadro da Operação</h1>}
      {quadro === 'comercial' && (
        <div className="flex items-center gap-2 flex-wrap">
          <button type="button" onClick={() => nav('/cotacao?nova=1')} className={`${botao} text-white`} style={{ background: '#B8863B' }}>+ Nova cotação</button>
          <div className="inline-flex rounded-[10px] overflow-hidden bg-white border" style={{ borderColor: '#e3e6f0' }} role="group" aria-label="Vista">
            {([['colunas', 'Colunas'], ['lista', 'Lista de cotações']] as const).map(([v, r]) => (
              <button key={v} type="button" onClick={() => setParams({ q: 'comercial', ...(v === 'lista' ? { vista: 'lista' } : {}) })} aria-pressed={(v === 'lista') === lista} className="text-[12px] font-semibold px-3 py-2" style={(v === 'lista') === lista ? { background: '#1E2761', color: '#fff' } : { color: '#6b7090' }}>{r}</button>
            ))}
          </div>
          <span className="flex-1" />
          <button type="button" onClick={() => setRelatorio(true)} className={`${botao} bg-white border`} style={{ borderColor: '#1E2761', color: '#1E2761' }}>📊 Relatório</button>
        </div>
      )}
      {quadro === 'comercial' && lista ? <Cotacao /> : quadro === 'comercial' ? <QuadroComercial gestor={papel === 'gestor_rbr'} testes={testes} recarga={recarga} /> : <QuadroOperacao testes={testes} recarga={recarga} />}
      {!(quadro === 'comercial' && lista) && (
        <div className="flex items-center gap-3 text-[12px]" style={{ color: 'var(--rbr-muted)' }}>
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={testes} onChange={(e) => setTestes(e.target.checked)} /> Mostrar testes</label>
          <button type="button" onClick={atualizar} className="underline">Atualizar</button>
        </div>
      )}
      {relatorio && (
        <PainelSobreposto titulo="Relatório do Comercial" onFechar={() => setRelatorio(false)} largura={760} rodape={false}>
          <RelatorioComercial />
        </PainelSobreposto>
      )}
    </div>
  )
}
