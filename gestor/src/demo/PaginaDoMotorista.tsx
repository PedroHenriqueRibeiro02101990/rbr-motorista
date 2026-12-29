import { type ReactNode, useState } from 'react'
import { createPortal } from 'react-dom'
import { avisarMudanca } from '../lib/aoVivo'

// Só na prévia: abre a página que o motorista recebe ao lado do TMS, para testar os toques e ver o TMS andar.
export default function PaginaDoMotorista({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  const [aberto, setAberto] = useState(false)
  const fechar = () => { setAberto(false); avisarMudanca() }
  return (
    <>
      <button type="button" onClick={() => setAberto(true)} className="text-[13px] font-semibold underline min-h-8" style={{ color: 'var(--ac-texto)' }}>{rotulo}</button>
      {aberto && createPortal(
        <div className="fixed inset-0 z-[90] flex justify-center" style={{ background: 'rgba(31,36,48,.45)' }} onClick={(e) => e.target === e.currentTarget && fechar()}>
          <div className="w-full max-w-[420px] h-full overflow-y-auto bg-white relative" style={{ transform: 'translateZ(0)' }}>
            <button type="button" onClick={fechar} className="sticky top-0 z-10 w-full text-[13px] font-semibold py-2.5 border-b bg-white" style={{ borderColor: 'var(--linha)', color: 'var(--ac-texto)' }}>Voltar para o TMS</button>
            {children}
          </div>
        </div>, document.body)}
    </>
  )
}
