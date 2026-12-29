import { useState } from 'react'
import { supabase } from '@rbr/shared/supabaseClient'
import type { Normalizado } from '../../../../supabase/functions/_shared/extracao-documentos.ts'
import { ehFoto, ESPERA_FILA_MS, estadoDaLeitura, INTERVALO_FILA_MS, type ResultadoLeitura } from '../../lib/cadastroPorDocumentos'
import { avisoDeDono, veiculoDoCrlvLido, type VeiculoLido } from '../../lib/crlvDoVeiculo'

const BUCKET = 'cadastro-documentos'
const limpa = (n: string) => n.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9._-]/g, '_').slice(-80)
const chamar = async (body: Record<string, unknown>) => (await supabase.functions.invoke('extrair-documento', { body })).data as { resultados?: ResultadoLeitura[]; leituras?: { status: string; normalizado?: Normalizado | null }[] } | null

/** Foto do documento: quem lê é a IA gratuita no PC, por uma fila. Espera até um minuto. */
async function esperarFila(id: string): Promise<Normalizado | null> {
  const limite = Date.now() + ESPERA_FILA_MS
  while (Date.now() < limite) {
    await new Promise((r) => setTimeout(r, INTERVALO_FILA_MS))
    const l = await chamar({ modo: 'consultar_fila', ids: [id] }).then((d) => d?.leituras?.[0], () => undefined) // queda de rede momentânea: tenta de novo
    if (l?.status === 'ok') return l.normalizado ?? null
    if (l?.status === 'erro') return null
  }
  return null
}

/** Primeiro passo do veículo novo: soltou o CRLV, o sistema lê e preenche o formulário. Dá para digitar tudo à mão também. */
export default function SoltarCrlv({ cpfMotorista, onLido }: { cpfMotorista: string | null; onLido: (v: VeiculoLido) => void }) {
  const [arrastando, setArrastando] = useState(false)
  const [lendo, setLendo] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null)
  const [dono, setDono] = useState<string | null>(null)

  async function ler(f?: File) {
    if (!f || lendo) return
    setMsg(null)
    setDono(null)
    if (!/\.(pdf|png|jpe?g)$/i.test(f.name) || f.size === 0 || f.size > 10 * 1024 * 1024) return setMsg({ ok: false, texto: 'Use PDF, PNG ou JPG com até 10 MB.' })
    setLendo(f.name)
    const foto = ehFoto(f.name)
    try {
      const path = `lote-${Date.now()}/${limpa(f.name)}`
      const { error } = await supabase.storage.from(BUCKET).upload(path, f, { contentType: f.type || undefined })
      if (error) return setMsg({ ok: false, texto: 'Não consegui enviar o arquivo. Tente de novo ou preencha abaixo.' })
      const r = (await chamar({ modo: 'cadastro', bucket: BUCKET, arquivos: [{ path, tipo: 'crlv' }] }))?.resultados?.[0]
      const lido = (r?.na_fila && r.leitura_id ? await esperarFila(r.leitura_id) : null) ?? (r?.normalizado as Normalizado | null | undefined) ?? null
      const v = lido && veiculoDoCrlvLido(path, lido)
      if (!v || !v.campos.placa) return setMsg({ ok: false, texto: foto ? 'Não consegui ler a foto agora. Envie o PDF do CRLV digital ou preencha abaixo.' : estadoDaLeitura(r, !r, foto).mensagem ?? 'Este arquivo não parece um CRLV. Confira ou preencha abaixo.' })
      onLido(v)
      setDono(avisoDeDono(v, cpfMotorista))
      setMsg({ ok: true, texto: `Li o CRLV da placa ${v.campos.placa}. Confira os campos e salve.` })
    } catch {
      setMsg({ ok: false, texto: 'Não consegui ler agora. Tente de novo ou preencha abaixo.' })
    } finally {
      setLendo(null)
    }
  }

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setArrastando(true) }}
      onDragLeave={() => setArrastando(false)}
      onDrop={(e) => { e.preventDefault(); setArrastando(false); void ler(e.dataTransfer.files[0]) }}
      className="rounded-2xl border-2 border-dashed px-5 py-4 flex flex-col md:flex-row md:items-center gap-3 justify-between"
      style={{ borderColor: arrastando ? 'var(--ac)' : 'var(--rbr-border)', background: arrastando ? 'var(--ac-suave)' : '#fafbfd' }}
    >
      <div aria-live="polite">
        <div className="text-[14px] font-bold" style={{ color: msg && !msg.ok ? '#b42318' : 'var(--tinta)' }}>{lendo ? `Lendo ${lendo}…` : msg ? msg.texto : 'Solte aqui o CRLV do veículo'}</div>
        {!msg && <div className="text-[13px] mt-0.5" style={{ color: 'var(--mudo)' }}>{lendo ? 'PDF é na hora. Foto pode levar até um minuto.' : 'PDF ou foto. O sistema lê e preenche sozinho. Se preferir, digite abaixo.'}</div>}
        {dono && <div className="text-[13px] mt-0.5 font-semibold" style={{ color: '#8a5a00' }}>{dono}</div>}
      </div>
      <label className="text-[13px] font-bold px-4 min-h-11 flex items-center justify-center rounded-lg cursor-pointer whitespace-nowrap text-white" style={{ background: 'var(--ac)', opacity: lendo ? 0.6 : 1 }}>
        {msg?.ok ? 'Trocar arquivo' : 'Escolher arquivo'}
        <input type="file" accept=".pdf,.png,.jpg,.jpeg,image/*" className="sr-only" disabled={!!lendo} onChange={(e) => { void ler(e.target.files?.[0]); e.target.value = '' }} />
      </label>
    </div>
  )
}
