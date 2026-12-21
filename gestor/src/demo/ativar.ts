// Prévia sem login (build com VITE_DEMO=true): troca o fetch do Supabase por dados inventados e abre uma sessão de mentira.
// Nada sai do navegador: o endereço do "banco" é demo.invalid e as chaves são falsas.
import { supabase } from '@rbr/shared/supabaseClient'
import { FX, RPC, USER } from './dadosDemo'

const SESSAO_FALSA = () => {
  const exp = Math.floor(Date.now() / 1000) + 86400
  const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
  const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: USER, role: 'authenticated', exp })}.demo`
  return { exp, jwt, user: { id: USER, aud: 'authenticated', email: 'demo@exemplo.invalid', app_metadata: {}, user_metadata: {} } }
}

export async function ativarDemo(): Promise<void> {
  const original = window.fetch.bind(window)
  const s = SESSAO_FALSA()
  const resp = (c: unknown, status = 200, extra: Record<string, string> = {}) => new Response(JSON.stringify(c), { status, headers: { 'content-type': 'application/json', ...extra } })
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url)
    if (url.hostname !== 'demo.invalid') return original(input, init)
    const metodo = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
    const cab = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined))
    if (url.pathname.startsWith('/auth/v1/user')) return resp(s.user)
    if (url.pathname.startsWith('/auth/v1/')) return resp({ access_token: s.jwt, refresh_token: 'r', expires_in: 86400, expires_at: s.exp, token_type: 'bearer', user: s.user })
    if (url.pathname.startsWith('/rest/v1/rpc/')) { const f = (RPC as Record<string, () => unknown>)[url.pathname.split('/').pop() ?? '']; return resp(f ? f() : null) }
    if (url.pathname.startsWith('/rest/v1/')) {
      if (metodo !== 'GET' && metodo !== 'HEAD') return resp([], 201) // gravar: aceita e esquece (prévia)
      const linhas = (FX as Record<string, unknown[]>)[url.pathname.split('/').pop() ?? ''] ?? []
      const objeto = (cab.get('accept') ?? '').includes('vnd.pgrst.object')
      if (objeto) return linhas.length ? resp(linhas[0]) : resp({ code: 'PGRST116', message: 'sem linhas' }, 406)
      return resp(linhas, 200, { 'content-range': `0-${Math.max(0, linhas.length - 1)}/${linhas.length}` })
    }
    return resp({})
  }
  await supabase.auth.setSession({ access_token: s.jwt, refresh_token: 'demo' })
  const faixa = document.createElement('div')
  faixa.textContent = 'PRÉVIA COM DADOS INVENTADOS · nada é gravado · sem login'
  faixa.setAttribute('style', 'position:fixed;left:0;right:0;bottom:0;z-index:99999;background:#B8863B;color:#fff;font:600 12px/1 "IBM Plex Sans",sans-serif;text-align:center;padding:7px 8px;pointer-events:none')
  document.body.appendChild(faixa)
}
