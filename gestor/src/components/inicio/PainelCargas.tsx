import { Link } from 'react-router-dom'
import { STATUS_OPERACAO_LABEL } from '@rbr/shared/format'
import { COR_SINAL, type CargaMapa } from '../mapa/MapaOperacional'
import { agendaCargas, contarFases, diaAgenda, type CargaDia } from '../../lib/cargasDoDia'
import { haQuanto, previsaoChegada, progresso } from './util'

const LINHA = { borderColor: 'var(--linha)' }

/** Quantas cargas há em cada ponto da esteira, do Comercial ao canhoto. */
export function Esteira({ cargas }: { cargas: CargaDia[] }) {
  const fases = contarFases(cargas), travadas = cargas.filter((c) => c.pos?.coluna === 'travado').length
  return (
    <section className="bg-white border rounded-2xl px-5 pt-4 pb-5" style={LINHA} aria-label="Onde estão as cargas">
      <div className="flex items-baseline justify-between gap-3 mb-4">
        <h2 className="text-[16px] font-bold" style={{ color: 'var(--tinta)' }}>Onde estão as cargas</h2>
        <Link to="/operacoes" className="text-[13px] font-semibold whitespace-nowrap" style={{ color: 'var(--ac-texto)' }}>{travadas ? `${travadas} travada${travadas > 1 ? 's' : ''} · ` : ''}Abrir o quadro</Link>
      </div>
      <ol className="grid grid-cols-3 lg:grid-cols-6 gap-y-5">
        {fases.map((f, i) => (
          <li key={f.id} className="relative flex flex-col items-center text-center px-1">
            {i > 0 && <span aria-hidden className={`absolute top-[21px] right-1/2 w-full h-[2px] ${i === 3 ? 'hidden lg:block' : ''}`} style={{ background: 'var(--linha)' }} />}
            <span className="relative z-10 w-11 h-11 rounded-full grid place-items-center text-[17px] font-bold tabular-nums border-2" style={f.n ? { background: 'var(--ac)', borderColor: 'var(--ac)', color: '#fff' } : { background: '#fff', borderColor: 'var(--linha)', color: '#8a92a3' }}>{f.n}</span>
            <span className="text-[13px] mt-2 leading-tight" style={{ color: f.n ? 'var(--tinta)' : 'var(--mudo)', fontWeight: f.n ? 600 : 400 }}>{f.rotulo}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}

const Caminhao = () => (
  <svg width="30" height="20" viewBox="0 0 30 20" aria-hidden>
    <rect x="0" y="1" width="18.5" height="12.5" rx="1.8" fill="currentColor" />
    <path d="M20 4.5h4.6c.6 0 1.100.3 1.400.8L29.300 9.200c.2.300.3.600.3 1v3.300H20z" fill="currentColor" />
    <path d="M22.300 6.300h2.200l2 2.900h-4.200z" fill="#fff" opacity=".85" />
    <circle cx="6" cy="15.500" r="3" fill="currentColor" stroke="#fff" strokeWidth="1.500" />
    <circle cx="24" cy="15.500" r="3" fill="currentColor" stroke="#fff" strokeWidth="1.500" />
  </svg>
)

/** Cada viagem é uma linha da coleta à entrega, com o caminhão no ponto em que ele está. */
export function Viagens({ viagens, carregando, onAbrir }: { viagens: CargaMapa[]; carregando: boolean; onAbrir: (id: string) => void }) {
  if (!viagens.length && carregando) return <div role="status" className="flex-1 grid place-items-center px-6 py-14 text-[14px]" style={{ color: 'var(--mudo)' }}>Carregando as viagens…</div>
  if (!viagens.length) return (
    <div className="flex-1 grid place-items-center text-center px-6 py-14">
      <div>
        <div className="text-[15px] font-semibold" style={{ color: 'var(--tinta)' }}>Nenhum caminhão na rua agora</div>
        <div className="text-[13px] mt-1" style={{ color: 'var(--mudo)' }}>Quando uma carga é liberada para coletar, a viagem aparece aqui.</div>
      </div>
    </div>
  )
  return (
    <ul className="flex-1">
      {viagens.map((c) => {
        const pct = progresso(c), chega = previsaoChegada(c), entregue = c.status === 'entregue', rodando = ['em_transito', 'em_viagem'].includes(c.status)
        const onde = entregue ? 100 : rodando ? Math.max(8, Math.min(92, pct ?? 50)) : 0
        const cor = c.sinal === 'alerta' || c.sinal === 'atencao' ? COR_SINAL[c.sinal] : 'var(--ac)'
        const detalhe = c.sinal === 'alerta' ? `Sem sinal ${c.ultima ? haQuanto(c.ultima.em) : ''}`.trim() : entregue ? 'Entregue' : rodando ? (chega === 'chegando' ? 'Chegando' : chega ? `Chegada ${chega.replace('~', '')}` : 'Na estrada, sem posição') : STATUS_OPERACAO_LABEL[c.status] ?? c.status
        return (
          <li key={c.id} className="border-t" style={LINHA}>
            <button type="button" onClick={() => onAbrir(c.id)} className="w-full text-left px-5 py-4 hover:bg-[#fafbfc]">
              <span className="flex items-baseline justify-between gap-3">
                <span className="text-[14px] font-semibold truncate" style={{ color: 'var(--tinta)' }}>{c.motorista ?? 'Sem motorista'}<span className="font-normal" style={{ color: 'var(--mudo)' }}>{c.cliente ? ` · ${c.cliente}` : ''}</span></span>
                <span className="text-[13px] font-semibold whitespace-nowrap" style={{ color: c.sinal === 'alerta' ? '#b42318' : 'var(--tinta)' }}>{detalhe}</span>
              </span>
              <span className="block relative h-[30px] mt-2 mx-[15px]" aria-hidden>
                <span className="absolute inset-x-0 top-[21px] h-[4px] rounded-full" style={{ background: 'var(--linha)' }} />
                <span className="absolute left-0 top-[21px] h-[4px] rounded-full" style={{ width: `${onde}%`, background: cor }} />
                <span className="absolute top-0 -translate-x-1/2" style={{ left: `${onde}%`, color: cor }}><Caminhao /></span>
              </span>
              <span className="flex justify-between gap-3 text-[13px]" style={{ color: 'var(--mudo)' }}><span className="truncate">{c.origem}</span><span className="truncate text-right">{c.destino}</span></span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

/** Coletas e entregas de hoje em diante, na ordem do relógio. */
export function Agenda({ cargas }: { cargas: CargaDia[] | null }) {
  const agora = Date.now(), itens = agendaCargas(cargas ?? [], agora), dias = [...new Set(itens.map((i) => diaAgenda(i.em, agora)))]
  return (
    <>
      <h2 className="text-[16px] font-bold px-5 pt-4 pb-1" style={{ color: 'var(--tinta)' }}>Coletas e entregas</h2>
      {!itens.length && <div className="text-[13px] px-5 py-6" style={{ color: 'var(--mudo)' }}>{cargas ? 'Nada marcado para os próximos 3 dias.' : 'Carregando a agenda…'}</div>}
      <div className="flex-1 min-h-0 overflow-y-auto pb-3">
        {dias.map((d) => (
          <section key={d}>
            <h3 className="px-5 pt-3 pb-1 text-[13px] font-semibold first-letter:uppercase" style={{ color: d === 'Atrasadas' ? '#b42318' : 'var(--mudo)' }}>{d}</h3>
            {itens.filter((i) => diaAgenda(i.em, agora) === d).map((i) => (
              <Link key={i.id + i.tipo} to={`/operacoes?op=${i.id}`} className="flex items-center gap-3 px-5 py-2 hover:bg-[#fafbfc]">
                <span className="w-[46px] text-[14px] font-semibold tabular-nums" style={{ color: i.atrasada ? '#b42318' : 'var(--tinta)' }}>{d === 'Atrasadas' ? new Date(i.em).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : new Date(i.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] truncate" style={{ color: 'var(--tinta)' }}>{i.cliente}</span>
                  <span className="block text-[13px] truncate" style={{ color: 'var(--mudo)' }}>{i.tipo === 'coleta' ? 'Coleta em' : 'Entrega em'} {i.cidade}</span>
                </span>
              </Link>
            ))}
          </section>
        ))}
      </div>
    </>
  )
}
