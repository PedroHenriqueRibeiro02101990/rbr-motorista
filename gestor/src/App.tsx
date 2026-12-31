import { ativarMascaraTeste } from '@rbr/shared/mascaraTeste'
import { BrowserRouter, MemoryRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from '@rbr/shared/useAuth'
import AppShell from './components/AppShell'
import { TelaEntrada, TelaNovaSenha } from '@rbr/shared/AuthTelas'
import { BiometriaGate } from '@rbr/shared/biometria'
import Inicio from './pages/Inicio'
import Cotacao from './pages/Cotacao'
import Conformidade from './pages/Conformidade'
import Operacoes from './pages/Operacoes'
import Financeiro from './pages/Financeiro'
import Mapa from './pages/Mapa'
import Fiscal from './pages/Fiscal'
import Risco from './pages/Risco'
import Cadastros from './pages/Cadastros'
import DemoCiot from './pages/DemoCiot'
import DemoRepom from './pages/DemoRepom'
import DemoRepomTelas from './pages/DemoRepomTelas'
import DemoRepomCaminhos from './pages/DemoRepomCaminhos'
import SaudeFiscal from './pages/SaudeFiscal'
import Avisos from './pages/Avisos'
import Busca from './pages/Busca'
import Quadros from './pages/Quadros'
import Lote from './pages/Lote'
import Configuracoes from './pages/Configuracoes'
import RelatorioComercial from './pages/RelatorioComercial'
import ProspeccaoTrabalho from './pages/ProspeccaoTrabalho'
import Conversas from './pages/Conversas'
import Perfil from './pages/Perfil'
import { useProspeccaoTrabAcesso } from './lib/useProspeccaoTrabAcesso'
import MeusClientes from './pages/MeusClientes'
import PropostaPublica from './pages/PropostaPublica'
import LinkMotorista from './pages/LinkMotorista'
import CadastroMotorista from './pages/CadastroMotorista'
import RadarApp from './radar/RadarApp'
import CentralApp from './central/CentralApp'
import FilaSdrApp from './central/FilaSdrApp'
import ControleApp from './controle/ControleApp'

// Demonstração sem login, só no build de preview (VITE_DEMO_CIOT=true); em produção a rota nem é montada.
const DEMO_CIOT = import.meta.env.VITE_DEMO_CIOT === 'true'

// Conferência visual do Radar sem login (só em build com VITE_DEMO_RADAR=true; em produção a rota nem existe).
const DEMO_RADAR = import.meta.env.VITE_DEMO_RADAR === 'true'

// Endereço próprio do vendedor (vendas.rbrcargo.com.br): mesmo app do gestor, mas só entra quem tem o papel
// Comercial. Gestor e as outras funções continuam pelo gestor.rbrcargo.com.br.
const EH_VENDAS = window.location.hostname.startsWith('vendas.') || import.meta.env.VITE_MODO_VENDAS === 'true'
if (EH_VENDAS) document.title = 'RBR Cargo · Vendas'

// Prévia sem login (VITE_DEMO): rotas em memória, porque a página roda dentro de um quadro isolado sem endereço próprio.
const Roteador = ({ children }: { children: React.ReactNode }) => import.meta.env.VITE_DEMO === 'true'
  ? <MemoryRouter initialEntries={[decodeURIComponent(window.location.hash.match(/rota=(.+)/)?.[1] ?? '/')]}>{children}</MemoryRouter>
  : <BrowserRouter>{children}</BrowserRouter>

export default function App() {
  const auth = useAuth()
  if (DEMO_CIOT && window.location.pathname === '/demo-ciot') return <DemoCiot />
  if (DEMO_CIOT && window.location.pathname === '/demo-repom') return <DemoRepom />
  if (DEMO_CIOT && window.location.pathname === '/demo-repom-telas') return <DemoRepomTelas />
  if (DEMO_CIOT && window.location.pathname === '/demo-repom-caminhos') return <DemoRepomCaminhos />
  if (DEMO_RADAR && window.location.pathname.startsWith('/radar')) {
    return <BrowserRouter><Routes><Route path="/radar/*" element={<RadarApp papel="gestor_rbr" pessoaId="00000000-0000-0000-0000-000000000000" />} /></Routes></BrowserRouter>
  }

  // E04: link público de aceite (/p/<código>), antes do login; o cliente não tem conta.
  const mProposta = window.location.pathname.match(/^\/p\/([0-9a-z]{1,64})\/?$/)
  if (mProposta) return <PropostaPublica codigo={mProposta[1]} />

  // Link do motorista (/v/<código>), antes do login: o motorista não tem conta.
  const mLink = window.location.pathname.match(/^\/v\/([0-9a-zA-Z]{1,64})\/?$/)
  if (mLink) return <LinkMotorista codigo={mLink[1].toLowerCase()} />

  // Cadastro do motorista pelo link (/c/<código>): manda os documentos, assina e autoriza, também sem conta.
  const mCadastro = window.location.pathname.match(/^\/c\/([0-9a-zA-Z]{1,64})\/?$/)
  if (mCadastro) return <CadastroMotorista codigo={mCadastro[1].toLowerCase()} />

  if (auth.loading) {
    return (
      <div className="min-h-dvh flex items-center justify-center text-[color:var(--rbr-navy)]">
        Carregando…
      </div>
    )
  }

  if (!auth.session) return <TelaEntrada app="gestor" auth={auth} tituloLogin={EH_VENDAS ? 'Painel de vendas RBR Cargo' : undefined} />

  if (auth.recuperandoSenha) {
    return <TelaNovaSenha auth={auth} dados={{ nome: auth.pessoa?.nome, documento: auth.pessoa?.cpf ?? undefined, email: auth.session.user.email }} />
  }

  // Auditor (login de teste do Muse): vê o painel igual ao gestor, mas é só leitura. Quem garante é o banco
  // (current_papel() devolve gestor_rbr para ler; gatilho recusa qualquer gravação) e as Edge Functions
  // (emissão, CIOT, VPO, e-mail exigem pessoas.papel = 'gestor_rbr'). Aqui é só a tela.
  const somenteLeitura = (auth.pessoa?.papel as string | undefined) === 'auditor'
  // CPF, telefone e chave de NF-e do login de teste saem cortados (shared/mascaraTeste.ts). Equipe: sem mudança.
  ativarMascaraTeste(somenteLeitura)
  const pessoa = auth.pessoa && somenteLeitura ? { ...auth.pessoa, papel: 'gestor_rbr' as typeof auth.pessoa.papel } : auth.pessoa

  // Papéis que entram no painel: o gestor (acesso total) e as funções da equipe. O que cada função enxerga quem decide é o banco (RLS).
  const PAPEIS_DO_PAINEL = ['gestor_rbr', 'comercial', 'operacao', 'fiscal', 'financeiro']
  if (!pessoa || !PAPEIS_DO_PAINEL.includes(pessoa.papel)) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-[color:var(--rbr-navy-dark)] font-semibold max-w-sm">
          Esta conta não tem acesso ao painel do gestor. Peça para um gestor liberar seu acesso.
        </p>
        <button
          className="mt-2 text-sm font-semibold text-[color:var(--rbr-navy)] underline"
          onClick={() => auth.signOut()}
        >
          Sair
        </button>
      </div>
    )
  }

  if (EH_VENDAS && (pessoa.papel as string) !== 'comercial') {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-[color:var(--rbr-navy-dark)] font-semibold max-w-sm">
          Este endereço é só para vendedores. Para o painel completo, use gestor.rbrcargo.com.br.
        </p>
        <button
          className="mt-2 text-sm font-semibold text-[color:var(--rbr-navy)] underline"
          onClick={() => auth.signOut()}
        >
          Sair
        </button>
      </div>
    )
  }

  return (
    <BiometriaGate userId={auth.session.user.id} onUsarSenha={auth.signOut}>
    <Roteador>
      <Routes>
        {/* Radar (prospecção ativa): tela própria, com menu lateral próprio; quem pode ver é decidido dentro dele (flag + usuário do Pedro). */}
        <Route path="/radar/*" element={<RadarApp papel={pessoa.papel} pessoaId={pessoa.id} />} />
        {/* Central (controle dos robôs): tela própria; o banco confere se é o administrador. */}
        <Route path="/fila-sdr" element={<FilaSdrApp papel={pessoa.papel} pessoaId={pessoa.id} />} />
        <Route path="/central/*" element={<CentralApp papel={pessoa.papel} pessoaId={pessoa.id} />} />
        <Route path="*" element={
      <AppShell pessoa={pessoa} onSignOut={auth.signOut}>
        {somenteLeitura && (
          <div role="status" className="mb-3 rounded-[10px] px-4 py-2 text-[13px] font-bold" style={{ background: '#fff4d6', color: '#7a5a00', border: '1px solid #f0d58a' }}>
            Modo teste (somente leitura): nada é salvo, emitido ou enviado por este login.
          </div>
        )}
        <Routes>
          <Route path="/" element={<Inicio nome={pessoa.nome} papel={pessoa.papel} />} />
          <Route path="/cotacao" element={<Cotacao />} />
          <Route path="/notas-parceiros" element={<Navigate to="/financeiro?aba=documentos&filtro=parceiros" replace />} />
          <Route path="/conformidade" element={<Conformidade />} />
          <Route path="/operacoes" element={<Operacoes gestor={pessoa} />} />
          <Route path="/pessoas" element={<Navigate to="/cadastros?aba=motoristas" replace />} />
          <Route path="/financeiro" element={<Financeiro />} />
          <Route path="/mapa" element={<Mapa />} />
          <Route path="/fiscal" element={<Fiscal gestor={pessoa} />} />
          <Route path="/saude-fiscal" element={<SaudeFiscal />} />
          <Route path="/avisos" element={<Avisos />} />
          <Route path="/busca" element={<Busca />} />
          <Route path="/quadros" element={<Quadros />} />
          <Route path="/operacoes/lote/:cotacaoId" element={<Lote />} />
          <Route path="/relatorio-comercial" element={<RelatorioComercial />} />
          <Route path="/meus-clientes" element={<MeusClientes />} />
          <Route path="/configuracoes" element={pessoa.papel === 'gestor_rbr' ? <Configuracoes /> : <Navigate to="/" replace />} />
          <Route path="/prospeccao" element={<RotaProspeccao papel={pessoa.papel} />} />
          <Route path="/conversas" element={<RotaProspeccao papel={pessoa.papel} tela="conversas" />} />
          <Route path="/emails" element={<Navigate to="/conversas" replace />} />
          <Route path="/perfil" element={<RotaProspeccao papel={pessoa.papel} tela="perfil" />} />
          <Route path="/controle" element={<RotaProspeccao papel={pessoa.papel} tela="controle" pessoaId={pessoa.id} />} />
          <Route path="/risco" element={<Risco />} />
          <Route path="/cadastros" element={<Cadastros />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
        } />
      </Routes>
    </Roteador>
    </BiometriaGate>
  )
}

// Prospecção (trabalho do comercial): o banco diz se esta pessoa pode ver; sem permissão volta para o início.
function RotaProspeccao({ papel, tela, pessoaId }: { papel: string | null | undefined; tela?: 'conversas' | 'perfil' | 'controle'; pessoaId?: string }) {
  const { acesso, carregando } = useProspeccaoTrabAcesso(papel)
  if (carregando) return <div className="text-sm text-[color:var(--rbr-muted)]">Carregando…</div>
  if (!acesso?.papel || (tela === 'controle' && acesso.papel !== 'gestor')) return <Navigate to="/" replace />
  if (tela === 'controle') return <ControleApp papel={papel ?? ''} pessoaId={pessoaId ?? ''} />
  const prospeccao = acesso.prospeccao !== false
  if (!tela && !prospeccao) return <Navigate to="/conversas" replace />
  return tela === 'conversas' ? <Conversas prospeccao={prospeccao} /> : tela === 'perfil' ? <Perfil /> : <ProspeccaoTrabalho acesso={acesso} />
}
