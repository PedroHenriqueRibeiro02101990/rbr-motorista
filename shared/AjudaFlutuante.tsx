import { useState, useRef, useEffect } from 'react'
import { supabase } from './supabaseClient'

type AppNome = 'motorista' | 'agenciador' | 'gestor'

interface Mensagem {
  role: 'user' | 'assistant'
  texto: string
}

const SUGESTOES: Record<AppNome, string[]> = {
  motorista: ['Como confirmo que entreguei a carga?', 'Por que preciso ficar "online"?', 'Cadê meu pagamento?'],
  agenciador: ['Como importo o XML da nota fiscal?', 'Como funciona minha comissão?', 'O que é uma carga complexa?'],
  gestor: ['O que é o "caixa projetado"?', 'Quando devo liberar um bloqueio fiscal?', 'Como promovo alguém a gestor?'],
}

/**
 * Botão flutuante de ajuda, presente nos três apps. Chama a Edge Function
 * `assistente-ajuda`, que responde só sobre como usar o app (nunca decide
 * nada de negócio sozinha) — ver o comentário no topo da função no backend.
 */
// Web Speech API — nativa do navegador (Chrome/Edge/Android; sem suporte no
// Firefox/Safari mais antigo), não precisa de nenhuma chave/API paga. Quando
// não existe, o microfone simplesmente não aparece e o texto continua
// funcionando normal.
type SpeechRecognitionCtor = new () => any
function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null
  return (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition ?? null
}

// Falhas passageiras do provedor de IA (fila cheia, limite de uso): vale tentar de novo sozinho.
const ERRO_PASSAGEIRO = /\b(503|429)\b|UNAVAILABLE|high demand|overloaded/i
const ESPERAS_MS = [2000, 5000]

type Falha = { tipo: 'sobrecarga' | 'geral'; pergunta: string } | { tipo: 'microfone' }

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms))

// O texto bruto (JSON, nome do provedor, código) só vai para o console, nunca para a tela.
async function perguntarUmaVez(corpo: object): Promise<{ resposta: string } | { erroBruto: string }> {
  try {
    const { data, error } = await supabase.functions.invoke('assistente-ajuda', { body: corpo })
    if (!error && data?.sucesso) return { resposta: String(data.resposta ?? '') }
    let bruto = String(data?.erro ?? '')
    if (error) {
      // supabase-js zera `data` quando a Edge Function responde 4xx/5xx — o
      // corpo real do erro (com o campo `erro`) vem em error.context.
      try {
        const ctx = (error as unknown as { context?: Response }).context
        const status = ctx?.status ? `HTTP ${ctx.status} ` : ''
        const json = await ctx?.json()
        bruto = status + String(json?.erro ?? (error as { message?: string }).message ?? '')
      } catch {
        bruto = String((error as { message?: string }).message ?? bruto)
      }
    }
    return { erroBruto: bruto || 'resposta sem sucesso' }
  } catch (e) {
    return { erroBruto: e instanceof Error ? e.message : String(e) }
  }
}

