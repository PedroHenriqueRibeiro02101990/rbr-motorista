import { useMemo, useState } from 'react'
import PainelRepom, { type PropsBloco } from '../components/operacao/CartaoRepom'
import { EscolhaCaminho, CaixaAvisoManual } from '../components/operacao/EscolhaCaminho'
import PagamentoRepom from '../components/repom/PagamentoRepom'
import { ConfirmaComNome } from '../components/repom/PartesRepom'
import { CSS as FV3_CSS } from '../components/operacao/FiscalV3Painel'
import { etapasPagamento } from '../lib/repomPagamento'
import { avisoSaldo, situacaoDocumento } from '../lib/repomManualApi'
import type { RegistroRepom, ResolvidoRepom } from '../lib/repomEmissao'
import type { DadosDemo } from '../lib/modoDemonstracao'

// /demo-repom-caminhos: "Emitir pela API" e "Fazer manual" sempre à vista, aviso contra documento em dobro e aviso de saldo.
// Dados FICTÍCIOS, sem login e sem nenhuma chamada. Só existe no preview (VITE_DEMO_CIOT=true no build).
type Cenario = 'hoje' | 'api' | 'pendente' | 'manual' | 'divergente' | 'saldo' | 'pagamento'
const CENARIOS: { id: Cenario; rotulo: string }[] = [
  { id: 'hoje', rotulo: '1. API desligada (hoje)' }, { id: 'api', rotulo: '2. API ligada' }, { id: 'pendente', rotulo: '3. API enviou e não respondeu' },
  { id: 'manual', rotulo: '4. Já lançado à mão' }, { id: 'divergente', rotulo: '5. Retorno tardio diferente' }, { id: 'saldo', rotulo: '6. Aviso de saldo' }, { id: 'pagamento', rotulo: '7. Pagamento com CIOT à mão' },
]
const DADOS: DadosDemo = {
  contratante: { nome: 'RBR Cargo', cnpj: '69.115.969/0001-04' }, titular: { nome: 'Transportador de teste', documento: '123.456.789-09', rntrc: '56802388', pix: null },
  motorista: { nome: 'João da Silva', cpf: '123.456.789-09', cnh: '00000000000' }, veiculos: [{ placa: 'ABC1D23', eixos: 3, cavalo: true }, { placa: 'DEF4G56', eixos: 3, cavalo: false }],
  rota: { origem: 'São Paulo/SP', destino: 'Campinas/SP', distanciaKm: 100, ibgeOrigem: '3550308', ibgeDestino: '3509502' }, carga: { ncm: '3923', pesoKg: 1000 },
  frete: { total: 2800, adiantamento: 1000 }, datas: { inicio: '2026-12-22', fim: '2026-12-23' }, numeroOperacao: null, vpo: { idvpo: null, valor: null },
}
const RESOLVIDO: ResolvidoRepom = { vale: { roteiro: 148993, percurso: 4 }, frete: { roteiro: 148993, percurso: 4, filial: '1' } }
const ENVIADO: RegistroRepom = { estado: 'enviado', valor: 2800, confirmado_por: 'Pedro', confirmado_em: '2026-12-30T14:00:00Z' }
const EMITIDO_API: RegistroRepom = { estado: 'emitido', ciot: '999999999999', valor: 2800, confirmado_por: 'Pedro', confirmado_em: '2026-12-30T14:00:00Z' }

