// Máscara para logins de teste (hoje só 'auditor', o do Muse): CPF, telefone, e-mail e chave de NF-e saem do navegador já cortados.
// Sem React e sem rede. Fica ligada só quando o app chama ativarMascaraTeste(); para a equipe nada muda.
// Limite honesto: é feita no cliente (na resposta da API, antes da tela). Quem abrir o painel do navegador de um login de teste ainda
// vê os dados no tráfego. Tirar do banco de verdade pede views com máscara por papel (outra migration, a decidir).
let ligada = false
export const ativarMascaraTeste = (v: boolean) => { ligada = v }
export const mascaraTesteLigada = () => ligada

const soDigitos = (s: string) => s.replace(/\D/g, '')

export function mascararTexto(chave: string, valor: string): string {
  const k = chave.toLowerCase()
  const d = soDigitos(valor)
  if (/^(cpf|.*_cpf|cpf_.*)$/.test(k) && d.length === 11) return `${d.slice(0, 3)}.•••.•••-${d.slice(9)}`
  if (/chave/.test(k) && d.length === 44) return `${d.slice(0, 4)}••••••••••••••••••••••••••••••••••${d.slice(-4)}`
  if (/(^|_)(celular|telefone|whatsapp|fone)\d*($|_)/.test(k) && d.length >= 10) return `(${d.slice(-11, -9) || '••'}) •••••-${d.slice(-4)}`
  if (/email/.test(k) && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(valor.trim())) {
    const [u, dom] = valor.trim().split('@')
    return `${u.slice(0, 2)}•••@${dom}`
  }
  return valor
}

export function mascararLinhas<T>(dado: T): T {
  if (Array.isArray(dado)) return dado.map((x) => mascararLinhas(x)) as unknown as T
  if (dado && typeof dado === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(dado as Record<string, unknown>)) {
      out[k] = typeof v === 'string' ? mascararTexto(k, v) : mascararLinhas(v)
    }
    return out as T
  }
  return dado
}

// fetch do cliente do Supabase: só mexe em resposta JSON das consultas (/rest/v1/) e só com a máscara ligada.
export function fetchComMascara(base: typeof fetch): typeof fetch {
  return async (input, init) => {
    const res = await base(input, init)
    if (!ligada) return res
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (!url.includes('/rest/v1/') || !(res.headers.get('content-type') ?? '').includes('json')) return res
    try {
      const corpo = mascararLinhas(await res.clone().json())
      const h = new Headers(res.headers)
      h.delete('content-length')
      return new Response(JSON.stringify(corpo), { status: res.status, statusText: res.statusText, headers: h })
    } catch {
      return res
    }
  }
}
