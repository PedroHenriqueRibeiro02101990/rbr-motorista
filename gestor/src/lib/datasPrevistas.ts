// Datas previstas de coleta e entrega da operação (operacoes.coleta_prevista / entrega_prevista).
// O CIOT usa as duas como início e fim da viagem. Sem React e sem rede, para testar com node --test.

// timestamptz -> valor de <input type="datetime-local"> (horário local)
export const paraInput = (v: string | null | undefined, fusoMin = new Date().getTimezoneOffset()) =>
  v ? new Date(new Date(v).getTime() - fusoMin * 60000).toISOString().slice(0, 16) : ''
export const doInput = (v: string) => (v ? new Date(v).toISOString() : null)

export function validarDatasPrevistas(coleta: string, entrega: string, agora = new Date()): string | null {
  if (!coleta && !entrega) return null
  if (!coleta || !entrega) return 'Informe a coleta e a entrega previstas, ou deixe as duas em branco.'
  const c = new Date(coleta).getTime()
  const e = new Date(entrega).getTime()
  if (!Number.isFinite(c) || !Number.isFinite(e)) return 'Data inválida.'
  if (e <= c) return 'A entrega prevista precisa ser depois da coleta prevista.'
  if (e < agora.getTime()) return 'A entrega prevista já passou.'
  return null
}

/** Entrega sugerida a partir da coleta (valor do campo): 3 h para carregar e 500 km por dia de estrada, em hora cheia e horário comercial. */
export function sugerirEntrega(coleta: string, km: number | null): string {
  const d = new Date(coleta)
  if (!Number.isFinite(d.getTime())) return ''
  const k = km && km > 0 ? km : 500
  const dias = Math.floor(k / 500), resto = k - dias * 500
  d.setTime(d.getTime() + dias * 86_400_000 + (3 + resto / 60) * 3_600_000)
  if (d.getMinutes() > 0) d.setHours(d.getHours() + 1, 0, 0, 0)
  if (d.getHours() >= 18) { d.setDate(d.getDate() + 1); d.setHours(8, 0, 0, 0) }
  else if (d.getHours() < 8) d.setHours(8, 0, 0, 0)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}
