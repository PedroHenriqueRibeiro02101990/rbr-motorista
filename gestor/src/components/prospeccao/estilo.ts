// Cores e classes comuns das telas de Prospecção (as variáveis ficam em index.css).
export const AC = 'var(--ac)', AC_TEXTO = 'var(--ac-texto)', TINTA = 'var(--tinta)', LINHA = 'var(--linha)', MUDO = 'var(--mudo)'
export const cartao = 'bg-white rounded-[14px] border p-3'
export const campo = 'border rounded-[10px] px-2.5 py-2 text-[14px] bg-white'
export const notaTxt = (n: number | null) => (n == null ? '—' : (n / 10).toFixed(1).replace('.', ','))
export const MSG_WA = 'Olá, tudo bem? Aqui é da RBR Cargo, transportadora de carga fechada (truck e carreta). Posso falar com quem cuida do transporte de cargas da empresa?'
