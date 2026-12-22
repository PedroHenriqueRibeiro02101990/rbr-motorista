import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { confirmar } from '../../lib/dialogo'
import { useSearchParams } from 'react-router-dom'
import { useAoVivo } from '../../lib/aoVivo'
import { abrirWhatsAppConvite, acaoConvite, type Convite, criarConvite, janelaDoClique, lerConvites, rotuloDocumento, situacaoConvite, tipoDeLeitura, urlDoConvite } from '../../lib/conviteCadastro'
import { mensagemClara } from '../../lib/mensagemClara'
import { mostrarToast } from '../../lib/toast'
import NovoCadastroPorDocumentos from './NovoCadastroPorDocumentos'

const VerComoMotorista = import.meta.env.VITE_DEMO === 'true' ? lazy(() => import('../../demo/VerConviteMotorista')) : null
const LINHA = { borderColor: 'var(--linha)' }
const FORTE = 'text-[13px] font-semibold px-4 min-h-10 rounded-lg text-white disabled:opacity-60 whitespace-nowrap'
const LEVE = 'text-[13px] font-semibold px-4 min-h-10 rounded-lg border bg-white disabled:opacity-60 whitespace-nowrap'

/** Cadastros · Motoristas: o caminho mais fácil primeiro. Manda o link, ou solta os documentos, ou digita. */
export default function LinksCadastro({ quem, onDigitar, onCadastrou }: { quem?: string | null; onDigitar: () => void; onCadastrou: () => void }) {
  const [params, setParams] = useSearchParams()
  const [convites, setConvites] = useState<Convite[]>([])
  const [enviando, setEnviando] = useState(false)
  const [abrirEnvio, setAbrirEnvio] = useState(false)
  const [nome, setNome] = useState('')
  const [celular, setCelular] = useState('')
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [documentos, setDocumentos] = useState<'novo' | Convite | null>(null)

  const ler = useCallback(() => lerConvites().then(setConvites, () => {}), [])
  useEffect(() => { void ler() }, [ler])
  useAoVivo(() => void ler())
  // Veio do Início: abre direto a conferência daquele motorista.
  const pedido = params.get('convite')
  useEffect(() => {
    const c = pedido && convites.find((x) => x.id === pedido && x.concluido_em)
    if (!c) return
    setDocumentos(c)
    setParams((p) => { p.delete('convite'); return p }, { replace: true })
  }, [pedido, convites, setParams])

  async function enviar() {
    setErro(null)
    if (nome.trim().length < 2) return setErro('Escreva o nome do motorista.')
    if (!/^\d{10,11}$/.test(celular.replace(/\D/g, ''))) return setErro('Escreva o celular com DDD.')
    const janela = janelaDoClique()
    setEnviando(true)
    try {
      abrirWhatsAppConvite(janela, nome, celular, await criarConvite(nome, celular.replace(/\D/g, '')))
      mostrarToast('Link criado. Aperte enviar no WhatsApp.')
      setNome('')
      setCelular('')
      setAbrirEnvio(false)
      await ler()
    } catch (e) {
      janela?.close()
      setErro(mensagemClara(e, 'Não consegui criar o link agora. Tente de novo.'))
    } finally {
      setEnviando(false)
    }
  }
  async function fazer(c: Convite, f: () => Promise<string>) {
    setOcupado(c.id)
    setErro(null)
    try {
      mostrarToast(await f())
      await ler()
    } catch (e) {
      setErro(mensagemClara(e, 'Não deu certo agora. Tente de novo.'))
    } finally {
      setOcupado(null)
    }
  }
  const reenviar = (c: Convite) => {
    const janela = janelaDoClique()
    void fazer(c, async () => {
      try { await acaoConvite(c.id, 'renovar') } catch (e) { janela?.close(); throw e }
      abrirWhatsAppConvite(janela, c.nome, c.celular ?? '', c.codigo)
      return 'Link valendo por mais 7 dias. Aperte enviar no WhatsApp.'
    })
  }

  const campo = 'border rounded-lg px-3 min-h-11 text-[14px] bg-white min-w-0'
  return (
    <section className="flex flex-col gap-3">
      <div className="bg-white border rounded-2xl p-5" style={LINHA}>
        <h2 className="text-[16px] font-bold" style={{ color: 'var(--tinta)' }}>Novo motorista</h2>
        <div className="flex gap-2 flex-wrap mt-3">
          <button type="button" aria-expanded={abrirEnvio} onClick={() => setAbrirEnvio((v) => !v)} className={FORTE} style={{ background: 'var(--ac)' }}>Enviar link para o motorista</button>
          <button type="button" onClick={() => setDocumentos('novo')} className={LEVE} style={{ ...LINHA, color: 'var(--ac-texto)' }}>Já tenho os documentos</button>
          <button type="button" onClick={onDigitar} className="text-[13px] font-semibold px-3 min-h-10" style={{ color: 'var(--mudo)' }}>Digitar à mão</button>
        </div>
        <p className="text-[13px] mt-2" style={{ color: 'var(--mudo)' }}>Pelo link, o motorista fotografa os documentos, assina com o dedo e autoriza o cadastro. O sistema lê e preenche; você só confere.</p>
        {abrirEnvio && (
          <form onSubmit={(e) => { e.preventDefault(); void enviar() }} className="flex gap-2 flex-wrap mt-4">
            <input autoFocus value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome do motorista" aria-label="Nome do motorista" className={`${campo} flex-1 basis-[200px]`} style={LINHA} />
            <input value={celular} onChange={(e) => setCelular(e.target.value)} inputMode="tel" placeholder="Celular com DDD" aria-label="Celular com DDD" className={`${campo} flex-1 basis-[160px]`} style={LINHA} />
            <button disabled={enviando} className={FORTE} style={{ background: 'var(--ac)' }}>{enviando ? 'Criando o link…' : 'Mandar no WhatsApp'}</button>
          </form>
        )}
        {erro && <div role="alert" className="text-[13px] font-semibold mt-2" style={{ color: '#b42318' }}>{erro}</div>}
      </div>

      {convites.length > 0 && (
        <div className="bg-white border rounded-2xl overflow-hidden" style={LINHA}>
          <h2 className="px-5 pt-4 pb-2 text-[16px] font-bold" style={{ color: 'var(--tinta)' }}>Links enviados</h2>
          {convites.map((c) => {
            const s = situacaoConvite(c, Date.now()), trava = ocupado === c.id
            return (
              <div key={c.id} className="border-t px-5 py-3 flex items-center gap-x-4 gap-y-2 flex-wrap" style={LINHA}>
                <div className="flex-1 basis-[220px] min-w-0">
                  <div className="text-[14px] font-semibold truncate" style={{ color: 'var(--tinta)' }}>{c.nome}</div>
                  <div className="text-[13px]" style={{ color: s.tom === 'pronto' ? 'var(--rbr-positive)' : s.tom === 'vencido' ? '#b42318' : 'var(--mudo)' }}>{s.texto}</div>
                </div>
                <div className="flex gap-2 flex-wrap">
                  {VerComoMotorista && !c.concluido_em && <Suspense fallback={null}><VerComoMotorista codigo={c.codigo} /></Suspense>}
                  {c.concluido_em
                    ? <button type="button" onClick={() => setDocumentos(c)} className={FORTE} style={{ background: 'var(--ac)' }}>Conferir e cadastrar</button>
                    : <>
                        <button type="button" disabled={trava} onClick={() => void fazer(c, async () => { await navigator.clipboard.writeText(urlDoConvite(c.codigo)); return 'Link copiado.' })} className={LEVE} style={{ ...LINHA, color: 'var(--ac-texto)' }}>Copiar link</button>
                        <button type="button" disabled={trava} onClick={() => reenviar(c)} className={LEVE} style={{ ...LINHA, color: 'var(--ac-texto)' }}>{trava ? 'Um instante…' : 'Mandar de novo'}</button>
                      </>}
                  <button type="button" disabled={trava} onClick={async () => { if (!c.concluido_em || await confirmar(`Descartar os documentos que ${c.nome} mandou?`, { sim: 'Descartar', perigo: true })) void fazer(c, async () => { await acaoConvite(c.id, 'cancelar'); return 'Link cancelado.' }) }} className="text-[13px] font-semibold px-2 min-h-10" style={{ color: 'var(--mudo)' }}>{c.concluido_em ? 'Descartar' : 'Cancelar'}</button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {documentos && (
        <NovoCadastroPorDocumentos
          quem={quem}
          recebidos={documentos === 'novo' ? undefined : documentos.cadastro_convites_arquivos.map((a) => ({ path: a.path, nome: `${rotuloDocumento(a.tipo)}.${a.path.split('.').pop()}`, tipo: tipoDeLeitura(a.tipo) }))}
          autorizacao={documentos === 'novo' ? undefined : documentos}
          onFechar={() => setDocumentos(null)}
          onPreencherManual={() => { setDocumentos(null); onDigitar() }}
          aoGravar={documentos === 'novo' ? undefined : (pessoa) => acaoConvite(documentos.id, 'conferido', pessoa)}
          aoConcluir={() => { setDocumentos(null); mostrarToast('Motorista cadastrado.'); void ler(); onCadastrou() }}
        />
      )}
    </section>
  )
}
