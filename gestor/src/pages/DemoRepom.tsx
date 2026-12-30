import { useState } from 'react'
import PainelRepom, { type PropsBloco } from '../components/operacao/CartaoRepom'
import type { Falta, RegistroRepom, ResolvidoRepom } from '../lib/repomEmissao'
import type { DadosDemo } from '../lib/modoDemonstracao'

// /demo-repom: a mesma tela da etapa CIOT/VPO da operação (PainelRepom), no desenho da demonstração da efrete, com dados FICTÍCIOS,
// sem login e sem nenhuma chamada (nem função, nem Supabase, nem Repom). Só existe no preview (VITE_DEMO_CIOT=true no build).

type Tela = 'desligada' | 'pronto' | 'emitido' | 'erro'
const TELAS: { id: Tela; rotulo: string }[] = [
  { id: 'desligada', rotulo: '1. Hoje (integração desligada)' },
  { id: 'pronto', rotulo: '2. Ligada, pronto para emitir' },
  { id: 'emitido', rotulo: '3. Emitido' },
  { id: 'erro', rotulo: '4. Erro da Repom' },
]
const DADOS: DadosDemo = {
  contratante: { nome: 'RBR Cargo', cnpj: '69.115.969/0001-04' },
  titular: { nome: 'Transportador de teste', documento: '123.456.789-09', rntrc: '56802388', pix: null },
  motorista: { nome: 'João da Silva', cpf: '123.456.789-09', cnh: '00000000000' },
  veiculos: [{ placa: 'ABC1D23', eixos: 3, cavalo: true }, { placa: 'DEF4G56', eixos: 3, cavalo: false }],
  rota: { origem: 'São Paulo/SP', destino: 'Campinas/SP', distanciaKm: 100, ibgeOrigem: '3550308', ibgeDestino: '3509502' },
  carga: { ncm: '3923', pesoKg: 1000 },
  frete: { total: 2800, adiantamento: 1000 },
  datas: { inicio: '2026-12-22', fim: '2026-12-23' },
  numeroOperacao: null,
  vpo: { idvpo: null, valor: null },
}
const FALTA_FILIAL: Falta[] = [{ id: 'rota', texto: 'Falta o código da filial da RBR na Repom (segredo REPOM_FRETE_FILIAL no Vault).', como: 'Pedro grava o código da filial no Vault uma vez; depois é automático.', onde: 'repom' }]
const REG_CIOT: RegistroRepom = { estado: 'emitido', ciot: '123456789012', valor: 2800, confirmado_por: 'Pedro (demonstração)', confirmado_em: new Date(Date.now() - 3 * 3_600_000).toISOString() }
const REG_VPO: RegistroRepom = { estado: 'emitido', idvpo: '987654321', valor: 120.84, confirmado_por: 'Pedro (demonstração)', confirmado_em: new Date(Date.now() - 3 * 3_600_000).toISOString() }

export default function DemoRepom() {
  const [tela, setTela] = useState<Tela>('desligada')
  const [info, setInfo] = useState<Record<string, string | null>>({})
  const [canc, setCanc] = useState<Record<string, boolean>>({})
  const [erroDeslig, setErroDeslig] = useState<Record<string, string | null>>({})
  const filialFalta = tela === 'desligada'
  const resolvido: ResolvidoRepom = { vale: { roteiro: 148993, percurso: 4 }, frete: filialFalta ? { erro: 'Falta o código da filial da RBR na Repom (segredo REPOM_FRETE_FILIAL no Vault).' } : { roteiro: 148993, percurso: 4, filial: '1' } }

  function bloco(tipo: 'ciot' | 'vpo'): PropsBloco {
    const desligada = tela === 'desligada'
    const registro: RegistroRepom | null =
      canc[tipo] ? { ...(tipo === 'ciot' ? REG_CIOT : REG_VPO), estado: 'cancelado' }
      : tela === 'emitido' ? (tipo === 'ciot' ? REG_CIOT : REG_VPO)
      : tela === 'erro' && tipo === 'vpo' ? { estado: 'erro', erro: 'Roteiro não cadastrado para a conta 9501.' }
      : null
    const faltas = tipo === 'ciot' && filialFalta ? FALTA_FILIAL : []
    return {
      tipo, registro, faltas, valor: tipo === 'ciot' ? 2800 : 120.84, maximo: 3000, ocupado: null,
      erro: erroDeslig[tipo] ?? null, info: info[tipo] ?? null,
      onPrevia: async () => {
        if (desligada) { setErroDeslig((e) => ({ ...e, [tipo]: 'A integração com a Repom está desligada (trava de segurança). Nada foi enviado. Emita pelo portal da Repom ou peça ao Pedro para liberar.' })); return null }
        return { hash: 'demo', previa: { valor: tipo === 'ciot' ? 2800 : 120.84, motorista: 'João da Silva', placa: 'ABC1D23', carreta: 'DEF4G56', rota: 'São Paulo/SP → Campinas/SP', eixos: 6 } }
      },
      onEmitir: async () => { setTela('emitido'); setCanc({}); return true },
      onConsultar: () => setInfo((i) => ({ ...i, [tipo]: 'Consultado agora (demonstração: nada foi enviado).' })),
      atalhoPagamento: tipo === 'ciot' ? '#pagamento' : undefined,
      onInterromper: tipo === 'ciot' ? async () => { setCanc((c) => ({ ...c, [tipo]: true })); return true } : undefined,
      onComprovante: tipo === 'ciot' ? () => setInfo((i) => ({ ...i, [tipo]: 'Comprovante baixado (demonstração).' })) : undefined,
      onCancelar: async () => { setCanc((c) => ({ ...c, [tipo]: true })); return true },
      onTag: tipo === 'vpo' ? async () => 'placa ABC1D23: tag ativa e apta (demonstração).' : undefined,
    }
  }
  return (
    <div className="min-h-dvh pt-9 pb-10" style={{ background: 'var(--rbr-bg, #f5f6fa)' }}>
      <div className="max-w-5xl mx-auto px-4 flex flex-col gap-3">
        <div className="flex gap-1.5 flex-wrap">
          {TELAS.map((t) => (
            <button key={t.id} type="button" onClick={() => { setTela(t.id); setCanc({}); setInfo({}); setErroDeslig({}) }} className="text-xs font-bold px-3.5 py-2 rounded-full border" style={tela === t.id ? { background: 'var(--rbr-navy)', color: '#fff', borderColor: 'var(--rbr-navy)' } : { borderColor: 'var(--rbr-border)', background: '#fff' }}>
              {t.rotulo}
            </button>
          ))}
        </div>
        <PainelRepom demo dados={DADOS} desligada={tela === 'desligada'} ambiente="prd" resolvido={resolvido} extra={{ tipoCarga: 'Carga Geral (código 5)', cte: 'série 1 · nº 1234' }} ciot={bloco('ciot')} vpo={bloco('vpo')} />
      </div>
    </div>
  )
}
