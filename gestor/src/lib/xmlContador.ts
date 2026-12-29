// Regra do Pedro (22/12/2026): no primeiro dia útil do mês, mandar ao contador os XMLs de todos os CT-e emitidos no mês anterior.
// Regras puras, usadas por XmlsContador.

/** Mês anterior a uma data AAAA-MM-DD, no formato AAAA-MM. */
export function mesAnterior(dia: string): string {
  const [a, m] = dia.split('-').map(Number)
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`
}

/** Primeiro dia útil do mês AAAA-MM: pula sábado, domingo e feriado. */
export function primeiroDiaUtil(mes: string, feriados: Set<string>): string {
  const [a, m] = mes.split('-').map(Number)
  for (let d = 1; ; d++) {
    const data = new Date(Date.UTC(a, m - 1, d)), iso = data.toISOString().slice(0, 10)
    if (![0, 6].includes(data.getUTCDay()) && !feriados.has(iso)) return iso
  }
}

/** Qual mês está devendo hoje: do primeiro dia útil em diante, até alguém marcar que enviou. */
export function mesDevendo(hoje: string, feriados: Set<string>, ultimoEnviado: string | null): string | null {
  const mes = mesAnterior(hoje)
  if (hoje < primeiroDiaUtil(hoje.slice(0, 7), feriados)) return null
  return ultimoEnviado && ultimoEnviado >= mes ? null : mes
}

/** O mês do CT-e vem da chave de acesso (posições 3 a 6 = AAMM), porque a data de emissão nem sempre está gravada. */
export const mesDaChave = (chave: string | null | undefined): string | null => {
  const m = /^\d{2}(\d{2})(0[1-9]|1[0-2])\d{38}$/.exec(chave ?? '')
  return m ? `20${m[1]}-${m[2]}` : null
}
