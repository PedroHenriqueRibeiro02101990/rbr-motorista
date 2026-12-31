import type { AvisoManual, DocRepom, Situacao } from '../../lib/repomManualApi'

// Os dois caminhos para CIOT e vale-pedágio, sempre à vista: "Emitir pela API" e "Fazer manual". Só apresenta; o estado vem de lib/repomManualApi.ts.
const NOME = { ciot: 'CIOT', vpo: 'vale-pedágio' } as const

export function EscolhaCaminho({ doc, modo, onModo, sit, apiDesligada }: { doc: DocRepom; modo: 'api' | 'manual'; onModo: (m: 'api' | 'manual') => void; sit: Situacao; apiDesligada: boolean }) {
  return (
    <div style={{ marginTop: 12 }} data-escolha={doc}>
      {sit.divergente && <div className="res bad" role="alert" data-alerta="dois-documentos" style={{ marginBottom: 10 }}>{sit.divergente}</div>}
      <div className="acts" role="tablist" aria-label={`Como lançar o ${NOME[doc]}`} style={{ marginBottom: 10 }}>
        <button type="button" role="tab" aria-selected={modo === 'api'} className={`btn ${modo === 'api' ? 'p' : ''}`} data-caminho="api" onClick={() => onModo('api')}>Emitir pela API{apiDesligada && !sit.manual ? ' (desligada)' : ''}</button>
        <button type="button" role="tab" aria-selected={modo === 'manual'} className={`btn ${modo === 'manual' ? 'p' : ''}`} data-caminho="manual" onClick={() => onModo('manual')}>Fazer manual</button>
      </div>
      <div className="prazo" style={{ marginBottom: 10 }}>Os dois caminhos ficam sempre aqui. Se a API falhar, é só lançar à mão. {sit.manual ? sit.motivoApi : 'Depois de lançar à mão, a API não emite de novo para esta carga.'}</div>
      {modo === 'api' && sit.manual && <div className="res" data-bloqueio="api">{sit.motivoApi}</div>}
    </div>
  )
}

export function CaixaAvisoManual({ aviso, conferi, onConferi }: { aviso: AvisoManual; conferi: boolean; onConferi: (v: boolean) => void }) {
  return (
    <div className="rounded-lg px-3 py-2 text-xs flex flex-col gap-1.5" style={{ background: '#FDF1DC', color: '#8A5A00', marginTop: 8 }} role="alert" data-aviso="manual">
      <b>{aviso.titulo}</b>
      <span>{aviso.texto}</span>
      {aviso.exigeConfirmar && <label className="flex gap-2 items-center font-bold"><input type="checkbox" checked={conferi} onChange={(e) => onConferi(e.target.checked)} /> Conferi no portal da Repom e quero lançar à mão</label>}
    </div>
  )
}
