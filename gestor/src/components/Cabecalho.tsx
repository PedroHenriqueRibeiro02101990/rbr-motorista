import type { ReactNode } from 'react'

/** Topo padrão de toda tela do sistema: título, uma linha de apoio e as ações à direita. */
export function Cabecalho({ titulo, sub, children }: { titulo: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-x-4 gap-y-2 flex-wrap">
      <div className="min-w-0">
        <h1 className="text-[20px] leading-tight font-bold" style={{ color: 'var(--tinta)' }}>{titulo}</h1>
        {sub && <div className="text-[13px] mt-0.5" style={{ color: 'var(--mudo)' }}>{sub}</div>}
      </div>
      {children && <div className="flex items-center gap-2 flex-wrap">{children}</div>}
    </div>
  )
}
