import { useSearchParams } from 'react-router-dom'
import { Pagina } from './PartesRepom'
import { CadastroDaCarga, PagamentoDaCarga, SaldoDaRepom } from './ContainersRepom'

// Aba "Repom" do Financeiro: pagamento da carga, saldo das contas e cadastro. Emitir, cancelar e reemitir ficam só no Fiscal.
const PARTES = [{ id: 'pagamento', rotulo: 'Pagamento da carga' }, { id: 'saldo', rotulo: 'Saldo' }, { id: 'cadastro', rotulo: 'Cadastro na Repom' }] as const
export default function RepomFinanceiro() {
  const [params, setParams] = useSearchParams()
  const op = params.get('op')
  const parte = (PARTES.some((p) => p.id === params.get('parte')) ? params.get('parte') : op ? 'pagamento' : 'saldo') as (typeof PARTES)[number]['id']
  const ir = (id: string) => { const n = new URLSearchParams(params); n.set('parte', id); setParams(n) }
  return (
    <Pagina>
      <div style={{ display: 'grid', gap: 12 }}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {PARTES.map((p) => <button key={p.id} type="button" className={`btn ${parte === p.id ? 'p' : ''}`} onClick={() => ir(p.id)}>{p.rotulo}</button>)}
        </div>
        {parte === 'saldo' && <SaldoDaRepom />}
        {parte !== 'saldo' && !op && <div className="panel"><p style={{ margin: 0 }}>Abra esta tela pela carga: no Fiscal, o cartão do CIOT tem o botão “Pagar pela Repom”.</p></div>}
        {parte === 'pagamento' && op && <PagamentoDaCarga key={op} operacaoId={op} />}
        {parte === 'cadastro' && op && <CadastroDaCarga key={op} operacaoId={op} />}
      </div>
    </Pagina>
  )
}