/** `tela`: onde a pessoa está. Vai junto da pergunta (a resposta fala da tela certa) e troca as ideias mostradas. `discreto`: botão pequeno no canto. */
export default function AjudaFlutuante({ app, tela, discreto = false }: { app: AppNome; tela?: { nome: string; sugestoes: string[] }; discreto?: boolean }) {
  const [aberto, setAberto] = useState(false)
  const [mensagens, setMensagens] = useState<Mensagem[]>([])
  const [pergunta, setPergunta] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [falha, setFalha] = useState<Falha | null>(null)
  const [tentandoDeNovo, setTentandoDeNovo] = useState(false)
  const [ouvindo, setOuvindo] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const recognitionRef = useRef<any>(null)

  const vozDisponivel = getSpeechRecognitionCtor() !== null

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight })
  }, [mensagens, aberto])

  function alternarEscuta() {
    const Ctor = getSpeechRecognitionCtor()
    if (!Ctor) return

    if (ouvindo) {
      recognitionRef.current?.stop()
      return
    }

    const recognition = new Ctor()
    recognition.lang = 'pt-BR'
    recognition.interimResults = false
    recognition.maxAlternatives = 1

    recognition.onstart = () => setOuvindo(true)
    recognition.onend = () => setOuvindo(false)
    recognition.onerror = () => {
      setOuvindo(false)
      setFalha({ tipo: 'microfone' })
    }
    recognition.onresult = (event: any) => {
      const texto = event.results?.[0]?.[0]?.transcript
      if (texto) enviar(texto)
    }

    recognitionRef.current = recognition
    recognition.start()
  }

  // `reenvio`: a pergunta já está no histórico (botão "Tentar de novo"), não repete o balão.
  async function enviar(texto: string, reenvio = false) {
    const textoLimpo = texto.trim()
    if (!textoLimpo || enviando) return

    const historico: Mensagem[] = reenvio ? mensagens : [...mensagens, { role: 'user', texto: textoLimpo }]
    if (!reenvio) {
      setMensagens(historico)
      setPergunta('')
    }
    setEnviando(true)
    setFalha(null)

    const corpo = { app, pergunta: tela ? `[Estou na tela ${tela.nome}] ${textoLimpo}` : textoLimpo, historico: historico.slice(-6) }
    let resultado = await perguntarUmaVez(corpo)
    for (const espera of ESPERAS_MS) {
      if (!('erroBruto' in resultado) || !ERRO_PASSAGEIRO.test(resultado.erroBruto)) break
      console.error('[assistente-ajuda] falha passageira, tentando de novo:', resultado.erroBruto)
      setTentandoDeNovo(true)
      await esperar(espera)
      resultado = await perguntarUmaVez(corpo)
    }

    setTentandoDeNovo(false)
    setEnviando(false)

    if ('erroBruto' in resultado) {
      console.error('[assistente-ajuda] falhou:', resultado.erroBruto)
      setFalha({ tipo: ERRO_PASSAGEIRO.test(resultado.erroBruto) ? 'sobrecarga' : 'geral', pergunta: textoLimpo })
      return
    }

    setMensagens((m) => [...m, { role: 'assistant', texto: resultado.resposta }])
  }

  // Esc também fecha o painel.
  useEffect(() => {
    if (!aberto) return
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setAberto(false)
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [aberto])

  return (
    <>
      {aberto && (
        <div
          className="fixed z-50 bg-white border rounded-[20px] flex flex-col overflow-hidden"
          style={{
            right: discreto ? 12 : 16,
            // Fica acima do botão redondo (bottom-24 + 52 px + folga), sem cobrir o "Enviar" do chat.
            bottom: discreto ? 'calc(var(--faixa, 0px) + 56px)' : 'calc(6rem + 60px)',
            borderColor: 'var(--rbr-border)',
            boxShadow: '0 8px 30px rgba(18,23,61,0.18)',
            width: 'min(360px, calc(100vw - 32px))',
            height: discreto ? 'min(480px, calc(100dvh - 120px))' : 'min(480px, calc(100dvh - 260px))',
          }}
        >
          <div
            className="px-4 py-3.5 flex items-center justify-between flex-shrink-0"
            style={{ background: 'var(--rbr-navy)', color: '#FFFFFF' }}
          >
            <div className="text-sm font-bold">Precisa de ajuda?</div>
            <button
              type="button"
              onClick={() => setAberto(false)}
              aria-label="Fechar"
              className="text-white/80 hover:text-white text-xl leading-none w-9 h-9 -mr-2 flex items-center justify-center rounded-lg"
            >
              ×
            </button>
          </div>

          <div ref={scrollRef} className="flex-1 overflow-y-auto px-3.5 py-3 flex flex-col gap-2.5">
            {mensagens.length === 0 && (
              <div className="flex flex-col gap-2">
                <div className="text-xs text-[color:var(--rbr-muted)]">
                  {tela ? `Pergunte como fazer qualquer coisa aqui em ${tela.nome}. Algumas ideias:` : 'Pergunta o que quiser sobre como usar o app. Algumas ideias:'}
                </div>
                {(tela?.sugestoes ?? SUGESTOES[app]).map((s) => (
                  <button
                    key={s}
                    onClick={() => enviar(s)}
                    className="text-left text-xs rounded-xl px-3 py-2 font-semibold"
                    style={{ background: 'var(--rbr-muted-bg)', color: 'var(--rbr-navy)' }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}

            {mensagens.map((m, i) => (
              <div
                key={i}
                className="text-xs rounded-xl px-3 py-2 max-w-[85%] whitespace-pre-wrap"
                style={
                  m.role === 'user'
                    ? { alignSelf: 'flex-end', background: 'var(--rbr-navy)', color: '#FFFFFF' }
                    : { alignSelf: 'flex-start', background: 'var(--rbr-muted-bg)', color: 'var(--rbr-navy-dark)' }
                }
              >
                {m.texto}
              </div>
            ))}

            {enviando && (
              <div
                className="text-xs rounded-xl px-3 py-2"
                style={{ alignSelf: 'flex-start', background: 'var(--rbr-muted-bg)', color: 'var(--rbr-muted)' }}
              >
                {tentandoDeNovo ? 'O assistente está com muita procura. Tentando de novo...' : 'Pensando…'}
              </div>
            )}

            {falha && (
              <div
                role="status"
                className="text-xs rounded-xl px-3 py-2 flex flex-col gap-1.5 max-w-[85%]"
                style={{ alignSelf: 'flex-start', background: '#FDF6E7', color: '#7A5A12', border: '1px solid #F1DFB4' }}
              >
                <div>
                  {falha.tipo === 'microfone'
                    ? 'Não consegui ouvir. Confira se o microfone está liberado para o navegador.'
                    : falha.tipo === 'sobrecarga'
                      ? 'O assistente está sobrecarregado agora. Tente de novo em instantes.'
                      : 'Não consegui responder agora. Tente de novo.'}
                </div>
                {falha.tipo !== 'microfone' && (
                  <button
                    type="button"
                    onClick={() => enviar(falha.pergunta, true)}
                    className="self-start text-xs font-bold px-2.5 py-1 rounded-lg"
                    style={{ background: '#fff', color: 'var(--rbr-navy)', border: '1px solid #E5D3A5' }}
                  >
                    Tentar de novo
                  </button>
                )}
              </div>
            )}

            {ouvindo && (
              <div
                className="text-xs rounded-xl px-3 py-2 font-semibold text-center"
                style={{ alignSelf: 'center', background: 'var(--rbr-warning-bg)', color: 'var(--rbr-navy-dark)' }}
              >
                🎙️ Ouvindo… pode falar
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault()
              enviar(pergunta)
            }}
            className="flex items-center gap-2 p-2.5 border-t flex-shrink-0"
            style={{ borderColor: 'var(--rbr-border)' }}
          >
            {vozDisponivel && (
              <button
                type="button"
                onClick={alternarEscuta}
                aria-label={ouvindo ? 'Parar de ouvir' : 'Falar em vez de digitar'}
                className="rounded-xl px-2.5 py-2 text-sm font-bold flex-shrink-0"
                style={
                  ouvindo
                    ? { background: 'var(--rbr-danger)', color: '#FFFFFF' }
                    : { background: 'var(--rbr-muted-bg)', color: 'var(--rbr-navy)' }
                }
              >
                🎙️
              </button>
            )}
            <input
              value={pergunta}
              onChange={(e) => setPergunta(e.target.value)}
              placeholder={ouvindo ? 'Ouvindo…' : 'Escreva ou fale sua dúvida…'}
              className="flex-1 border rounded-xl px-3 py-2 text-xs"
              style={{ borderColor: 'var(--rbr-border)' }}
            />
            <button
              type="submit"
              disabled={enviando || pergunta.trim() === ''}
              className="rounded-xl px-3 py-2 text-xs font-bold disabled:opacity-50"
              style={{ background: 'var(--rbr-gold)', color: 'var(--rbr-navy-dark)' }}
            >
              Enviar
            </button>
          </form>
        </div>
      )}

      <button
        onClick={() => setAberto((a) => !a)}
        aria-label="Precisa de ajuda?"
        // z-40: janelas de confirmação (z-50) ficam por cima do botão, que não cobre os botões delas.
        className={`ajuda-flutuante fixed z-40 rounded-full flex items-center justify-center font-bold ${discreto ? 'text-sm right-3 bottom-[calc(var(--faixa,0px)+12px)]' : 'text-lg right-4 bottom-24'}`}
        title="Precisa de ajuda?"
        style={
          discreto
            ? { width: 36, height: 36, background: '#FFFFFF', color: 'var(--rbr-navy)', border: '1px solid var(--rbr-border)', boxShadow: '0 2px 8px rgba(31,36,48,0.14)' }
            : { width: 52, height: 52, background: 'var(--rbr-navy)', color: '#FFFFFF', boxShadow: '0 4px 14px rgba(18,23,61,0.3)' }
        }
      >
        {aberto ? '×' : '?'}
      </button>
    </>
  )
}