export default function DemoRepomCaminhos() {
  const q = new URLSearchParams(window.location.search)
  const [cen, setCen] = useState<Cenario>((q.get('cenario') as Cenario) ?? 'hoje')
  const [escolha, setEscolha] = useState<'api' | 'manual' | null>((q.get('modo') as 'api' | 'manual' | null) ?? null)
  const [conferi, setConferi] = useState(false)
  const desligada = cen === 'hoje'
  const registro = cen === 'pendente' ? ENVIADO : cen === 'divergente' ? EMITIDO_API : null
  const esteira = cen === 'manual' ? { ciot: '123456789012', ciot_status: 'emitido' } : cen === 'divergente' ? { ciot: '111111111111', ciot_status: 'emitido' } : null
  const sit = situacaoDocumento('ciot', esteira, registro)
  const modo = escolha ?? (sit.manual || desligada ? 'manual' : 'api')
  const bloco: PropsBloco = { tipo: 'ciot', registro, faltas: [], valor: 2800, maximo: 3000, ocupado: null, erro: null, info: null, onPrevia: async () => null, onEmitir: async () => true, onConsultar: () => undefined, onCancelar: async () => true }
  const vale: PropsBloco = { ...bloco, tipo: 'vpo', registro: null, valor: 120.84 }
  const etapas = useMemo(() => etapasPagamento({ contrato: null, adiantamento: null, quitacao: null, saldoPago: null, frete: 2800, valorAdiantamento: 1000, entregue: true, contratoManual: { ciot: '1234 5678 9012' } }), [])
  return (
    <div className="min-h-dvh pt-6 pb-10 fv3" style={{ background: 'var(--rbr-canvas)' }}>
      <style>{FV3_CSS}</style>
      <div className="max-w-3xl mx-auto px-4 flex flex-col gap-3">
        <div className="flex gap-1.5 flex-wrap">{CENARIOS.map((c) => <button key={c.id} type="button" onClick={() => { setCen(c.id); setEscolha(null); setConferi(false) }} className="text-xs font-bold px-3 py-1.5 rounded-full border" style={cen === c.id ? { background: 'var(--rbr-navy)', color: '#fff' } : { background: '#fff' }}>{c.rotulo}</button>)}</div>
        {cen === 'saldo' && (
          <ConfirmaComNome titulo="Confirmar emissão do CIOT" linhas={[['Valor', 'R$ 2.800,00'], ['Motorista', 'João da Silva'], ['Placa(s)', 'ABC1D23 + DEF4G56'], ['Rota', 'São Paulo/SP → Campinas/SP']]} aviso="Isto gera um documento real na Repom e movimenta saldo. Digite seu nome para confirmar."
            saldo={avisoSaldo('9520', 1000)} botao="Confirmar e emitir" ocupado={false} erro={null} onConfirmar={() => undefined} onFechar={() => undefined} />
        )}
        {cen === 'pagamento' && <PagamentoRepom cabecalho={{ carga: 'S-0412', motorista: 'João da Silva', frete: 2800 }} etapas={etapas} desligada documentos={[]} pesoSugerido={24500} historico={[]} ocupado={false} erro={null} info={null} onAcao={async () => true} onConsultar={() => undefined} />}
        {cen !== 'saldo' && cen !== 'pagamento' && (
          <section className="view" style={{ display: 'block' }}>
            <div className="head"><h2>3. CIOT</h2><span className="tag w">{sit.manual ? 'LANÇADO À MÃO' : 'A EMITIR'}</span></div>
            <EscolhaCaminho doc="ciot" modo={modo} onModo={setEscolha} sit={sit} apiDesligada={desligada} />
            {modo === 'api' && !sit.manual && <PainelRepom so="ciot" dados={DADOS} desligada={desligada} ambiente="prd" resolvido={RESOLVIDO} ciot={bloco} vpo={vale} />}
            {modo === 'manual' && (
              <div className="panel" style={{ display: 'block' }}>
                <h3>Lançar o CIOT à mão</h3>
                {sit.aviso && <CaixaAvisoManual aviso={sit.aviso} conferi={conferi} onConferi={setConferi} />}
                <div className="prazo" style={{ marginTop: 8 }}>{sit.manual ? 'CIOT 1234 5678 9012 lançado à mão.' : 'Número do CIOT (12 dígitos), valor do frete e adiantamento — o formulário de sempre.'}</div>
                <button className="btn p" type="button" disabled={!!sit.aviso?.exigeConfirmar && !conferi} style={{ marginTop: 8 }}>Salvar lançamento</button>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  )
}
