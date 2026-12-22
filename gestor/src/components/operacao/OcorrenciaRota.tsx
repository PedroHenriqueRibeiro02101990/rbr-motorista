import { useCallback, useEffect, useState } from 'react'
import { perguntar } from '../../lib/dialogo'
import { supabase } from '@rbr/shared/supabaseClient'
import { fluxoDaOcorrencia, type TipoOcorrencia } from '@rbr/shared/regrasFluxo'
import { mensagemClara } from '../../lib/mensagemClara'

// D10 · Ocorrência em rota (quadro 49). Registra o que aconteceu, mostra o próximo passo certo para o tipo e deixa encerrar com motivo.
// Usa as funções do banco registrar_incidente_carga e encerrar_incidente_carga (que já existem).
const TIPOS: { id: TipoOcorrencia; rotulo: string }[] = [
  { id: 'atraso', rotulo: 'Atraso' },
  { id: 'avaria', rotulo: 'Avaria' },
  { id: 'quebra', rotulo: 'Quebra do veículo' },
  { id: 'acidente', rotulo: 'Acidente' },
  { id: 'recusa', rotulo: 'Recusa na entrega' },
  { id: 'roubo', rotulo: 'Roubo' },
]
const CONSEQUENCIA: Record<string, string> = { atraso: 'só avisa', avaria: 'seguradora', quebra: 'troca de veículo', acidente: 'seguradora e gestor', recusa: 'gestor e cliente', roubo: 'gerenciadora e polícia' }
type Incidente = { id: string; descricao: string; status: string; registrado_em: string }
type ChamaRpc = (fn: string, args: Record<string, unknown>) => Promise<{ error: { message: string } | null }>

export default function OcorrenciaRota({ operacaoId }: { operacaoId: string }) {
  const [lista, setLista] = useState<Incidente[]>([])
  const [aberto, setAberto] = useState(false)
  const [tipo, setTipo] = useState<TipoOcorrencia>('atraso')
  const [texto, setTexto] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [proximo, setProximo] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    const { data } = await supabase.from('incidentes_carga').select('id, descricao, status, registrado_em').eq('operacao_id', operacaoId).order('registrado_em', { ascending: false }).limit(10)
    setLista((data ?? []) as Incidente[])
  }, [operacaoId])
  useEffect(() => {
    void carregar()
  }, [carregar])

  async function registrar() {
    setOcupado(true)
    setErro(null)
    const rotulo = TIPOS.find((t) => t.id === tipo)?.rotulo ?? tipo
    const { error } = await (supabase.rpc as unknown as ChamaRpc).call(supabase, 'registrar_incidente_carga', { p_operacao: operacaoId, p_descricao: `[${rotulo}] ${texto.trim()}` })
    setOcupado(false)
    if (error) return setErro(mensagemClara(error, 'Não consegui registrar agora.'))
    setProximo(fluxoDaOcorrencia(tipo).proximo)
    setTexto('')
    setAberto(false)
    await carregar()
  }

  async function encerrar(id: string) {
    const motivo = await perguntar('Por que encerrar esta ocorrência?', { sim: 'Encerrar', minimo: 5 })
    if (!motivo) return
    const { error } = await (supabase.rpc as unknown as ChamaRpc).call(supabase, 'encerrar_incidente_carga', { p_incidente: id, p_motivo: motivo })
    if (error) setErro(mensagemClara(error, 'Não consegui encerrar.'))
    await carregar()
  }

  const caixa = 'text-xs rounded-lg border px-2.5 py-1.5 bg-white'
  const abertas = lista.filter((i) => i.status !== 'encerrado' && i.status !== 'encerrada')
  return (
    <div className="flex flex-col gap-2 text-xs">
      {proximo && (
        <div className="rounded-xl px-3 py-2 font-semibold" style={{ background: '#FDF1DC', color: '#8A5A00' }} role="status">
          Ocorrência registrada e gestores avisados. Próximo passo: {proximo}
        </div>
      )}
      {abertas.map((i) => (
        <div key={i.id} className="flex items-center justify-between gap-2 flex-wrap rounded-xl px-3 py-2" style={{ background: '#FBE9E9' }}>
          <span className="font-semibold text-[color:var(--rbr-navy-dark)]">{i.descricao}</span>
          <button type="button" onClick={() => void encerrar(i.id)} className="font-bold underline">
            Encerrar
          </button>
        </div>
      ))}
      {!aberto ? (
        <button type="button" onClick={() => setAberto(true)} className="font-bold underline self-start text-[color:var(--rbr-navy)]">
          Registrar ocorrência em rota
        </button>
      ) : (
        <div className="flex items-center gap-2 flex-wrap">
          <div className="w-full flex flex-col gap-1.5" role="group" aria-label="Tipo da ocorrência">
            {TIPOS.map((t) => (
              <button key={t.id} type="button" disabled={ocupado} onClick={() => setTipo(t.id)} aria-pressed={tipo === t.id} className="flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left" style={tipo === t.id ? { borderColor: 'var(--rbr-navy)', background: '#eef0fa' } : { borderColor: 'var(--rbr-border)', background: '#fff' }}>
                <b className="text-[13px]">{t.rotulo}</b>
                <span className="text-[11px]" style={{ color: 'var(--rbr-muted)' }}>{CONSEQUENCIA[t.id]}</span>
              </button>
            ))}
          </div>
          <input value={texto} onChange={(e) => setTexto(e.target.value)} className={caixa} style={{ borderColor: 'var(--rbr-border)', flex: '1 1 220px' }} placeholder="O que aconteceu (mín. 5 letras)" aria-label="Descrição da ocorrência" disabled={ocupado} />
          <button type="button" onClick={() => void registrar()} disabled={ocupado || texto.trim().length < 5} className="font-bold underline disabled:opacity-50 text-[color:var(--rbr-navy)]">
            {ocupado ? 'Registrando…' : 'Registrar'}
          </button>
          <button type="button" onClick={() => setAberto(false)} className="underline text-[color:var(--rbr-muted)]">
            Voltar
          </button>
        </div>
      )}
      {erro && <span style={{ color: 'var(--rbr-danger)' }}>{erro}</span>}
    </div>
  )
}
