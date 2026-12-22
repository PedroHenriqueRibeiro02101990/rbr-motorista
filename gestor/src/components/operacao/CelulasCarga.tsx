import { avisoColeta, type Situacao } from '../../lib/situacaoCarga'

// Pedaços que se repetem nas listas de Operações e Fiscal e nos cartões do Quadro.
const COR_FALTA: Record<Situacao['tom'], string> = { perigo: '#b42318', agir: 'var(--ac-texto)', andando: 'var(--mudo)', fim: 'var(--mudo)' }

/** Onde a carga está e, embaixo, a única coisa que falta para ela andar. */
export function CelulaSituacao({ s }: { s: Situacao | null }) {
  if (!s) return null
  return (
    <span className="min-w-0 block">
      <span className="flex items-center gap-1.5 text-[13px] font-semibold" style={{ color: 'var(--tinta)' }}>
        <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: s.cor }} aria-hidden />{s.onde}
      </span>
      {s.falta && <span className={`block text-[12px] leading-snug ${s.tom === 'agir' || s.tom === 'perigo' ? 'font-semibold' : ''}`} style={{ color: COR_FALTA[s.tom] }}>{s.falta}</span>}
    </span>
  )
}

export function CelulaColeta({ data, jaColetou }: { data: string | null | undefined; jaColetou: boolean }) {
  if (!data) return <span className="text-[13px]" style={{ color: 'var(--mudo)' }}>sem data</span>
  const a = avisoColeta(data, jaColetou, Date.now())
  return (
    <span className="block text-[13px]" style={{ color: 'var(--tinta)' }}>
      {new Date(data).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })}
      <span style={{ color: 'var(--mudo)' }}> {new Date(data).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
      {a && <span className="block text-[12px] font-semibold" style={{ color: a === 'atrasada' ? '#b42318' : '#8a5a00' }}>{a === 'atrasada' ? 'Coleta atrasada' : 'Menos de 24 h'}</span>}
    </span>
  )
}

/** Os quatro documentos da saída, com nome: verde saiu, cinza falta, vermelho deu erro. */
export function DocsSaida({ faltam, erros }: { faltam: string[]; erros: string[] }) {
  return (
    <span className="flex gap-1 flex-wrap">
      {[['CT-e', 'CT-e'], ['Vale-pedágio', 'Pedágio'], ['CIOT', 'CIOT'], ['MDF-e', 'MDF-e']].map(([nome, curto]) => {
        const st = erros.includes(nome) ? 'erro' : faltam.includes(nome) ? 'falta' : 'ok'
        return <span key={nome} title={`${nome}: ${st === 'ok' ? 'emitido' : st === 'erro' ? 'com erro' : 'falta emitir'}`} className="text-[11px] font-semibold rounded-md px-1.5 py-0.5 whitespace-nowrap" style={st === 'ok' ? { background: '#e3f3ea', color: '#1a6b3c' } : st === 'erro' ? { background: '#fbe3e1', color: '#b42318' } : { background: '#f0f2f5', color: 'var(--mudo)' }}>{st === 'ok' ? '✓ ' : st === 'erro' ? '✕ ' : ''}{curto}</span>
      })}
    </span>
  )
}
