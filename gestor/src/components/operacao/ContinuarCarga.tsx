import { lazy, Suspense, type ComponentProps, useCallback, useEffect, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '@rbr/shared/supabaseClient'
import { formatDateTime } from '@rbr/shared/format'
import { carregarPosicoes, COLUNAS_POSICAO, type OpBase, type Posicao } from '../../lib/posicaoDb'
import { type AcaoContinuar, continuarCarga, marcarPorEle, situacaoLink } from '../../lib/continuarCarga'
import { abrirWhatsAppDoMotorista, obterCodigo, urlDoLink } from '../../lib/linkMotoristaDb'
import { avisarMudanca, useAoVivo } from '../../lib/aoVivo'
import { mensagemClara } from '../../lib/mensagemClara'
import { mostrarToast } from '../../lib/toast'
import DatasPrevistas from './DatasPrevistas'
import FinalizarViagem from './FinalizarViagem'

// Próximo passo da carga, no topo da Operação e do Fiscal: quem emitiu o último documento continua dali mesmo, sem trocar de tela.
const VerComoMotorista = import.meta.env.VITE_DEMO === 'true' ? lazy(() => import('../../demo/VerComoMotorista')) : null

const db = supabase as unknown as SupabaseClient // colunas e funções fora dos tipos gerados
// Mesma conferência do banco para qualquer tela: documento ou pagamento faltando, ele recusa e diz o quê.
async function liberarCarga(id: string) {
  const { error } = await supabase.from('operacoes').update({ status: 'liberada_coleta' }).eq('id', id)
  if (error) throw error
}

export default function ContinuarCarga({ operacaoId, onMudou, onAcao, liberarSozinho = false }: {
  operacaoId: string
  onMudou?: () => void
  /** avisa a tela qual ação está aqui no topo, para ela não repetir o mesmo botão embaixo */
  onAcao?: (acao: AcaoContinuar | null) => void
  /** no Fiscal: o último documento saiu com a tela aberta, a carga é liberada sem mais um clique (na Operação isso já acontece) */
  liberarSozinho?: boolean
}) {
  const [op, setOp] = useState<OpBase | null>(null)
  const [p, setP] = useState<Posicao | null>(null)
  const [km, setKm] = useState<number | null>(null)
  const [temDispensa, setTemDispensa] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const arquivo = useRef<HTMLInputElement>(null)
  const faltavam = useRef<{ id: string; n: number } | null>(null)

  const ler = useCallback(async () => {
    const { data } = await supabase.from('operacoes').select(COLUNAS_POSICAO).eq('id', operacaoId).maybeSingle()
    if (!data) return
    const o = data as unknown as OpBase
    const nova = (await carregarPosicoes([o])).get(operacaoId) ?? null
    setOp(o)
    setP(nova)
    if (nova?.pos?.semDatas && o.cotacao_id) setKm((await supabase.from('cotacoes').select('distancia_km').eq('id', o.cotacao_id).maybeSingle()).data?.distancia_km ?? null)
  }, [operacaoId])
  useEffect(() => { void ler() }, [ler])
  useAoVivo(() => void ler())
  // "Não vou usar o link" depende da migration 20261222-1800: antes dela o botão não aparece, para não dar erro.
  useEffect(() => { void db.from('links_motorista').select('dispensado_em').limit(1).then(({ error }) => setTemDispensa(!error)) }, [])

  const fazer = useCallback(async (f: () => Promise<string | void>) => {
    setOcupado(true)
    setErro(null)
    try {
      const msg = await f()
      if (msg) mostrarToast(msg)
    } catch (e) {
      setErro(mensagemClara(e, 'Não deu certo. Tente de novo.'))
    } finally {
      setOcupado(false)
      avisarMudanca()
      onMudou?.()
    }
  }, [onMudou])

  const liberar = useCallback(() => liberarCarga(operacaoId), [operacaoId])
  useEffect(() => {
    if (!p?.pos) return
    const antes = faltavam.current, n = 4 - p.pos.fiscalConcluidas
    faltavam.current = { id: operacaoId, n }
    if (liberarSozinho && p.pos.retomar && !p.pos.semDatas && antes?.id === operacaoId && antes.n > 0) void fazer(async () => { await liberar(); return 'Último documento emitido: a carga foi liberada sozinha.' })
  }, [p, operacaoId, liberarSozinho, fazer, liberar])

  const c = p ? continuarCarga(p.pos, p.link) : null
  const acao = c?.acao ?? null
  useEffect(() => { onAcao?.(acao) }, [acao, onAcao])
  if (!op || !p?.pos || !c) return null
  if (c.acao === 'baixa') return <FinalizarViagem operacaoId={operacaoId} statusOperacao={op.status as ComponentProps<typeof FinalizarViagem>['statusOperacao']} entregueEm={op.entregue_em} onAtualizado={() => { avisarMudanca(); onMudou?.() }} />

  const whats = (tipo: 'link' | 'canhoto', antes?: () => Promise<void>) => fazer(async () => {
    const { semCelular } = await abrirWhatsAppDoMotorista(operacaoId, tipo, antes)
    if (VerComoMotorista) return 'Aqui abriria o WhatsApp com a mensagem pronta. Na prévia, veja a página dele no link abaixo.'
    return semCelular ? 'Motorista sem celular no cadastro: escolha o contato no WhatsApp.' : 'WhatsApp aberto com a mensagem pronta. É só enviar.'
  })
  const agir = () => {
    if (c.acao === 'liberar') return void fazer(async () => { await liberar(); return 'Carga liberada. A página do motorista já mostra que pode seguir.' })
    void whats(c.acao === 'canhoto' ? 'canhoto' : 'link', c.acao === 'liberar_e_link' ? liberar : undefined)
  }
  const guardarCanhoto = (f: File) => fazer(async () => {
    const ext = f.type === 'application/pdf' ? 'pdf' : f.type === 'image/png' ? 'png' : 'jpg'
    const caminho = `${operacaoId}/canhoto/equipe-${Date.now()}.${ext}`
    const up = await supabase.storage.from('operacao-fotos').upload(caminho, f, { contentType: f.type || 'image/jpeg' })
    if (up.error) throw up.error
    await supabase.from('operacao_checklist_fotos').insert({ operacao_id: operacaoId, etapa: 'canhoto', foto_url: caminho })
    const { error } = await db.from('operacoes').update({ comprovante_entrega_path: caminho, ...(op.entregue_em ? {} : { entregue_em: new Date().toISOString() }) }).eq('id', operacaoId)
    if (error) throw error
    return 'Canhoto guardado. Agora é só finalizar a viagem.'
  })
  const copiar = () => fazer(async () => {
    const url = urlDoLink(await obterCodigo(operacaoId))
    try { await navigator.clipboard.writeText(url) } catch { return `Copie o link: ${url}` }
    return 'Link copiado e marcado como enviado. Cole na conversa do motorista.'
  })
  const dispensar = () => fazer(async () => {
    const { error } = await db.rpc('dispensar_link_motorista', { p_operacao_id: operacaoId })
    if (error) throw error
    return 'Certo, esta viagem segue sem o link.'
  })
  const sit = situacaoLink(p.link)
  const porEle = c.acao === 'esperar' || c.acao === 'link' || c.acao === 'sem_link' ? marcarPorEle(op.status) : null
  const podeDispensar = temDispensa && (c.acao === 'link' || c.acao === 'liberar_e_link')
  const calmo = c.acao === 'esperar' || c.acao === 'sem_link'
  const secundario = 'text-[13px] font-semibold px-3.5 py-2.5 rounded-lg border bg-white disabled:opacity-60'

  return (
    <section aria-label="Próximo passo da carga" className="border rounded-2xl px-4 py-3.5 flex flex-col gap-2" style={calmo ? { background: '#fff', borderColor: 'var(--linha)' } : { background: 'var(--ac-suave)', borderColor: 'var(--ac)' }}>
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="min-w-0 flex-1 basis-[260px]">
          <div className="text-[15px] font-semibold" style={{ color: 'var(--tinta)' }}>{c.titulo}</div>
          <div className="text-[13px]" style={{ color: 'var(--mudo)' }}>{c.texto}</div>
          {(sit === 'aberto' || sit === 'nao_abriu') && (
            <div className="text-[13px] font-semibold mt-1" style={{ color: sit === 'aberto' ? 'var(--rbr-positive)' : '#8a5a00' }}>
              ✓ Link enviado{p.link?.enviado_em ? ` em ${formatDateTime(p.link.enviado_em)}` : ''} · {sit === 'nao_abriu' ? 'o motorista ainda não abriu' : p.link?.ultima_abertura_em ? `aberto por último em ${formatDateTime(p.link.ultima_abertura_em)}` : 'o motorista já abriu'}
            </div>
          )}
        </div>
        <div className="flex gap-2 flex-wrap">
          {c.acao === 'canhoto' && <button type="button" disabled={ocupado} onClick={() => arquivo.current?.click()} className={secundario} style={{ borderColor: 'var(--linha)', color: 'var(--tinta)' }}>Já tenho a foto</button>}
          {calmo && <button type="button" disabled={ocupado} onClick={() => void whats('link')} className={secundario} style={{ borderColor: 'var(--linha)', color: 'var(--tinta)' }}>{c.acao === 'sem_link' ? 'Mandar o link mesmo assim' : 'Mandar o link de novo'}</button>}
          {c.acao === 'link' && <button type="button" disabled={ocupado} onClick={() => void copiar()} className={secundario} style={{ borderColor: 'var(--linha)', color: 'var(--tinta)' }}>Copiar o link</button>}
          {c.botao && <button type="button" disabled={ocupado} onClick={agir} className="text-[14px] font-semibold px-4 py-2.5 rounded-lg text-white disabled:opacity-60" style={{ background: 'var(--ac)' }}>{ocupado ? 'Um momento…' : c.botao}</button>}
        </div>
      </div>
      {c.acao === 'datas' && <DatasPrevistas key={`${op.coleta_prevista}|${op.entrega_prevista}|${km}`} operacaoId={operacaoId} coleta={op.coleta_prevista ?? null} entrega={op.entrega_prevista ?? null} km={km} onSalvo={() => { mostrarToast('Datas salvas. Agora mande o link ao motorista.'); avisarMudanca(); onMudou?.() }} />}
      <input ref={arquivo} type="file" hidden accept="image/*,application/pdf" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void guardarCanhoto(f) }} />
      {erro && <div role="alert" className="text-[13px] font-semibold" style={{ color: '#b42318' }}>{erro}</div>}
      {(porEle || podeDispensar || VerComoMotorista) && (
        <div className="flex items-center gap-x-4 gap-y-1 flex-wrap text-[12px]" style={{ color: 'var(--mudo)' }}>
          {porEle && <span>Motorista sem internet? <button type="button" disabled={ocupado} onClick={() => void fazer(async () => { const { error } = await db.rpc('avancar_em_nome_do_motorista', { p_operacao: operacaoId, p_status: porEle.status }); if (error) throw error; return `Marcado: ${porEle.rotulo.toLowerCase()}. Fica registrado que foi você.` })} className="font-semibold underline" style={{ color: 'var(--ac-texto)' }}>Marcar "{porEle.rotulo}"</button></span>}
          {podeDispensar && <button type="button" disabled={ocupado} onClick={() => void dispensar()} className="font-semibold underline min-h-8">Não vou usar o link nesta viagem</button>}
          {VerComoMotorista && <Suspense fallback={null}><VerComoMotorista operacaoId={operacaoId} /></Suspense>}
        </div>
      )}
    </section>
  )
}
