import { Link } from 'react-router-dom'

// Configurações (engrenagem do topo, só gestor), como no protótipo aprovado de 19/12.
const ITENS = [
  { icone: '🎯', titulo: 'Controle da Prospecção', desc: 'Quem pega o quê, limites e reservas', to: '/prospeccao?aba=controle' },
  { icone: '🤖', titulo: 'Robôs', desc: 'Garimpo diário e importações', to: '/central' },
  { icone: '📡', titulo: 'Radar', desc: 'Lista de empresas da Receita', to: '/radar' },
]

export default function Configuracoes() {
  return (
    <div className="flex flex-col gap-1">
      <h2 className="text-[15px] font-bold mx-0.5 mt-1 mb-1.5" style={{ color: '#1E2761' }}>Configurações · só Pedro</h2>
      <div className="bg-white rounded-[14px] border px-3" style={{ borderColor: '#e3e6f0', boxShadow: '0 1px 3px rgba(18,23,61,.08)' }}>
        {ITENS.map((i, k) => (
          <Link key={i.to} to={i.to} className="flex items-center gap-2.5 py-2.5" style={{ borderTop: k ? '1px solid #e3e6f0' : undefined }}>
            <span className="w-[38px] h-[38px] rounded-full grid place-items-center flex-shrink-0" style={{ background: '#1E2761' }}>{i.icone}</span>
            <span className="flex-1 min-w-0">
              <b className="block text-[14px]">{i.titulo}</b>
              <small className="block" style={{ color: '#6b7090' }}>{i.desc}</small>
            </span>
            <span style={{ color: '#6b7090' }}>›</span>
          </Link>
        ))}
      </div>
    </div>
  )
}
