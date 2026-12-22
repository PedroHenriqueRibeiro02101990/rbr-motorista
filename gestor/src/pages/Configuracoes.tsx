import { Link } from 'react-router-dom'

// Configurações (engrenagem do topo, só gestor), como no protótipo aprovado de 19/12.
const ITENS = [
  { icone: '🎯', titulo: 'Prospecção · Controle', desc: 'Radar, robôs, respostas, textos e ajustes numa tela só', to: '/controle' },
]

export default function Configuracoes() {
  return (
    <div className="flex flex-col gap-1">
      <h2 className="text-[15px] font-bold mx-0.5 mt-1 mb-1.5" style={{ color: 'var(--tinta)' }}>Configurações · só Pedro</h2>
      <div className="bg-white rounded-[14px] border px-3" style={{ borderColor: 'var(--linha)' }}>
        {ITENS.map((i, k) => (
          <Link key={i.to} to={i.to} className="flex items-center gap-2.5 py-2.5" style={{ borderTop: k ? '1px solid var(--linha)' : undefined }}>
            <span className="w-[38px] h-[38px] rounded-full grid place-items-center flex-shrink-0" style={{ background: '#f0f2f5' }}>{i.icone}</span>
            <span className="flex-1 min-w-0">
              <b className="block text-[14px]">{i.titulo}</b>
              <small className="block" style={{ color: 'var(--mudo)' }}>{i.desc}</small>
            </span>
            <span style={{ color: 'var(--mudo)' }}>›</span>
          </Link>
        ))}
      </div>
    </div>
  )
}
