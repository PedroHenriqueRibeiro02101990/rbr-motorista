import { useCallback, useEffect, useState } from 'react'
import { Aviso, Botao, Card, Carregando, inputClass, inputStyle } from './ui'
import { brl, parseValor } from '../../lib/financeiro'
import { COOLDOWN_CONSULTA_S, consultarSaldoRepom, diferencaSaldo, registrarSaldoManual, type RespostaSaldo, type SaldoConta } from '../../lib/repomSaldo'

// Saldo Repom (Frete 9520 e Vale-pedágio 9501). Fica no Financeiro porque é dinheiro da operação.
// A API da Repom só informa saldo quando estiver configurada; senão a tela mostra o motivo e aceita o saldo conferido no portal, digitado à mão.
const quando = (iso: string | null) => (iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '')

function Linha({ c, recarregar, emTeste }: { c: SaldoConta; recarregar: () => Promise<void>; emTeste: boolean }) {
  const [portal, setPortal] = useState('')
  const [manual, setManual] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const pv = portal.trim() ? parseValor(portal) : NaN
  const dif = diferencaSaldo(c.saldo, Number.isFinite(pv) ? pv : null)

  async function salvar() {
    const v = parseValor(manual)
    if (!manual.trim() || !Number.isFinite(v) || v < 0) return setErro('Digite o saldo que aparece no portal da Repom.')
    setSalvando(true)
    setErro(null)
    const r = await registrarSaldoManual(c.conta, v)
    setSalvando(false)
    if (!r.ok) return setErro(r.erro)
    setManual('')
    await recarregar()
  }

  return (
    <div className="border rounded-xl p-3 flex flex-col gap-2" style={{ borderColor: 'var(--rbr-border)' }}>
      <div className="flex items-baseline justify-between gap-2 flex-wrap">
        <div className="font-bold text-sm">{c.nome}</div>
        <div className="text-right">
          {c.saldo != null ? (
            <div className="text-lg font-bold tabular-nums">{brl(c.saldo)}</div>
          ) : (
            <div className="text-xs" style={{ color: 'var(--rbr-muted)' }}>{c.mensagem}</div>
          )}
          {c.saldo != null && (
            <div className="text-[11px]" style={{ color: 'var(--rbr-muted)' }}>
              {c.origem === 'manual' ? `informado manualmente por ${c.manual?.informado_por ?? ''}` : 'pela API da Repom'} · {quando(c.consultado_em)}
              {emTeste ? ' · valor de teste' : ''}
            </div>
          )}
        </div>
      </div>

      {c.estado !== 'ok' || c.origem === 'manual' ? (
        <div className="flex items-end gap-2 flex-wrap">
          <label className="flex flex-col gap-1 text-[11px] font-bold uppercase" style={{ color: 'var(--rbr-muted)' }}>
            Saldo conferido no portal
            <input className={`${inputClass} w-40`} style={inputStyle} inputMode="decimal" placeholder="0,00" value={manual} onChange={(e) => setManual(e.target.value)} />
          </label>
          <Botao variante="secundario" disabled={salvando} onClick={() => void salvar()}>{salvando ? 'Salvando…' : 'Salvar (informado manualmente)'}</Botao>
        </div>
      ) : null}
      {erro && <Aviso tipo="erro" onFechar={() => setErro(null)}>{erro}</Aviso>}

      <div className="flex items-end gap-2 flex-wrap">
        <label className="flex flex-col gap-1 text-[11px] font-bold uppercase" style={{ color: 'var(--rbr-muted)' }}>
          Saldo no portal (só para comparar)
          <input className={`${inputClass} w-40`} style={inputStyle} inputMode="decimal" placeholder="0,00" value={portal} onChange={(e) => setPortal(e.target.value)} />
        </label>
        {dif != null && (
          <div className="text-xs font-bold" style={{ color: dif === 0 ? 'var(--rbr-positive)' : '#8A5A00' }}>
            {dif === 0 ? 'Igual ao sistema.' : `Diferença: ${brl(dif)} (portal menos sistema)`}
          </div>
        )}
        {portal.trim() && c.saldo == null && <div className="text-[11px]" style={{ color: 'var(--rbr-muted)' }}>Sem saldo do sistema para comparar.</div>}
      </div>
    </div>
  )
}

export default function SaldoRepom() {
  const [dados, setDados] = useState<RespostaSaldo | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [espera, setEspera] = useState(0)

  const consultar = useCallback(async (forcar: boolean) => {
    setCarregando(true)
    setErro(null)
    const r = await consultarSaldoRepom(forcar)
    setCarregando(false)
    if (!r.ok) {
      setErro(r.erro)
      return
    }
    setDados(r.dados)
    if (forcar) setEspera(COOLDOWN_CONSULTA_S)
  }, [])

  useEffect(() => {
    void consultar(false)
  }, [consultar])
  useEffect(() => {
    if (espera <= 0) return
    const t = window.setTimeout(() => setEspera((s) => s - 1), 1000)
    return () => window.clearTimeout(t)
  }, [espera])

  return (
    <Card
      titulo="Saldo Repom"
      acao={<Botao disabled={carregando || espera > 0} onClick={() => void consultar(true)}>{carregando ? 'Consultando…' : espera > 0 ? `Consultar saldo (${espera}s)` : 'Consultar saldo'}</Botao>}
    >
      <div className="flex flex-col gap-3">
        {dados?.emTeste && <Aviso tipo="atencao">Ambiente de teste (QA): os valores abaixo são de teste, não o dinheiro real.</Aviso>}
        {erro && <Aviso tipo="erro">{erro}</Aviso>}
        {dados?.aguarde && <Aviso tipo="info">{dados.aguarde}</Aviso>}
        {carregando && !dados && <Carregando />}
        {dados?.contas.map((c) => <Linha key={c.conta} c={c} emTeste={dados.emTeste} recarregar={() => consultar(false)} />)}
        <div className="text-[11px]" style={{ color: 'var(--rbr-muted)' }}>
          A API da Repom não informa o saldo do Vale-pedágio (9501). Para o Frete (9520) a consulta por API depende da confirmação da Repom. Quando não houver saldo pela API, confira no portal e digite aqui.
        </div>
      </div>
    </Card>
  )
}
