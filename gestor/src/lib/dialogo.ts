// Pergunta dentro do sistema, no lugar das caixas do navegador (que somem em algumas janelas e deixam o botão "morto").
// Uma por vez, Esc e clique fora valem "não". Devolve a resposta quando a pessoa escolhe.
type Opcoes = { sim?: string; nao?: string; perigo?: boolean }

function abrir(texto: string, o: Opcoes, campo: { minimo: number; valor?: string } | null): Promise<string | null> {
  return new Promise((responder) => {
    const [titulo, ...resto] = texto.split(/\n+/)
    const d = document.createElement('dialog')
    d.setAttribute('aria-label', titulo)
    d.style.cssText = 'margin:auto;border:1px solid var(--linha);border-radius:18px;padding:22px;width:min(460px,calc(100vw - 32px));max-height:80dvh;overflow:auto;color:var(--tinta);background:#fff;box-shadow:0 24px 60px rgba(31,36,48,.25);font-family:"IBM Plex Sans",sans-serif'
    const el = <K extends keyof HTMLElementTagNameMap>(tag: K, css: string, conteudo = '') => {
      const e = document.createElement(tag)
      e.style.cssText = css
      e.textContent = conteudo
      return e
    }
    d.append(el('div', 'font-size:16px;font-weight:600;line-height:1.35', titulo))
    for (const linha of resto) d.append(el('p', 'margin:8px 0 0;font-size:14px;line-height:1.5;color:var(--mudo)', linha))
    const entrada = campo ? el('input', 'margin-top:14px;width:100%;min-height:44px;border:1px solid var(--linha);border-radius:10px;padding:0 12px;font:inherit;font-size:15px') : null
    if (entrada) {
      entrada.setAttribute('aria-label', titulo)
      entrada.value = campo?.valor ?? ''
      d.append(entrada)
    }
    const pe = el('div', 'display:flex;justify-content:flex-end;flex-wrap:wrap;gap:8px;margin-top:20px')
    const base = 'min-height:42px;padding:0 18px;border-radius:10px;font:inherit;font-size:14px;font-weight:600;cursor:pointer;'
    const nao = el('button', `${base}border:1px solid var(--linha);background:#fff;color:var(--tinta)`, o.nao ?? 'Cancelar')
    const sim = el('button', `${base}border:0;background:${o.perigo ? '#b42318' : 'var(--ac)'};color:#fff`, o.sim ?? 'Confirmar')
    const conferir = () => { if (entrada && campo) { sim.disabled = entrada.value.trim().length < campo.minimo; sim.style.opacity = sim.disabled ? '.5' : '1' } }
    pe.append(nao, sim)
    d.append(pe)
    const fechar = (r: string | null) => { d.close(); d.remove(); responder(r) }
    nao.type = sim.type = 'button'
    nao.onclick = () => fechar(null)
    sim.onclick = () => fechar(entrada ? entrada.value.trim() : 'sim')
    entrada?.addEventListener('input', conferir)
    entrada?.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !sim.disabled) sim.click() })
    // Esc fecha só a pergunta, não a janela que está por baixo.
    d.addEventListener('keydown', (e) => e.stopPropagation())
    d.addEventListener('cancel', (e) => { e.preventDefault(); fechar(null) })
    d.addEventListener('click', (e) => { if (e.target === d) fechar(null) })
    document.body.append(d)
    d.showModal()
    conferir()
    ;(entrada ?? sim).focus()
  })
}

/** Sim ou não. A primeira linha do texto é a pergunta. */
export const confirmar = async (texto: string, o: Opcoes = {}): Promise<boolean> => (await abrir(texto, o, null)) !== null
/** Pede um texto curto (ex.: motivo). Devolve null se a pessoa desistir. */
export const perguntar = (texto: string, o: Opcoes & { minimo?: number; valor?: string } = {}): Promise<string | null> => abrir(texto, o, { minimo: o.minimo ?? 3, valor: o.valor })
