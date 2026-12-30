import { useMemo, useState } from 'react'
import PagamentoRepom from '../components/repom/PagamentoRepom'
import SaldoRepom, { type ContaRepom } from '../components/repom/SaldoRepom'
import CadastroRepom, { type ItemCad } from '../components/repom/CadastroRepom'
import { etapasPagamento, type DocQuitacao } from '../lib/repomPagamento'
import type { RegistroRepom } from '../lib/repomEmissao'

// /demo-repom-telas: pagamento, saldo e cadastro na Repom com dados FICTÍCIOS, sem login e sem nenhuma chamada (nem função, nem Supabase, nem Repom).
// Só existe no preview (VITE_DEMO_CIOT=true no build).
type Aba = 'pagamento' | 'saldo' | 'cadastro'
type Fase = 'inicio' | 'adiantado' | 'entregue' | 'quitado' | 'pago' | 'erro'
const FASES: { id: Fase; rotulo: string }[] = [
  { id: 'inicio', rotulo: 'CIOT emitido' }, { id: 'adiantado', rotulo: 'Adiantamento agendado' }, { id: 'entregue', rotulo: 'Entregue, falta quitar' },
  { id: 'quitado', rotulo: 'Quitada, falta o saldo' }, { id: 'pago', rotulo: 'Tudo pago' }, { id: 'erro', rotulo: 'Repom recusou' },
]
const ok = (x: Partial<RegistroRepom> = {}): RegistroRepom => ({ estado: 'emitido', confirmado_por: 'Pedro', ...x })
const DOCS: DocQuitacao[] = [{ numero: '1234', serie: '1', tipo: 'CTE', status: 'Delivered' }]
const AGORA = new Date('2026-12-30T15:00:00Z')

export default function DemoRepomTelas() {
  const q = new URLSearchParams(window.location.search)
  const [aba, setAba] = useState<Aba>((q.get('aba') as Aba) ?? 'pagamento')
  const [fase, setFase] = useState<Fase>((q.get('fase') as Fase) ?? 'entregue')
  const [desligada, setDesligada] = useState(q.get('desligada') !== 'nao')
  const [extras, setExtras] = useState({ nit: '', bairro: '' })
  const etapas = useMemo(() => etapasPagamento({
    contrato: ok({ ciot: '123456789012' }),
    adiantamento: fase === 'inicio' || fase === 'erro' ? (fase === 'erro' ? { estado: 'erro', erro: 'Filial Inválida para o Identificador (760).' } : null) : ok(),
    quitacao: fase === 'quitado' || fase === 'pago' ? ok() : null,
    saldoPago: fase === 'pago' ? ok() : null,
    frete: 2800, valorAdiantamento: 1000, entregue: fase !== 'inicio' && fase !== 'adiantado' && fase !== 'erro',
  }), [fase])
  const contas: ContaRepom[] = [
    { id: '9520', titulo: 'Frete e CIOT', paraQue: 'Paga o frete do motorista e emite o CIOT.', saldo: 12480.5, consultadoEm: '2026-12-30T14:52:00Z' },
    { id: '9501', titulo: 'Vale-pedágio', paraQue: 'Paga o vale-pedágio das cargas.', saldo: null, consultadoEm: null, semApi: 'A API do vale-pedágio não informa o saldo. Veja no portal da Repom antes de comprar vales.' },
  ]
  const itens: ItemCad[] = [
    { id: 'contratado', titulo: 'Contratado (quem recebe o frete)', quem: 'João da Silva · RNTRC 56802388', situacao: 'cadastrado', faltas: [] },
    { id: 'motorista', titulo: 'Motorista', quem: 'João da Silva · CPF ***.456.789-**', situacao: 'nao_cadastrado', faltas: ['Gênero (M ou F).'], extras: [{ id: 'bairro', rotulo: 'Bairro (a Repom pede; o cadastro ainda não guarda)', valor: extras.bairro }] },
    { id: 'veiculo', titulo: 'Veículo', quem: 'ABC1D23 · 3 eixos', situacao: 'bloqueado', motivoBloqueio: 'RNTRC vencido na ANTT', faltas: [] },
  ]
  const mudo = () => undefined
  return (
    <div className="min-h-dvh pt-6 pb-10" style={{ background: 'var(--rbr-canvas)' }}>
      <div className="max-w-5xl mx-auto px-4 flex flex-col gap-3">
        <div className="flex gap-1.5 flex-wrap items-center">
          {(['pagamento', 'saldo', 'cadastro'] as Aba[]).map((a) => <button key={a} type="button" onClick={() => setAba(a)} className="text-xs font-bold px-3.5 py-2 rounded-full border" style={aba === a ? { background: 'var(--ac)', color: '#fff', borderColor: 'var(--ac)' } : { background: '#fff', borderColor: 'var(--linha)' }}>{a === 'pagamento' ? 'Pagamento da carga' : a === 'saldo' ? 'Saldo' : 'Cadastro na Repom'}</button>)}
          <label className="text-xs ml-2"><input type="checkbox" checked={!desligada} onChange={(e) => setDesligada(!e.target.checked)} /> Repom ligada</label>
        </div>
        {aba === 'pagamento' && (
          <>
            <div className="flex gap-1.5 flex-wrap">{FASES.map((f) => <button key={f.id} type="button" onClick={() => setFase(f.id)} className="text-[11px] px-2.5 py-1 rounded-full border" style={fase === f.id ? { background: 'var(--ac-suave)', borderColor: 'var(--ac)' } : { background: '#fff', borderColor: 'var(--linha)' }}>{f.rotulo}</button>)}</div>
            <PagamentoRepom cabecalho={{ carga: 'S-0412', motorista: 'João da Silva', frete: 2800 }} etapas={etapas} desligada={desligada} documentos={DOCS} pesoSugerido={24500} agora={AGORA}
              historico={fase === 'inicio' ? [{ quando: '2026-12-30T13:00:00Z', quem: 'Pedro', texto: 'CIOT emitido' }] : [{ quando: '2026-12-30T14:10:00Z', quem: 'Pedro', texto: 'Adiantamento autorizado para 31/12' }, { quando: '2026-12-30T13:00:00Z', quem: 'Pedro', texto: 'CIOT emitido' }]}
              ocupado={false} erro={null} info={null} onAcao={async () => true} onConsultar={mudo} />
          </>
        )}
        {aba === 'saldo' && <SaldoRepom contas={contas} desligada={desligada} ocupado={null} periodo={{ inicio: '2026-12-01', fim: '2026-12-30' }} onPeriodo={mudo} onAtualizar={mudo} linkPortal="https://www.repom.com.br" />}
        {aba === 'cadastro' && <CadastroRepom titulo="Cadastro na Repom · S-0412" itens={itens} desligada={desligada} ocupado={null} erro={null} info={null} onExtra={(_i, c, v) => setExtras((x) => ({ ...x, [c]: v }))} onAcao={async () => true} onConferir={mudo} />}
      </div>
    </div>
  )
}
