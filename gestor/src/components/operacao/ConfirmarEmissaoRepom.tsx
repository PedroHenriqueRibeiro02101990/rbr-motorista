import { useEffect, useState } from 'react'
import { Aviso, Botao, Modal, inputClass, inputStyle } from '../financeiro/ui'
import { brl } from '../../lib/financeiro'
import { mmss, segundosParaCancelar } from '../../../../supabase/functions/_shared/repomProducao.ts'

// Janela de confirmação ANTES de emitir vale-pedágio ou contrato na Repom (primeira emissão real) e contagem regressiva do cancelamento.
// Mostra operação, placa, TAG, valor e a conta que será debitada. Quem confirma digita o nome (a função exige nome e hora).
// Não chama a Repom: devolve a confirmação para quem emite. Nenhuma nova tentativa automática: só o botão manual.
export interface DadosEmissaoRepom {
  operacao: string
  placa: string
  tag: string | null
  valor: number
  conta: '9501' | '9520'
  emTeste: boolean
  /** Aviso vindo da função (ex.: saldo desconhecido): exige marcar que conferiu o saldo no portal. */
  precisaConfirmarSaldo?: string | null
}
export interface ConfirmacaoEmissao { nome: string; em: string; saldo_desconhecido_ok?: boolean }

export function ConfirmarEmissaoRepom({ d, onConfirmar, onCancelar, ocupado }: { d: DadosEmissaoRepom; onConfirmar: (c: ConfirmacaoEmissao) => void; onCancelar: () => void; ocupado?: boolean }) {
  const [nome, setNome] = useState('')
  const [confSaldo, setConfSaldo] = useState(false)
  const nomeOk = nome.trim().length >= 3
  const saldoOk = !d.precisaConfirmarSaldo || confSaldo
  const linhas: [string, string][] = [
    ['Operação', d.operacao],
    ['Placa', d.placa],
    ['TAG', d.tag ?? 'não informada'],
    ['Valor', brl(d.valor)],
    ['Conta que será debitada', d.conta === '9501' ? 'Vale-pedágio 9501' : 'Frete 9520'],
  ]
  return (
    <Modal titulo="Confirmar emissão na Repom" onFechar={onCancelar} largura="max-w-md" fecharNoFundo={false}>
      <div className="flex flex-col gap-3">
        {d.emTeste ? <Aviso tipo="atencao">Ambiente de teste (QA).</Aviso> : <Aviso tipo="erro">PRODUÇÃO: isto debita dinheiro real da conta.</Aviso>}
        <dl className="text-sm flex flex-col gap-1">
          {linhas.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 border-b pb-1" style={{ borderColor: '#eef0f5' }}>
              <dt style={{ color: 'var(--rbr-muted)' }}>{k}</dt>
              <dd className="font-bold text-right">{v}</dd>
            </div>
          ))}
        </dl>
        {d.precisaConfirmarSaldo && (
          <>
            <Aviso tipo="atencao">{d.precisaConfirmarSaldo}</Aviso>
            <label className="text-xs flex items-center gap-2">
              <input type="checkbox" checked={confSaldo} onChange={(e) => setConfSaldo(e.target.checked)} /> Conferi o saldo no portal e ele cobre este valor.
            </label>
          </>
        )}
        <label className="flex flex-col gap-1 text-[11px] font-bold uppercase" style={{ color: 'var(--rbr-muted)' }}>
          Seu nome para confirmar
          <input className={inputClass} style={inputStyle} value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome e sobrenome" />
        </label>
        <div className="flex justify-end gap-2">
          <Botao variante="secundario" onClick={onCancelar}>Voltar</Botao>
          <Botao disabled={!nomeOk || !saldoOk || ocupado} onClick={() => onConfirmar({ nome: nome.trim(), em: new Date().toISOString(), ...(d.precisaConfirmarSaldo ? { saldo_desconhecido_ok: true } : {}) })}>
            {ocupado ? 'Emitindo…' : 'Emitir agora'}
          </Botao>
        </div>
      </div>
    </Modal>
  )
}

/** Botão "Cancelar" com contagem regressiva do prazo da Repom (15 min). Some quando o prazo acaba. */
export function CancelarComContagem({ emitidoEm, onCancelar, ocupado }: { emitidoEm: string; onCancelar: () => void; ocupado?: boolean }) {
  const [seg, setSeg] = useState(() => segundosParaCancelar(emitidoEm))
  useEffect(() => {
    setSeg(segundosParaCancelar(emitidoEm))
    const t = window.setInterval(() => setSeg(segundosParaCancelar(emitidoEm)), 1000)
    return () => window.clearInterval(t)
  }, [emitidoEm])
  if (seg <= 0) return <span className="text-xs" style={{ color: 'var(--rbr-muted)' }}>Prazo de cancelamento encerrado. Cancele pelo portal da Repom.</span>
  return (
    <Botao variante="perigo" disabled={ocupado} onClick={onCancelar}>
      Cancelar vale ({mmss(seg)})
    </Botao>
  )
}
