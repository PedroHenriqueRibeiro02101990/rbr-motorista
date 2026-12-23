import { Link } from 'react-router-dom'
import { explicarErroFiscal, QUEM_ROTULO } from '../../lib/erroFiscal'

// Mostra, no lugar da mensagem crua da SEFAZ/Focus, o que aconteceu, como resolver e quem resolve. A mensagem original fica sempre disponível.
// Só apresentação: não muda nenhuma regra de emissão. Catálogo em lib/erroFiscal.ts.
export default function ErroFiscalExplicado({ mensagem, operacaoId, rotuloDoc, tom = 'erro', compacto = false }: {
  mensagem: string | null | undefined
  operacaoId?: string | null
  /** Ex.: "CT-e", "MDF-e". */
  rotuloDoc?: string
  tom?: 'erro' | 'aviso'
  compacto?: boolean
}) {
  const e = explicarErroFiscal(mensagem, { operacaoId })
  if (!e) return null
  const cor = tom === 'aviso' ? 'var(--rbr-navy-dark)' : '#7d1a12'
  const fundo = tom === 'aviso' ? 'var(--rbr-warning-bg)' : '#fff7f6'
  return (
    <div className="rounded-xl border px-3.5 py-3 flex flex-col gap-2 text-[13px]" style={{ background: fundo, borderColor: '#f2c4c0', color: cor }} role="alert">
      <div className="font-extrabold text-[14px]">{rotuloDoc ? `${rotuloDoc}: ` : ''}{e.titulo}</div>
      <div><b>O que aconteceu:</b> {e.aconteceu}</div>
      {!compacto && (
        <div>
          <b>Como resolver:</b>
          <ol className="pl-5 mt-1 flex flex-col gap-0.5" style={{ listStyleType: 'decimal' }}>{e.resolver.map((p) => <li key={p}>{p}</li>)}</ol>
        </div>
      )}
      <div className="flex items-center gap-3 flex-wrap text-[12px]">
        <span className="font-bold">{QUEM_ROTULO[e.quem]}</span>
        <span style={{ color: 'var(--rbr-muted)' }}>{e.podeTentarDeNovo ? 'Pode tentar de novo.' : 'Corrija antes de tentar de novo.'}</span>
        {e.destino && <Link to={e.destino.para} className="underline font-bold">{e.destino.rotulo} →</Link>}
      </div>
      {mensagem && (
        <details className="text-[11.5px]" style={{ color: 'var(--rbr-muted)' }}>
          <summary className="cursor-pointer">Ver a mensagem original</summary>
          <div className="mt-1 break-words">{mensagem}</div>
        </details>
      )}
    </div>
  )
}
