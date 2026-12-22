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
      <div className="rounded-[14px] px-4 pt-3.5 bg-white border" style={{ borderColor: 'var(--linha)' }}>
        <div className="flex items-center gap-2 flex-wrap">
          <Link to="/configuracoes" className="text-[13px] font-semibold" style={{ color: 'var(--mudo)' }}>← Configurações</Link>
          <span className="text-[11px] font-semibold rounded-full px-2 py-0.5" style={{ background: '#f0f2f5', color: 'var(--mudo)' }}>só Pedro</span>
        </div>
        <h1 className="text-[20px] font-bold mt-1" style={{ fontFamily: 'Archivo, sans-serif' }}>Prospecção · Controle</h1>
        <p className="text-[13px]" style={{ color: 'var(--mudo)' }}>{aba.sub}</p>
        <nav aria-label="Abas do Controle" className="flex gap-1 overflow-x-auto rbr-sem-barra mt-2 -mx-2">
          {ABAS_CONTROLE.map((a) => (
            <button key={a.id} type="button" onClick={() => ir(a.id)} aria-current={a.id === aba.id ? 'page' : undefined}
              className="px-2.5 py-2.5 text-[13px] font-semibold whitespace-nowrap border-b-2"
              style={a.id === aba.id ? { color: 'var(--ac-texto)', borderColor: 'var(--ac)' } : { color: 'var(--mudo)', borderColor: 'transparent' }}>{a.nome}</button>
          ))}
          <Link to="/prospeccao" className="px-2.5 py-2.5 text-[13px] font-semibold ml-auto whitespace-nowrap" style={{ color: 'var(--ac-texto)' }}>Meu dia →</Link>
        </nav>
      </div>
      {aba.partes.length > 1 && (
        <div className="flex gap-1.5 flex-wrap" role="tablist" aria-label="Partes">
          {aba.partes.map((p) => (
            <button key={p.id} type="button" role="tab" aria-selected={p.id === parte.id} onClick={() => ir(aba.id, p.id)}
              className="rounded-lg px-3 py-1.5 text-[13px] font-medium"
              style={p.id === parte.id ? { background: 'var(--ac-suave)', color: 'var(--ac-texto)' } : { color: 'var(--mudo)' }}>{p.nome}</button>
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
