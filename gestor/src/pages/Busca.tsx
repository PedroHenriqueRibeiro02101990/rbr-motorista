import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '@rbr/shared/supabaseClient'
import { Aviso, Carregando } from '../components/financeiro/ui'
import { mensagemClara } from '../lib/mensagemClara'
import { STATUS_COTACAO_LABEL, STATUS_OPERACAO_LABEL } from '@rbr/shared/format'
import { documentosPorOperacao, MIN_BUSCA, ocultos, termoDeBusca, textoOcultos } from '../lib/busca'
import { brl, fmtData, SITUACAO } from '../lib/financeiro'
import { podeVerNoMenu } from '../lib/menuPorPapel'
import { escondeTeste } from '../lib/registroTeste'
import { numeroDoTermo, numeroServico } from '../lib/numeroServico'
import { numerosDasOperacoes } from '../lib/numeroServicoDb'

// F04 · Busca global. Procura em clientes, cotações, operações, documentos fiscais e contas do Financeiro usando as políticas da própria pessoa (só aparece o que a função dela
// deixa ver). A contagem do que existe vem de busca_contagens (só números) e vira "N resultados ocultos pela sua função".
// Esta versão casa o texto digitado com nome, CNPJ e cidades; a interpretação de frase livre por IA ainda não foi feita.

type Cliente = { id: string; razao_social: string | null; nome_fantasia: string | null; cnpj: string | null }
type Cotacao = { id: string; numero_servico: number | null; cidade_origem: string | null; cidade_destino: string | null; status: string | null; cliente_id: string | null; eh_teste: boolean | null }
type Operacao = { id: string; status: string; cotacao_id: string | null; cliente_id: string | null; eh_teste: boolean | null }
type Doc = { operacao_id: string; tipo: string; status: string; numero_documento: string | null }
type Conta = { id: string | null; tipo: string | null; descricao: string | null; contraparte: string | null; valor: number | null; data_vencimento: string | null; situacao: string | null; operacao_id: string | null }
type Resultado = { numeros: Map<string, string>; termo: string; clientes: Cliente[]; cotacoes: Cotacao[]; operacoes: Operacao[]; docs: Doc[]; contas: Conta[]; ocultosClientes: number; ocultosCotacoes: number }

