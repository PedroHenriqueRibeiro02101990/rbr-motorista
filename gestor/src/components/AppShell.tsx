import { useEffect, useState } from 'react'
import { supabase } from '@rbr/shared/supabaseClient'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import type { Database } from '@rbr/shared/database.types'
import { IconLogOut } from '@rbr/shared/icons'
import { initials } from '@rbr/shared/format'
import { IconSearch, IconAlertTriangle } from '../icons-local'
import ToastHost from './ToastHost'
import AjudaFlutuante from '@rbr/shared/AjudaFlutuante'
import { BiometriaToggle } from '@rbr/shared/biometria'
import { montarMenu, itemAtivoDoGrupo } from '../lib/menuGrupos'
import { useProspeccaoTrabAcesso } from '../lib/useProspeccaoTrabAcesso'
import { visibilidadeTrabalho } from '../lib/prospeccaoTrab'
import { minhaPessoaId, useAvisosNaoLidos } from '../lib/avisosNaoLidos'
import { useNumerosOperacoes } from '../lib/numeroServicoDb'

type Pessoa = Database['public']['Tables']['pessoas']['Row']

const SUBTITULO: Record<string, string> = { gestor_rbr: 'Painel do gestor', operacao: 'Painel da operação', fiscal: 'Painel fiscal', comercial: 'Painel comercial', financeiro: 'Painel financeiro' }

