import { mostrarToast } from '../../lib/toast'
import { useCallback, useEffect, useState } from 'react'
import { strToU8, zipSync } from 'fflate'
import { supabase } from '@rbr/shared/supabaseClient'
import type { Json } from '@rbr/shared/database.types'
import { hojeISO, lerParametro } from '../../lib/financeiro'
import { mesAnterior, mesDaChave, mesDevendo } from '../../lib/xmlContador'
import { mensagemClara } from '../../lib/mensagemClara'
import { plural } from '../../lib/plural'
import { Aviso, Botao, Campo, Modal, inputClass, inputStyle } from '../financeiro/ui'

// Regra do Pedro: no primeiro dia útil, os XMLs dos CT-e do mês anterior vão para o contador. O aviso fica no Fiscal até alguém marcar que enviou.
const CHAVE = 'contador_xml'
interface Regra { email?: string; ultimo_mes?: string | null }
const nomeMes = (mes: string) => new Date(`${mes}-15T12:00:00`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })

export default function XmlsContador() {
  const [regra, setRegra] = useState<Regra | null>(null)
  const [devendo, setDevendo] = useState<string | null>(null)
  const [aberto, setAberto] = useState(false)

  const carregar = useCallback(async () => {
    const [r, f] = await Promise.all([lerParametro<Regra>(CHAVE), supabase.from('feriados').select('data')])
    setRegra(r ?? {})
    setDevendo(mesDevendo(hojeISO(), new Set((f.data ?? []).map((x) => x.data)), r?.ultimo_mes ?? null))
  }, [])
  useEffect(() => { void carregar() }, [carregar])
  if (!regra) return null

  return (
    <>
      {devendo ? (
        <div className="rounded-xl border px-4 py-3 flex items-center justify-between gap-3 flex-wrap" style={{ borderColor: 'var(--ac)', background: 'var(--ac-suave)' }}>
          <div className="text-[13px]"><b>Enviar ao contador os XMLs de {nomeMes(devendo)}.</b> Todo mês, no primeiro dia útil.</div>
          <Botao onClick={() => setAberto(true)}>Baixar e enviar</Botao>
        </div>
      ) : (
        <button type="button" onClick={() => setAberto(true)} className="text-[13px] font-semibold underline underline-offset-2 self-start min-h-8" style={{ color: 'var(--ac-texto)' }}>XMLs do mês para o contador</button>
      )}
      {aberto && <Janela regra={regra} mesInicial={devendo ?? mesAnterior(hojeISO())} onFechar={() => setAberto(false)} onSalvou={() => { setAberto(false); void carregar() }} />}
    </>
  )
}

