// Prospecção · Controle (engrenagem, só Pedro): uma tela só para o que antes ficava em Radar, Robôs e Para ligar.
// Cada parte reaproveita a tela que já existe (as telas antigas /radar, /central e /fila-sdr continuam respondendo).
import { useEffect } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import RadarApp from '../radar/RadarApp'
import CentralApp from '../central/CentralApp'
import FilaSdrApp from '../central/FilaSdrApp'
import NumerosEquipe from './NumerosEquipe'

type Tipo = 'radar' | 'central' | 'fila' | 'equipe'
type Parte = { id: string; nome: string; tipo: Tipo; secoes?: string[] }
type Aba = { id: string; nome: string; sub: string; partes: Parte[] }

export const ABAS_CONTROLE: Aba[] = [
  { id: 'geral', nome: 'Visão geral', sub: 'Como está a prospecção hoje', partes: [
    { id: 'radar', nome: 'Radar', tipo: 'radar' },
    { id: 'kpis', nome: 'Resultados', tipo: 'central', secoes: ['kpis'] },
    { id: 'equipe', nome: 'Por pessoa', tipo: 'equipe' },
    { id: 'relatorios', nome: 'Relatórios da IA', tipo: 'radar' },
  ] },
  { id: 'lista', nome: 'Lista', sub: 'As 66 mil empresas: buscar, importar e acompanhar', partes: [
    { id: 'buscar', nome: 'Buscar clientes', tipo: 'radar' },
    { id: 'empresas', nome: 'Empresas', tipo: 'radar' },
    { id: 'lista', nome: 'Importação e lista', tipo: 'central', secoes: ['agora', 'lista'] },
  ] },
  { id: 'respostas', nome: 'Respostas', sub: 'E-mails para aprovar, caixa de entrada e quem ligar', partes: [
    { id: 'aprovar', nome: 'Aprovar envios', tipo: 'radar' },
    { id: 'caixa', nome: 'Caixa de e-mail', tipo: 'radar' },
    { id: 'fila', nome: 'Para ligar', tipo: 'fila' },
  ] },
  { id: 'textos', nome: 'Textos e jornada', sub: 'O que o agente diz em cada resposta do cliente', partes: [
    { id: 'jornada', nome: 'Jornada do e-mail', tipo: 'radar' },
    { id: 'jornadaC', nome: 'Jornada dos robôs', tipo: 'central', secoes: ['jornada'] },
  ] },
  { id: 'robos', nome: 'Robôs', sub: 'O que roda no PC, limites e registro', partes: [
    { id: 'procs', nome: 'Processos no PC', tipo: 'central', secoes: ['procs'] },
    { id: 'preflight', nome: 'Pré-voo', tipo: 'central', secoes: ['preflight'] },
    { id: 'limites', nome: 'Limites', tipo: 'central', secoes: ['limites'] },
    { id: 'manual', nome: 'Ao vivo', tipo: 'central', secoes: ['manual'] },
    { id: 'registro', nome: 'Registro', tipo: 'central', secoes: ['registro'] },
  ] },
  { id: 'ajustes', nome: 'Ajustes', sub: 'Caixas, chaves, IA, horário e bloqueios', partes: [
    { id: 'ajustes', nome: 'Ajustes', tipo: 'radar' },
    { id: 'curso', nome: 'Mini curso', tipo: 'radar' },
  ] },
]

const NAVY = '#1E2761', MARINHO = '#12173D', OURO = '#B8863B', OURO_CLARO = '#D3A55A'

export default function ControleApp({ papel, pessoaId }: { papel: string; pessoaId: string }) {
  const [params] = useSearchParams()
  const nav = useNavigate()
  const parteId = params.get('parte') ?? ''
  const abaId = params.get('aba') ?? ''
  const aba = ABAS_CONTROLE.find((a) => a.id === abaId) ?? ABAS_CONTROLE.find((a) => a.partes.some((p) => p.id === parteId)) ?? ABAS_CONTROLE[0]
  const parte = aba.partes.find((p) => p.id === parteId) ?? aba.partes[0]
  useEffect(() => { window.scrollTo(0, 0) }, [aba.id, parte.id])
  const ir = (a: string, p?: string) => nav(`/controle?aba=${a}${p ? `&parte=${p}` : ''}`)

  if (papel !== 'gestor_rbr') return <div className="p-4 text-sm">Só o gestor vê esta tela.</div>

  return (
    <div className="flex flex-col gap-3" data-testid="controle">
      <div className="rounded-[16px] px-4 py-3.5 text-white" style={{ background: `linear-gradient(135deg, ${MARINHO}, ${NAVY})` }}>
        <div className="flex items-center gap-2 flex-wrap">
          <Link to="/configuracoes" className="text-[13px] font-semibold" style={{ color: OURO_CLARO }}>← Configurações</Link>
          <span className="text-[11px] font-bold rounded-full px-2 py-0.5" style={{ background: OURO, color: MARINHO }}>só Pedro</span>
        </div>
        <h1 className="text-[20px] font-bold mt-1" style={{ fontFamily: 'Archivo, sans-serif' }}>Prospecção · Controle</h1>
        <p className="text-[13px] opacity-80">{aba.sub}</p>
        <nav aria-label="Abas do Controle" className="flex gap-1.5 flex-wrap mt-2.5">
          {ABAS_CONTROLE.map((a) => (
            <button key={a.id} type="button" onClick={() => ir(a.id)} aria-current={a.id === aba.id ? 'page' : undefined}
              className="rounded-full px-3 py-1.5 text-[13px] font-semibold"
              style={a.id === aba.id ? { background: OURO_CLARO, color: MARINHO } : { background: 'rgba(255,255,255,.12)', color: '#fff' }}>{a.nome}</button>
          ))}
          <Link to="/prospeccao" className="rounded-full px-3 py-1.5 text-[13px] font-semibold ml-auto" style={{ background: 'rgba(255,255,255,.12)', color: '#fff' }}>Meu dia →</Link>
        </nav>
      </div>
      {aba.partes.length > 1 && (
        <div className="flex gap-1.5 flex-wrap" role="tablist" aria-label="Partes">
          {aba.partes.map((p) => (
            <button key={p.id} type="button" role="tab" aria-selected={p.id === parte.id} onClick={() => ir(aba.id, p.id)}
              className="rounded-full px-3 py-1.5 text-[13px] font-semibold border"
              style={p.id === parte.id ? { background: NAVY, color: '#fff', borderColor: NAVY } : { background: '#fff', color: NAVY, borderColor: '#e3e6f0' }}>{p.nome}</button>
          ))}
        </div>
      )}
      <div key={`${aba.id}/${parte.id}`}>
        {parte.tipo === 'radar' && <RadarApp papel={papel} pessoaId={pessoaId} embutido={parte.id} />}
        {parte.tipo === 'central' && <CentralApp papel={papel} pessoaId={pessoaId} secoes={parte.secoes} />}
        {parte.tipo === 'fila' && <FilaSdrApp papel={papel} pessoaId={pessoaId} embutido />}
        {parte.tipo === 'equipe' && <NumerosEquipe />}
      </div>
    </div>
  )
}
