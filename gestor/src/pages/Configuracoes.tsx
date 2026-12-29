import { lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useProspeccaoTrabAcesso } from '../lib/useProspeccaoTrabAcesso'
import { supabase } from '@rbr/shared/supabaseClient'
import type { Database } from '@rbr/shared/database.types'
import CatalogoCustos from '../components/CatalogoCustos'
import { Cabecalho } from '../components/Cabecalho'

const ParametrosFiscaisPanel = lazy(() => import('../components/operacao/ParametrosFiscaisPanel'))
const DadosEmissao = lazy(() => import('../components/operacao/DadosEmissao'))

// Configurações (engrenagem do topo, só gestor), como no protótipo aprovado de 19/12. Tudo que se acerta uma vez e raramente muda
// mora aqui, e não nas telas do dia a dia (Pedro, 22/12: parâmetros, dados de emissão e saúde fiscal saíram do menu).
type Texto = { icone: string; titulo: string; desc: string }
const Rotulo = ({ icone, titulo, desc, seta }: Texto & { seta: string }) => (
  <>
    <span className="w-[38px] h-[38px] rounded-full grid place-items-center flex-shrink-0" style={{ background: '#f0f2f5' }} aria-hidden>{icone}</span>
    <span className="flex-1 min-w-0"><b className="block text-[14px]">{titulo}</b><small className="block text-[12px]" style={{ color: 'var(--mudo)' }}>{desc}</small></span>
    <span style={{ color: 'var(--mudo)' }} aria-hidden>{seta}</span>
  </>
)
const Grupo = ({ nome, children }: { nome: string; children: ReactNode }) => (
  <section className="flex flex-col gap-1.5">
    <h2 className="text-[13px] font-semibold px-1" style={{ color: 'var(--mudo)' }}>{nome}</h2>
    <div className="bg-white rounded-[14px] border px-3 divide-y divide-[#eef0f5]" style={{ borderColor: 'var(--linha)' }}>{children}</div>
  </section>
)
const Ir = ({ to, ...t }: Texto & { to: string }) => <Link to={to} className="flex items-center gap-2.5 py-2.5"><Rotulo {...t} seta="›" /></Link>
/** Abre na própria tela; o conteúdo só carrega ao abrir. */
function Abrir({ children, ...t }: Texto & { children: ReactNode }) {
  const [aberto, setAberto] = useState(false)
  return (
    <div>
      <button type="button" aria-expanded={aberto} onClick={() => setAberto((a) => !a)} className="w-full text-left flex items-center gap-2.5 py-2.5"><Rotulo {...t} seta={aberto ? '⌃' : '⌄'} /></button>
      {aberto && <div className="pt-1 pb-4"><Suspense fallback={<p className="text-[13px]" style={{ color: 'var(--mudo)' }}>Carregando…</p>}>{children}</Suspense></div>}
    </div>
  )
}

/** Preços padrão dos custos adicionais da cotação (ajudante, escolta, diária…). Ficava dentro de Cotações. */
function TabelaDeCustos() {
  const [tipos, setTipos] = useState<Database['public']['Tables']['tipos_custo_adicional']['Row'][] | null>(null)
  const ler = useCallback(async () => setTipos((await supabase.from('tipos_custo_adicional').select('*').order('ordem', { ascending: true })).data ?? []), [])
  useEffect(() => { void ler() }, [ler])
  return tipos ? <CatalogoCustos tipos={tipos} onSalvo={ler} /> : <p className="text-[13px]" style={{ color: 'var(--mudo)' }}>Carregando…</p>
}

export default function Configuracoes() {
  const { acesso } = useProspeccaoTrabAcesso('gestor_rbr')
  return (
    <div className="flex flex-col gap-4">
      <Cabecalho titulo="Configurações" sub="Só o gestor vê esta tela." />
      <Grupo nome="Comercial">
        {acesso?.papel === 'gestor' && <Ir icone="🎯" titulo="Prospecção · Controle" desc="Radar, robôs, respostas, textos e ajustes numa tela só" to="/controle" />}
        <Abrir icone="💲" titulo="Tabela de custos da cotação" desc="Preço padrão de ajudante, escolta, diária e outros adicionais"><TabelaDeCustos /></Abrir>
      </Grupo>
      <Grupo nome="Fiscal e seguro">
        <Abrir icone="🛡️" titulo="Dados de emissão" desc="Apólices de seguro, contato da assessoria e inscrição estadual. O teto da apólice avisa na cotação quando a carga passa do seguro"><DadosEmissao onSalvo={() => {}} /></Abrir>
        <Abrir icone="🧾" titulo="Parâmetros fiscais" desc="Dados da RBR que saem no CT-e, MDF-e e NFS-e: CNPJ, endereço, impostos e séries"><ParametrosFiscaisPanel /></Abrir>
        <Ir icone="🩺" titulo="Saúde fiscal" desc="Confere certificado, numeração e documentos com problema. Só leitura" to="/saude-fiscal" />
      </Grupo>
    </div>
  )
}
