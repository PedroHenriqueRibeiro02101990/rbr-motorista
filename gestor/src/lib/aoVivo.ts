// Uma tela mudou, as outras acompanham. O registro mora em um lugar só (o banco); as telas só releem.
// Quem mexeu vê na hora, em qualquer aba do navegador; os colegas veem em até 1 minuto (ou ao voltar para a aba).
import { useEffect, useRef } from 'react'

const EVENTO = 'rbr-mudou'
const canal = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(EVENTO)

/** Chamar depois de gravar qualquer coisa do Comercial. */
export function avisarMudanca() {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(EVENTO))
  canal?.postMessage(1)
}

/** Relê a tela quando algo muda aqui, em outra aba, a cada minuto e ao voltar para a janela. Não faz a primeira leitura. */
export function useAoVivo(recarregar: () => void, ms = 60_000) {
  const f = useRef(recarregar)
  useEffect(() => { f.current = recarregar })
  useEffect(() => {
    let espera: ReturnType<typeof setTimeout> | undefined
    const ler = () => { clearTimeout(espera); espera = setTimeout(() => f.current(), 150) } // várias gravações juntas viram uma leitura
    const seVisivel = () => { if (document.visibilityState === 'visible') ler() }
    const t = setInterval(seVisivel, ms)
    window.addEventListener(EVENTO, ler)
    canal?.addEventListener('message', ler)
    document.addEventListener('visibilitychange', seVisivel)
    return () => { clearTimeout(espera); clearInterval(t); window.removeEventListener(EVENTO, ler); canal?.removeEventListener('message', ler); document.removeEventListener('visibilitychange', seVisivel) }
  }, [ms])
}
