import type { LinhaDado, EstadoCaixa } from '../../lib/modoDemonstracao'

// Peças visuais da aba Fiscal da demonstração (esteira, fluxo, tabela "de onde vem"), compartilhadas com a tela da Repom.
export const borda = { borderColor: 'var(--rbr-border, #e5e7eb)' }

// Um quadro por documento, no padrão de cores da esteira: a emitir (claro, pontilhado), emitido (verde com check), cancelado (âmbar), fora (cinza pontilhado).
export const ESTILO_CAIXA: Record<EstadoCaixa, { caixa: React.CSSProperties; titulo: string; texto: string; marca: string }> = {
  fora: { caixa: { border: '1.5px dashed #b6bcc6', background: '#fafbfc' }, titulo: '#8b93a1', texto: '#8b93a1', marca: '' },
  a_emitir: { caixa: { border: '1.5px dashed var(--rbr-navy)', background: '#fff' }, titulo: 'var(--rbr-navy-dark)', texto: 'var(--rbr-muted)', marca: '' },
  processando: { caixa: { border: '2px solid #2563a8', background: '#EEF5FD' }, titulo: 'var(--rbr-navy-dark)', texto: '#2563a8', marca: '… ' },
  emitido: { caixa: { border: '2px solid var(--rbr-positive)', background: '#E8F5EC' }, titulo: 'var(--rbr-navy-dark)', texto: 'var(--rbr-positive)', marca: '✓ ' },
  cancelado: { caixa: { border: '2px solid #C98A1B', background: '#FBF3E4' }, titulo: 'var(--rbr-navy-dark)', texto: '#8A5A00', marca: '' },
}

export function Etiqueta({ children, forte }: { children: string; forte?: boolean }) {
  return (
    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap" style={forte ? { background: 'var(--rbr-navy)', color: '#fff' } : { background: 'var(--rbr-muted-bg)', color: 'var(--rbr-navy)' }}>
      {children}
    </span>
  )
}

export function Fluxo({ destino }: { destino: string }) {
  const passos = ['Dados do sistema', 'Conferência', `Envio ${destino}`, 'Resposta gravada na operação']
  return (
    <div className="flex items-center gap-1.5 flex-wrap" aria-label="Fluxo">
      {passos.map((p, i) => (
        <span key={p} className="flex items-center gap-1.5">
          <Etiqueta forte={i === 0}>{p}</Etiqueta>
          {i < passos.length - 1 && <span aria-hidden className="text-[color:var(--rbr-muted)]">→</span>}
        </span>
      ))}
    </div>
  )
}

export function TabelaDados({ linhas }: { linhas: LinhaDado[] }) {
  return (
    <table className="w-full text-[13px] border-collapse table-auto">
      <thead>
        <tr className="text-left text-[11px] uppercase tracking-wide text-[color:var(--rbr-muted)]">
          <th className="py-1 pr-3 font-bold">Dado enviado</th>
          <th className="py-1 pr-3 font-bold">Valor nesta operação</th>
          <th className="py-1 font-bold text-right whitespace-nowrap hidden md:table-cell">De onde vem</th>
        </tr>
      </thead>
      <tbody>
        {linhas.map((l) => (
          <tr key={l.dado} className="border-t align-top" style={borda}>
            <td className="py-1.5 pr-3 font-semibold md:whitespace-nowrap">{l.dado}</td>
            <td className="py-1.5 pr-3 break-words min-w-0" style={l.valor === 'não informado' ? { color: 'var(--rbr-muted)', fontStyle: 'italic' } : undefined}>{l.valor}<span className="block mt-1 md:hidden"><Etiqueta>{l.origem}</Etiqueta></span></td>
            <td className="py-1.5 text-right whitespace-nowrap hidden md:table-cell"><Etiqueta>{l.origem}</Etiqueta></td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function Cabecalho({ titulo, fluxo, selo = 'Homologação', aviso = true }: { titulo: string; fluxo: string; selo?: string; aviso?: boolean }) {
  return (
    <div className="flex flex-col gap-2 mt-1">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h3 className="m-0 text-[15px] font-extrabold text-[color:var(--rbr-navy-dark)]">{titulo}</h3>
        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full" style={aviso ? { background: '#FDF1DC', color: '#8A5A00' } : { background: '#E8F5EC', color: 'var(--rbr-positive)' }}>{selo}</span>
      </div>
      <Fluxo destino={fluxo} />
    </div>
  )
}

