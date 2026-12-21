import { useState } from 'react'
import CartaoRepom, { type PropsBloco } from '../components/operacao/CartaoRepom'
import { FaixaFixa } from '../components/operacao/CartaoCiot'
import { ENTRADAS_VAZIAS, type EntradasManuais, type Falta, type RegistroRepom } from '../lib/repomEmissao'

// /demo-repom: o mesmo CartaoRepom com dados FICTÍCIOS, sem login e sem nenhuma chamada (nem função, nem Supabase, nem Repom).
// Só existe no preview (VITE_DEMO_CIOT=true no build); em produção a rota não é montada.

type Tela = 'desligada' | 'pronto' | 'emitido' | 'erro'
const TELAS: { id: Tela; rotulo: string }[] = [
  { id: 'desligada', rotulo: '1. Hoje (integração desligada)' },
  { id: 'pronto', rotulo: '2. Ligada, pronto para emitir' },
  { id: 'emitido', rotulo: '3. Emitido' },
  { id: 'erro', rotulo: '4. Erro da Repom' },
]
const FALTAS: Falta[] = [{ id: 'rota', texto: 'Roteiro e percurso na Repom.', onde: 'manual' }]
const REG_CIOT: RegistroRepom = { estado: 'emitido', ciot: '123456789012', valor: 6100, confirmado_por: 'Pedro (demonstração)', emTeste: false }
const REG_VPO: RegistroRepom = { estado: 'emitido', idvpo: '987654321', valor: 320.5, confirmado_por: 'Pedro (demonstração)' }

export default function DemoRepom() {
  const [tela, setTela] = useState<Tela>('desligada')
  const [manual, setManual] = useState<EntradasManuais>(ENTRADAS_VAZIAS)
  const [info, setInfo] = useState<Record<string, string | null>>({})
  const [cancelados, setCancelados] = useState<Record<string, boolean>>({})
  const completo = manual.roteiro.trim() !== '' && manual.percurso.trim() !== '' && manual.filial.trim() !== '' && manual.tipoCargaAntt.trim() !== ''
  const completoVale = !!(manual.valeRoteiro && manual.valePercurso)

  function bloco(tipo: 'ciot' | 'vpo'): PropsBloco {
    const desligada = tela === 'desligada'
    const registro: RegistroRepom | null =
      cancelados[tipo] ? { ...(tipo === 'ciot' ? REG_CIOT : REG_VPO), estado: 'cancelado' }
      : tela === 'emitido' ? (tipo === 'ciot' ? REG_CIOT : REG_VPO)
      : tela === 'erro' && tipo === 'vpo' ? { estado: 'erro', erro: 'A Repom recusou: roteiro não cadastrado para a conta 9501.' }
      : null
    const faltas = tipo === 'ciot' ? (completo ? [] : FALTAS) : (completoVale ? [] : FALTAS)
    return {
      tipo, registro, faltas: tela === 'pronto' || tela === 'desligada' ? faltas : [], valor: tipo === 'ciot' ? 6100 : 320.5, maximo: 3000,
      ocupado: null, erro: null, info: info[tipo] ?? null,
      onPrevia: async () => {
        if (desligada) { setInfo((i) => ({ ...i, [tipo]: null })); return null }
        return { hash: 'demo', previa: { valor: tipo === 'ciot' ? 6100 : 320.5, motorista: 'João da Silva', placa: 'ABC1D23', carreta: 'DEF4G56', rota: 'São Paulo/SP → Rio de Janeiro/RJ', eixos: 6 } }
      },
      onEmitir: async () => { setTela('emitido'); setCancelados({}); return true },
      onConsultar: () => setInfo((i) => ({ ...i, [tipo]: 'Consultado agora (demonstração: nada foi enviado).' })),
      onCancelar: async () => { setCancelados((c) => ({ ...c, [tipo]: true })); return true },
    }
  }
  const ciot = bloco('ciot')
  const vpo = bloco('vpo')
  if (tela === 'desligada') {
    ciot.erro = completo ? 'A integração com a Repom está desligada (trava de segurança). Nada foi enviado. Emita pelo portal da Repom ou peça ao Pedro para liberar.' : null
    vpo.erro = null
  }
  return (
    <div className="min-h-dvh pt-9 pb-10" style={{ background: 'var(--rbr-bg, #f5f6fa)' }}>
      <FaixaFixa texto="DEMONSTRAÇÃO: dados fictícios, nada é enviado à Repom" />
      <div className="max-w-5xl mx-auto px-4 flex flex-col gap-3">
        <div>
          <h1 className="text-lg font-bold text-[color:var(--rbr-navy-dark)] m-0">Emitir CIOT e vale-pedágio pela Repom (demonstração)</h1>
          <p className="text-xs text-[color:var(--rbr-muted)] mt-1 mb-0">Mesmo cartão da etapa CIOT da operação. Preencha os campos de roteiro e filial para liberar o botão.</p>
        </div>
        <div className="flex gap-1.5 flex-wrap">
          {TELAS.map((t) => (
            <button key={t.id} type="button" onClick={() => { setTela(t.id); setCancelados({}); setInfo({}) }} className="text-xs font-bold px-3.5 py-2 rounded-full border" style={tela === t.id ? { background: 'var(--rbr-navy)', color: '#fff', borderColor: 'var(--rbr-navy)' } : { borderColor: 'var(--rbr-border)', background: '#fff' }}>
              {t.rotulo}
            </button>
          ))}
        </div>
        <CartaoRepom desligada={tela === 'desligada'} ambiente="prd" manual={manual} onManual={setManual} ciot={ciot} vpo={vpo} />
      </div>
    </div>
  )
}