type AvisoMini = { id: string; tipo: string; referencia_id: string | null; conteudo: string | null; criado_em: string }
function PainelSino({ onFechar }: { onFechar: () => void }) {
  const [itens, setItens] = useState<AvisoMini[] | null>(null)
  const nav = useNavigate()
  const numeroDe = useNumerosOperacoes((itens ?? []).flatMap((i) => (i.referencia_id ? [i.referencia_id] : [])))
  useEffect(() => {
    void minhaPessoaId().then((eu) =>
      eu
        ? supabase
            .from('notificacoes')
            .select('id, tipo, referencia_id, conteudo, criado_em')
            .eq('pessoa_id', eu)
            .neq('status_entrega', 'confirmado_lido')
            .order('criado_em', { ascending: false })
            .limit(4)
            .then(({ data }) => setItens((data ?? []) as AvisoMini[]))
        : setItens([]),
    )
  }, [])
  return (
    <div className="absolute right-0 top-12 w-[400px] max-w-[92vw] bg-white border rounded-2xl z-40 overflow-hidden" style={{ borderColor: 'var(--rbr-border)', boxShadow: '0 12px 40px rgba(28,37,89,0.18)' }} role="dialog" aria-label="Central de avisos">
      <div className="flex items-center justify-between px-4 py-3 text-[11px] font-extrabold tracking-[0.08em]" style={{ color: 'var(--rbr-muted)' }}>
        <span>CENTRAL DE AVISOS</span>
        <button type="button" onClick={() => { onFechar(); nav('/avisos') }} className="font-extrabold" style={{ color: '#1c2559' }}>Ver tudo →</button>
      </div>
      {itens === null ? (
        <div className="px-4 py-6 text-[13px]" style={{ color: 'var(--rbr-muted)' }}>Carregando…</div>
      ) : itens.length === 0 ? (
        <div className="px-4 py-6 text-[13px]" style={{ color: 'var(--rbr-muted)', borderTop: '1px solid #eef0f5' }}>Nenhum aviso pendente.</div>
      ) : (
        itens.map((i) => (
          <div key={i.id} className="px-4 py-3 flex flex-col gap-1" style={{ borderTop: '1px solid #eef0f5' }}>
            <div className="text-[13px] font-extrabold">{i.referencia_id && <span className="font-mono mr-1.5">{numeroDe(i.referencia_id)}</span>}{i.conteudo}</div>
            <div className="text-[11px]" style={{ color: 'var(--rbr-muted)' }}>{new Date(i.criado_em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</div>
            {i.referencia_id && (
              <button type="button" onClick={() => { onFechar(); nav('/operacoes?op=' + i.referencia_id) }} className="self-start text-[12px] font-extrabold px-3.5 py-1.5 rounded-[10px] text-white" style={{ background: '#1c2559' }}>
                Abrir operação →
              </button>
            )}
          </div>
        ))
      )}
    </div>
  )
}

const ROTULO_PAPEL: Record<string, string> = { gestor_rbr: 'Gestor', comercial: 'Comercial', operacao: 'Operação', fiscal: 'Fiscal', financeiro: 'Financeiro' }

function Avatar({ nome, tam }: { nome: string; tam: number }) {
  return (
    <span
      className="rounded-full inline-flex items-center justify-center font-extrabold text-white flex-shrink-0"
      style={{ width: tam, height: tam, background: '#1a6b3c', fontSize: tam > 36 ? 13 : 12 }}
    >
      {initials(nome)}
    </span>
  )
}

export default function AppShell({
  pessoa,
  onSignOut,
  children,
}: {
  pessoa: Pessoa
  onSignOut: () => void
  children: React.ReactNode
}) {
  const [perfilAberto, setPerfilAberto] = useState(false)
  const [sinoAberto, setSinoAberto] = useState(false)
  const avisos = useAvisosNaoLidos()
  const nav = useNavigate()
  const { pathname, search } = useLocation()
  // Prospecção: o banco diz quem vê (gestor e comercial; com a flag PROSPECCAO_TRAB_LIBERADA = nao, só o Pedro, em teste).
  const { acesso: acessoTrab } = useProspeccaoTrabAcesso(pessoa.papel)
  const trabalho = visibilidadeTrabalho(acessoTrab)
  // Menu do protótipo aprovado (19/12): abas em pílula no topo e, no grupo aberto, sub-abas.
  // Menu novo: Início | Comercial | Operações | Fiscal | Financeiro | Cadastros, cada função vê só os grupos dela.
  const grupos = montarMenu(pessoa.papel, { trabalho })

  // Ctrl K abre a busca, como no visual aprovado.
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        nav('/busca')
      }
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [nav])

  const naConfig = pathname === '/configuracoes'
  const gestorRbr = (pessoa.papel as string) === 'gestor_rbr'
  const grupoAtual = naConfig ? null : (grupos.find((g) => itemAtivoDoGrupo(g, pathname, search)) ?? null)
  const itemAtual = grupoAtual ? itemAtivoDoGrupo(grupoAtual, pathname, search) : null
  const pilula = (ativo: boolean) => ({ background: ativo ? '#B8863B' : 'rgba(255,255,255,0.1)', color: ativo ? '#fff' : '#cfd3ee' })
  const botaoTopo = 'w-[38px] h-[38px] rounded-full flex items-center justify-center flex-shrink-0 relative'

  return (
    <div className="min-h-dvh flex flex-col rbr-proto" style={{ background: 'var(--rbr-canvas)' }}>
      <header className="flex items-center gap-2.5 px-3 py-2.5 text-white" style={{ background: 'linear-gradient(135deg,#12173D,#1E2761)' }}>
        <Link to="/" aria-label="Início" className="flex items-center gap-2.5 min-w-0 flex-1">
          <img src="/logo-192.png" alt="RBR" width={38} height={38} className="rounded-lg flex-shrink-0" style={{ width: 38, height: 38 }} />
          <span className="leading-[1.1] min-w-0">
            <b className="block text-[16px] font-extrabold" style={{ fontFamily: 'Archivo, sans-serif' }}>RBR Cargo</b>
            <span className="block text-[11px] truncate" style={{ color: '#D3A55A' }}>{SUBTITULO[pessoa.papel] ?? 'Painel da equipe'}</span>
          </span>
        </Link>
        <button type="button" onClick={() => nav('/busca')} className={botaoTopo} style={{ background: 'rgba(255,255,255,0.12)' }} aria-label="Abrir a busca (Ctrl K)" title="Buscar (Ctrl K)">
          <IconSearch width={17} height={17} />
        </button>
        <div className="relative">
          {sinoAberto && <PainelSino onFechar={() => setSinoAberto(false)} />}
          <button type="button" onClick={() => setSinoAberto((v) => !v)} className={botaoTopo} style={{ background: 'rgba(255,255,255,0.12)' }} aria-label={avisos > 0 ? `Avisos: ${avisos} não lidos` : 'Avisos'}>
            <IconAlertTriangle width={17} height={17} />
            {avisos > 0 && (
              <span className="absolute -top-1.5 -right-1.5 text-[10px] font-extrabold px-1.5 py-0.5 rounded-full text-white" style={{ background: 'var(--rbr-danger)' }}>{avisos}</span>
            )}
          </button>
        </div>
        {gestorRbr && (
          <Link to="/configuracoes" className={`${botaoTopo} text-[18px]`} style={{ background: naConfig ? '#B8863B' : 'rgba(255,255,255,0.12)' }} aria-label="Configurações (só o gestor)" title="Configurações (só o gestor)">
            ⚙
          </Link>
        )}
        <div className="relative">
          <button type="button" onClick={() => setPerfilAberto((v) => !v)} className={botaoTopo} style={{ background: 'transparent' }} aria-label="Minha conta" aria-expanded={perfilAberto}>
            <Avatar nome={pessoa.nome} tam={38} />
          </button>
          {perfilAberto && (
            <div className="absolute right-0 top-12 w-[240px] bg-white border rounded-2xl z-40 p-3 flex flex-col gap-2" style={{ borderColor: 'var(--rbr-border)', boxShadow: '0 12px 40px rgba(28,37,89,0.18)', color: '#1b2040' }}>
              <div>
                <div className="text-[13px] font-bold truncate">{pessoa.nome.split(' ')[0]}</div>
                <div className="text-[11px]" style={{ color: 'var(--rbr-muted)' }}>{ROTULO_PAPEL[pessoa.papel] ?? 'Equipe'}</div>
              </div>
              <BiometriaToggle userId={pessoa.auth_user_id ?? pessoa.id} nome={pessoa.nome} email={pessoa.email} />
              <button onClick={onSignOut} className="flex items-center gap-2.5 px-2 py-2 rounded-xl text-sm font-semibold text-[color:var(--rbr-muted)] hover:text-[color:var(--rbr-danger)]">
                <IconLogOut width={17} height={17} />
                Sair
              </button>
            </div>
          )}
        </div>
      </header>

      <nav className="sticky top-0 z-20 flex gap-1.5 overflow-x-auto px-2.5 py-2 rbr-sem-barra" style={{ background: '#12173D' }} aria-label="Menu principal">
        {grupos.map((g) => {
          const ativo = !naConfig && !!itemAtivoDoGrupo(g, pathname, search)
          return (
            <Link key={g.id} to={g.itens[0].to} aria-current={ativo ? 'page' : undefined} className="rounded-full px-3.5 py-2 text-[13px] font-semibold whitespace-nowrap" style={pilula(ativo)}>
              {g.label}
            </Link>
          )
        })}
      </nav>

      {grupoAtual && grupoAtual.itens.length > 1 && (
        <div className="flex gap-1.5 overflow-x-auto px-3 pt-3 rbr-sem-barra max-w-[1280px] w-full mx-auto" aria-label="Sub-menu">
          {grupoAtual.itens.map((i) => {
            const ativo = itemAtual === i
            return (
              <Link key={i.to} to={i.to} aria-current={ativo ? 'page' : undefined} className="rounded-full px-3.5 py-2 text-[13px] font-semibold whitespace-nowrap border" style={ativo ? { background: '#1E2761', color: '#fff', borderColor: '#1E2761' } : { background: '#fff', color: '#1E2761', borderColor: '#e3e6f0' }}>
                {i.label}
              </Link>
            )
          })}
        </div>
      )}

      <main className="flex-1 w-full max-w-[1280px] mx-auto px-3 py-3 md:px-5 md:py-4 min-w-0">{children}</main>

      <ToastHost />
      <AjudaFlutuante app="gestor" />
    </div>
  )
}