type ChamaRpc = (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>

export default function Busca() {
  const [texto, setTexto] = useState('')
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [res, setRes] = useState<Resultado | null>(null)
  const [papel, setPapel] = useState<string | null>(null)
  const nav = useNavigate()
  // Esc sai da busca (ela é uma página, não uma janela): volta para onde a pessoa estava.
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') nav(-1) }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [nav])
  useEffect(() => {
    void supabase.rpc('current_papel').then(({ data }) => setPapel((data as unknown as string) ?? null))
  }, [])

  async function buscar(e: React.FormEvent) {
    e.preventDefault()
    const termo = termoDeBusca(texto)
    if (!termo) {
      setRes(null)
      return setErro(`Digite pelo menos ${MIN_BUSCA} letras.`)
    }
    setCarregando(true)
    setErro(null)
    try {
      const p = `%${termo}%`
      const rpc = supabase.rpc as unknown as ChamaRpc
      const numeroBuscado = numeroDoTermo(termo)
      const [cli, cot, cont] = await Promise.all([
        supabase.from('clientes').select('id, razao_social, nome_fantasia, cnpj').or(`razao_social.ilike.${p},nome_fantasia.ilike.${p},cnpj.ilike.${p}`).limit(20),
        supabase.from('cotacoes').select('id, numero_servico, cidade_origem, cidade_destino, status, cliente_id, eh_teste').or(numeroBuscado != null ? `cidade_origem.ilike.${p},cidade_destino.ilike.${p},numero_servico.eq.${numeroBuscado}` : `cidade_origem.ilike.${p},cidade_destino.ilike.${p}`).limit(20),
        rpc.call(supabase, 'busca_contagens', { p_termo: termo }),
      ])
      if (cli.error || cot.error) throw cli.error ?? cot.error
      // Teste não aparece na busca do dia a dia; quem digita "teste" acha.
      const vale = (r: Parameters<typeof escondeTeste>[0]) => !escondeTeste(r, false, termo)
      const clientesLidos = (cli.data ?? []) as Cliente[], cotacoesLidas = (cot.data ?? []) as Cotacao[]
      const clientes = clientesLidos.filter(vale)
      const cotacoes = cotacoesLidas.filter(vale)
      const totais = (cont.data ?? {}) as { clientes?: number; cotacoes?: number }
      const idsCli = clientes.map((c) => c.id)
      const idsCot = cotacoes.map((c) => c.id)
      let operacoes: Operacao[] = []
      if (idsCli.length || idsCot.length) {
        const filtros = [idsCot.length ? `cotacao_id.in.(${idsCot.join(',')})` : '', idsCli.length ? `cliente_id.in.(${idsCli.join(',')})` : ''].filter(Boolean).join(',')
        const { data, error } = await supabase.from('operacoes').select('id, status, cotacao_id, cliente_id, eh_teste').or(filtros).is('deleted_at', null).limit(20)
        if (error) throw error
        operacoes = ((data ?? []) as Operacao[]).filter(vale)
      }
      // Fiscal e Financeiro: só para quem tem a tela no menu. O que a pessoa pode ler continua sendo decidido pelo banco.
      const idsOp = operacoes.map((o) => o.id)
      const doTermo = (campos: string[]) => [...campos.map((c) => `${c}.ilike.${p}`), idsOp.length ? `operacao_id.in.(${idsOp.join(',')})` : ''].filter(Boolean).join(',')
      const [dF, dC] = await Promise.all([
        podeVerNoMenu(papel, '/fiscal') ? supabase.from('documentacao_operacao').select('operacao_id, tipo, status, numero_documento').or(doTermo(['numero_documento', 'chave_acesso'])).limit(80) : null,
        podeVerNoMenu(papel, '/financeiro') ? supabase.from('v_lancamentos').select('id, tipo, descricao, contraparte, valor, data_vencimento, situacao, operacao_id').eq('eh_teste', false).neq('status', 'cancelado').or(doTermo(['descricao', 'contraparte', 'numero_documento'])).order('data_vencimento', { ascending: false }).limit(20) : null,
      ])
      if (dF?.error || dC?.error) throw dF?.error ?? dC?.error
      const docs = (dF?.data ?? []) as Doc[]
      const contas = (dC?.data ?? []) as Conta[]
      const numeros = await numerosDasOperacoes([...idsOp, ...docs.map((d) => d.operacao_id), ...contas.flatMap((c) => c.operacao_id ?? [])]).catch(() => new Map<string, string>())
      setRes({
        numeros,
        termo,
        clientes,
        cotacoes,
        operacoes,
        docs,
        contas,
        ocultosClientes: ocultos(Number(totais.clientes ?? 0), clientesLidos.length),
        ocultosCotacoes: ocultos(Number(totais.cotacoes ?? 0), cotacoesLidas.length),
      })
    } catch (e2) {
      setErro(mensagemClara(e2, 'Não consegui buscar agora. Tente de novo.'))
    } finally {
      setCarregando(false)
    }
  }

  const vazio = res && res.clientes.length + res.cotacoes.length + res.operacoes.length + res.docs.length + res.contas.length === 0
  const aviso = (n: number) => textoOcultos(n)
  const ocultosTotal = res ? res.ocultosClientes + res.ocultosCotacoes : 0
  const textoOculto = ocultosTotal > 0 ? textoOcultos(ocultosTotal) : null
  const COMO: Record<string, string> = { gestor_rbr: 'Gestor · vê tudo', comercial: 'Comercial · suas cotações e seus clientes', operacao: 'Operação · sem financeiro', fiscal: 'Fiscal · operações e documentos', financeiro: 'Financeiro · títulos e pagamentos' }
  const linha = (rotulo: string, cor: { bg: string; fg: string }, titulo: React.ReactNode, sub: string, para: string, k: string) => (
    <Link key={k} to={para} className="flex items-center gap-3.5 px-4 py-3 hover:bg-[#f7f8fc]" style={{ borderTop: '1px solid #eef0f5' }}>
      <span className="text-[11px] font-extrabold uppercase tracking-wide rounded-full px-3 py-1.5 w-[96px] text-center flex-shrink-0" style={{ background: cor.bg, color: cor.fg }}>
        {rotulo}
      </span>
      <span className="min-w-0">
        <span className="block text-[14px] font-extrabold text-[color:var(--rbr-navy-dark)] truncate">{titulo}</span>
        <span className="block text-[12px] truncate" style={{ color: 'var(--rbr-muted)' }}>
          {sub}
        </span>
      </span>
    </Link>
  )
  const COR_CLI = { bg: '#d6ecdf', fg: '#1a6b3c' }
  const COR_COT = { bg: '#f3e6cf', fg: '#7a5200' }
  const COR_FISCAL = { bg: '#ece6fb', fg: '#6b4fb3' }
  const COR_FIN = { bg: '#fde9d9', fg: '#8a4a12' }
  const COR_OP = { bg: '#eef0fa', fg: '#1c2559' }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,760px)_300px] items-start">
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-[20px] leading-tight font-bold text-[color:var(--tinta)]">Busca</h1>
        <div className="text-[13px] mt-1" style={{ color: 'var(--mudo)' }}>
          Cada pessoa encontra só o que é da sua função.
        </div>
      </div>
      <form onSubmit={(e) => void buscar(e)} className="flex items-center gap-2.5 bg-white border-[1.5px] rounded-xl px-3 py-2.5" style={{ borderColor: 'var(--rbr-navy)' }}>
        <input value={texto} onChange={(e) => setTexto(e.target.value)} className="flex-1 min-w-0 outline-none text-[14px] font-semibold bg-transparent" placeholder="Número (S-0412), cliente, CNPJ, cidade ou nota" aria-label="Buscar" autoFocus />
        <button type="submit" disabled={carregando} className="text-[12px] font-bold px-3.5 py-1.5 rounded-[10px] text-white disabled:opacity-60" style={{ background: 'var(--rbr-navy)' }}>
          {carregando ? 'Buscando…' : 'Buscar'}
        </button>
      </form>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {carregando && <Carregando />}
      {res && !carregando && (
        <div className="bg-white border rounded-2xl overflow-hidden" style={{ borderColor: 'var(--rbr-border)' }}>
          <div className="flex items-center justify-between px-4 py-3" style={{ background: '#f7f8fc' }}>
            <span className="text-[11px] font-extrabold tracking-[0.08em]" style={{ color: 'var(--rbr-muted)' }}>
              VOCÊ BUSCA COMO
            </span>
            {papel && (
              <span className="text-[11px] font-extrabold rounded-full px-3 py-1" style={{ background: papel === 'gestor_rbr' ? '#d6ecdf' : '#ece6fb', color: papel === 'gestor_rbr' ? '#1a6b3c' : '#6b4fb3' }}>
                {COMO[papel] ?? 'Equipe'}
              </span>
            )}
          </div>
          {vazio && <div className="px-4 py-6 text-sm text-center" style={{ color: 'var(--rbr-muted)' }}>Nada encontrado para "{res.termo}".</div>}
          {res.clientes.map((c) => linha('Cliente', COR_CLI, c.nome_fantasia ?? c.razao_social ?? 'Cliente', c.cnpj ?? 'contrato, contatos e histórico', `/cadastros?aba=clientes&q=${encodeURIComponent(c.nome_fantasia ?? c.razao_social ?? '')}`, `c-${c.id}`))}
          {res.cotacoes.map((c) => linha('Cotação', COR_COT, `${numeroServico(c.numero_servico)} · ${c.cidade_origem} → ${c.cidade_destino}`, STATUS_COTACAO_LABEL[c.status ?? ''] ?? 'Cotação', `/cotacao?id=${c.id}`, `k-${c.id}`))}
          {res.operacoes.map((o) => linha('Operação', COR_OP, `Operação ${res.numeros.get(o.id) ?? 'sem cotação'}`, STATUS_OPERACAO_LABEL[o.status] ?? 'Operação', `/operacoes?op=${o.id}`, `o-${o.id}`))}
          {documentosPorOperacao(res.docs).map((d) => linha('Fiscal', COR_FISCAL, `${res.numeros.get(d.operacaoId) ?? 'Operação'} · ${d.texto}`, d.comErro ? 'Tem documento com erro' : 'Documentos da operação', `/fiscal?op=${d.operacaoId}`, `f-${d.operacaoId}`))}
          {res.contas.map((c) => {
            const numero = c.operacao_id ? res.numeros.get(c.operacao_id) : undefined
            return linha('Financeiro', COR_FIN, [numero, c.contraparte ?? c.descricao].filter(Boolean).join(' · '), [c.tipo === 'receber' ? 'A receber' : 'A pagar', brl(Number(c.valor)), c.data_vencimento && `vence ${fmtData(c.data_vencimento)}`, SITUACAO[c.situacao ?? '']?.label].filter(Boolean).join(' · '), `/financeiro?${new URLSearchParams({ aba: c.tipo === 'receber' ? 'receber' : 'pagar', filtro: 'todos', busca: numero ?? c.contraparte ?? c.descricao ?? '' })}`, `l-${c.id}`)
          })}
          {textoOculto && (
            <div className="px-4 py-2.5 text-[12px] font-bold" style={{ background: '#fff4d9', color: '#7a5200' }}>
              {aviso(ocultosTotal)}
            </div>
          )}
        </div>
      )}
      <div className="rounded-2xl px-4 py-3 text-[12px]" style={{ background: '#eef0fa', color: 'var(--rbr-navy)', border: '1px solid #d5d9e6' }}>
        <b>O que a busca faz:</b> acha e leva até a tela. Ainda não interpreta frase livre nem responde com IA. Toda a visibilidade é a do banco: a busca não abre brecha.
      </div>
    </div>
    <aside className="bg-white border rounded-2xl p-5 flex flex-col gap-2" style={{ borderColor: 'var(--rbr-border)' }}>
      <div className="text-[11px] font-extrabold tracking-[0.08em]" style={{ color: 'var(--rbr-muted)' }}>NÍVEIS DE BUSCA</div>
      {[
        ['Gestor', 'tudo, inclusive financeiro e margem'],
        ['Comercial', 'suas cotações e seus clientes'],
        ['Operação', 'operações, motoristas, veículos; sem valores ao cliente nem financeiro'],
        ['Fiscal', 'operações e documentos fiscais'],
        ['Financeiro', 'títulos e pagamentos'],
      ].map(([r, d]) => (
        <div key={r} className="flex justify-between gap-3 text-[12px] py-1.5" style={{ borderTop: '1px solid #eef0f5' }}>
          <span style={{ color: 'var(--rbr-muted)' }}>{r}</span>
          <b className="text-right">{d}</b>
        </div>
      ))}
      <div className="text-[11px]" style={{ color: '#8a91ad' }}>A regra de visibilidade é a mesma do banco.</div>
    </aside>
    </div>
  )
}