function Janela({ regra, mesInicial, onFechar, onSalvou }: { regra: Regra; mesInicial: string; onFechar: () => void; onSalvou: () => void }) {
  const [mes, setMes] = useState(mesInicial)
  const [email, setEmail] = useState(regra.email ?? '')
  const [quantos, setQuantos] = useState<number | null>(null)
  const [ocupado, setOcupado] = useState<'baixar' | 'salvar' | null>(null)
  const [baixou, setBaixou] = useState(false)
  const [msg, setMsg] = useState<{ tipo: 'erro' | 'atencao' | 'ok'; texto: string } | null>(null)

  useEffect(() => {
    let vivo = true
    setQuantos(null)
    setBaixou(false)
    setMsg(null)
    void supabase.from('documentacao_operacao').select('chave_acesso').eq('tipo', 'cte').eq('ambiente', 'producao').eq('status', 'emitido').limit(2000)
      .then(({ data }) => { if (vivo) setQuantos((data ?? []).filter((d) => mesDaChave(d.chave_acesso) === mes).length) })
    return () => { vivo = false }
  }, [mes])

  async function baixar() {
    setOcupado('baixar')
    setMsg(null)
    try {
      const { data, error } = await supabase.functions.invoke<{ sucesso: boolean; erro?: string; arquivos?: { nome: string; xml: string }[]; faltas?: string[] }>('xmls-contador', { body: { mes } })
      if (error || !data?.sucesso) throw new Error(data?.erro ?? 'Não consegui juntar os XMLs. Tente de novo.')
      const arquivos = data.arquivos ?? []
      if (arquivos.length) {
        const zip = zipSync(Object.fromEntries(arquivos.map((a) => [a.nome, strToU8(a.xml)])))
        const url = URL.createObjectURL(new Blob([new Uint8Array(zip)], { type: 'application/zip' }))
        Object.assign(document.createElement('a'), { href: url, download: `CTe-XML-${mes}.zip` }).click()
        setTimeout(() => URL.revokeObjectURL(url), 10_000)
        setBaixou(true)
      }
      setMsg(data.faltas?.length
        ? { tipo: 'atencao', texto: `Faltou o XML do CT-e ${data.faltas.join(', ')}. Não mande ao contador antes de conferir.` }
        : { tipo: 'ok', texto: `${plural(arquivos.length, 'XML baixado', 'XMLs baixados')} em um arquivo ZIP.` })
    } catch (e) {
      setMsg({ tipo: 'erro', texto: mensagemClara(e) })
    } finally {
      setOcupado(null)
    }
  }

  async function salvar(enviado: boolean) {
    setOcupado('salvar')
    // Marcar um mês antigo não pode "desmarcar" um mais novo já enviado.
    const ultimo = enviado && mes > (regra.ultimo_mes ?? '') ? mes : (regra.ultimo_mes ?? null)
    const { error } = await supabase.from('parametros_sistema').upsert({ chave: CHAVE, valor: { email: email.trim(), ultimo_mes: ultimo } as Json, descricao: 'XMLs dos CT-e ao contador, no primeiro dia útil do mês', updated_at: new Date().toISOString() })
    setOcupado(null)
    if (error) return setMsg({ tipo: 'erro', texto: mensagemClara(error) })
    mostrarToast(enviado ? 'Marcado como enviado ao contador.' : 'E-mail do contador salvo.')
    onSalvou()
  }

  const corpo = `mailto:${encodeURIComponent(email.trim())}?subject=${encodeURIComponent(`XMLs dos CT-e de ${nomeMes(mes)} - RBR Cargo`)}&body=${encodeURIComponent(`Olá,\n\nSegue em anexo o arquivo com os XMLs dos CT-e emitidos em ${nomeMes(mes)}.\n\nRBR Cargo`)}`
  return (
    <Modal titulo="XMLs dos CT-e para o contador" onFechar={onFechar} largura="max-w-md">
      <div className="grid sm:grid-cols-2 gap-3">
        <Campo label="Mês dos CT-e"><input type="month" value={mes} onChange={(e) => e.target.value && setMes(e.target.value)} className={inputClass} style={inputStyle} /></Campo>
        <Campo label="E-mail do contador"><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="contador@..." className={inputClass} style={inputStyle} /></Campo>
      </div>
      <div className="text-[13px]" aria-live="polite">{quantos === null ? 'Contando…' : quantos === 0 ? `Nenhum CT-e autorizado em ${nomeMes(mes)}.` : `${plural(quantos, 'CT-e autorizado', 'CT-e autorizados')} em ${nomeMes(mes)}.`}</div>
      {msg && <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>}
      <Botao onClick={() => void baixar()} disabled={!quantos || !!ocupado}>{ocupado === 'baixar' ? 'Juntando os XMLs…' : '1. Baixar o ZIP'}</Botao>
      {email.trim() && baixou && <a href={corpo} className="text-[13px] font-semibold underline underline-offset-2 text-center min-h-8" style={{ color: 'var(--ac-texto)' }}>2. Abrir o e-mail pronto (anexe o ZIP)</a>}
      <div className="flex justify-between gap-2 flex-wrap pt-1">
        <Botao variante="fantasma" disabled={!!ocupado} onClick={() => void salvar(false)}>Só salvar o e-mail</Botao>
        <Botao variante="secundario" disabled={!!ocupado} onClick={() => void salvar(true)}>Já enviei</Botao>
      </div>
    </Modal>
  )
}
