/** Número do serviço (S-0412) antes do nome, igual em todas as listas do Financeiro. Lançamento sem operação não mostra nada. */
export default function NumeroOp({ id, numeroDe }: { id: string | null | undefined; numeroDe: (id: string) => string }) {
  if (!id) return null
  return <span className="font-mono text-[11px] font-extrabold mr-1.5" style={{ color: 'var(--rbr-navy)' }}>{numeroDe(id)}</span>
}
