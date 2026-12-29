import { useEffect, useRef, type HTMLAttributes, type ReactNode } from 'react'
import { IconX } from '../icons-local'

// Painel que abre por cima da tela (padrão visual da Cotação): fundo desfocado, scroll do fundo travado,
// fecha SÓ no X, no botão "Fechar" e no Esc. Clicar fora NÃO fecha (fechava sem querer e perdia o que
// estava preenchido). O Esc é ignorado quando há outro modal (role="dialog") aberto por cima.
export function PainelSobreposto({
  titulo,
  cabecalho,
  onFechar,
  largura = 980,
  rodape = true,
  fixo,
  cartaoProps,
  pagina = false,
  children,
}: {
  titulo?: ReactNode
  // Conteúdo extra do cabeçalho (badge de status etc.), ao lado do título.
  cabecalho?: ReactNode
  // Chamado pelo X, pelo botão Fechar e pelo Esc; quem usa decide se pede confirmação.
  onFechar: () => void
  largura?: number
  rodape?: boolean
  // Linhas extras do cabeçalho (resumo, navegação). O cabeçalho rola junto com o painel (não é fixo).
  fixo?: ReactNode
  cartaoProps?: HTMLAttributes<HTMLDivElement>
  // Modo página (visual aprovado da Cotação): ocupa a tela toda, sem fundo escuro nem desfoque. O conteúdo e o fechamento são os mesmos.
  pagina?: boolean
  children: ReactNode
}) {
  const fecharRef = useRef(onFechar)
  useEffect(() => {
    fecharRef.current = onFechar
  })

  useEffect(() => {
    const overflowAnterior = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = overflowAnterior
    }
  }, [])

  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return
      fecharRef.current()
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [])

  return (
    <div
      className={pagina ? 'fixed top-0 right-0 bottom-0 left-0 z-30 flex items-start justify-center overflow-y-auto px-0 pt-0 pb-0 md:px-7 md:py-6' : 'fixed inset-0 z-40 flex items-start justify-center overflow-y-auto px-0 pt-8 pb-0 md:px-3 md:py-10'}
      style={pagina ? { background: 'var(--rbr-canvas)' } : undefined}
    >
      {/* O desfoque fica numa camada separada: no elemento que rola, ele prendia as janelas de confirmação ao topo do painel (abriam fora da tela). */}
      {!pagina && <div aria-hidden className="fixed inset-0" style={{ background: 'rgba(15, 23, 42, 0.45)', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' }} />}
      <div
        {...cartaoProps}
        className={pagina ? 'w-full p-[18px] md:p-0 flex flex-col gap-4 min-h-full md:min-h-0' : 'relative w-full border md:rounded-[20px] p-[18px] flex flex-col gap-4 min-h-full md:min-h-0 md:my-auto'}
        style={pagina ? { background: 'var(--rbr-canvas)', maxWidth: Math.max(largura, 1180) } : {
          borderColor: 'var(--rbr-border)',
          background: 'var(--rbr-canvas)',
          boxShadow: '0 12px 40px rgba(28,37,89,0.18)',
          maxWidth: largura,
        }}
      >
        {/* O cabeçalho rola junto com o conteúdo (não fica fixo): nada cobre o início da tela. Fechar: X aqui, botão Fechar no fim e Esc. */}
        <div className="-mx-[18px] -mt-[18px] px-[18px] pt-[18px] pb-3 md:rounded-t-[20px] flex flex-col gap-2.5 border-b" style={{ borderColor: 'var(--rbr-border)', background: 'var(--rbr-canvas)' }}>
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2.5 flex-wrap">
            <button type="button" onClick={onFechar} className="md:hidden text-xs font-bold px-2.5 py-1.5 rounded-lg border" style={{ borderColor: 'var(--rbr-border)' }}>
              ‹ Voltar
            </button>
            {titulo != null && <div className="text-[20px] font-extrabold text-[color:var(--rbr-navy-dark)]">{titulo}</div>}
            {cabecalho}
          </div>
          <button
            type="button"
            onClick={onFechar}
            aria-label="Fechar"
            className="w-7 h-7 rounded-lg hidden md:flex items-center justify-center flex-shrink-0"
            style={{ background: 'var(--rbr-muted-bg)', color: 'var(--rbr-muted)' }}
          >
            <IconX width={14} height={14} />
          </button>
        </div>
        {fixo}
        </div>
        {children}
        {rodape && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onFechar}
              className="text-xs font-bold px-4 py-2 rounded-lg border"
              style={{ borderColor: 'var(--rbr-border)' }}
            >
              Fechar
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
