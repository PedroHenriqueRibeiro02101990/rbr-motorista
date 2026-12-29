// Prévia sem login (build com VITE_DEMO=true): troca o fetch do Supabase por dados inventados e abre uma sessão de mentira.
// Nada sai do navegador: o endereço do "banco" é demo.invalid e as chaves são falsas.
import { supabase } from '@rbr/shared/supabaseClient'
import { aoGravar, criar, FUNCOES, FX, reboque, RPC, USER } from './dadosDemo'

const SESSAO_FALSA = () => {
  const exp = Math.floor(Date.now() / 1000) + 86400
  const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
  const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: USER, role: 'authenticated', exp })}.demo`
  return { exp, jwt, user: { id: USER, aud: 'authenticated', email: 'demo@exemplo.invalid', app_metadata: {}, user_metadata: {} } }
}

type Linha = Record<string, unknown>
/** Filtros simples do banco (igual, lista, nulo, diferente). Coluna que a linha inventada não tem, ou outro filtro, deixa passar. */
function casa(l: Linha, coluna: string, filtro: string): boolean {
  if (!(coluna in l)) return true
  const v = String(l[coluna])
  if (filtro === 'is.null') return l[coluna] == null
  if (filtro.startsWith('eq.')) return v === filtro.slice(3)
  if (filtro.startsWith('neq.')) return v !== filtro.slice(4)
  if (filtro.startsWith('in.(')) return filtro.slice(4, -1).split(',').map((x) => x.replace(/^"|"$/g, '')).includes(v)
  if (filtro.startsWith('ilike.')) return v.toLowerCase().includes(filtro.slice(6).replace(/%/g, '').toLowerCase())
  if (filtro === 'not.is.null') return l[coluna] != null
  const cmp = /^(gte|gt|lte|lt)\.(.*)$/.exec(filtro)
  if (cmp) {
    if (l[coluna] == null) return false
    const n = Number(l[coluna]), m = Number(cmp[2]), d = Number.isFinite(n) && Number.isFinite(m) ? n - m : v.localeCompare(cmp[2])
    return cmp[1] === 'gte' ? d >= 0 : cmp[1] === 'gt' ? d > 0 : cmp[1] === 'lte' ? d <= 0 : d < 0
  }
  return true
}

/** or=(a.ilike.%x%,b.eq.1,c.in.(1,2)): basta uma condição valer. A coluna que a linha não tem não conta, senão a busca acharia tudo. */
function casaOu(l: Linha, expr: string): boolean {
  const partes = expr.replace(/^\(|\)$/g, '').match(/(?:[^,(]|\([^)]*\))+/g) ?? []
  if (!partes.every((p) => /^\w+\.(ilike|eq|in)\./.test(p))) return true
  return partes.some((p) => { const i = p.indexOf('.'), c = p.slice(0, i); return c in l && casa(l, c, p.slice(i + 1)) })
}

function ordenar(linhas: Linha[], ordem: string | null) {
  const [c, dir] = (ordem ?? '').split(',')[0].split('.')
  if (!c || !linhas.some((l) => l[c] != null)) return
  const s = dir === 'desc' ? -1 : 1
  linhas.sort((a, b) => (a[c] == null ? 1 : b[c] == null ? -1 : typeof a[c] === 'number' && typeof b[c] === 'number' ? s * (a[c] - b[c]) : s * String(a[c]).localeCompare(String(b[c]))))
}

export async function ativarDemo(): Promise<void> {
  const original = window.fetch.bind(window)
  // Foto guardada não existe na prévia: mostra um desenho no lugar do ícone de imagem quebrada.
  document.addEventListener('error', (e) => {
    const i = e.target
    if (!(i instanceof HTMLImageElement) || i.src.startsWith('data:')) return
    if (!i.src.includes('demo.invalid')) return
    const assina = i.alt.startsWith('Assinatura')
    i.src = 'data:image/svg+xml,' + encodeURIComponent(assina
      ? '<svg xmlns="http://www.w3.org/2000/svg" width="280" height="80"><path d="M20 55c20-50 35-45 30-10s20 10 30-10 20 25 35 5 20 15 40-5 35 15 85-10" fill="none" stroke="#1f2937" stroke-width="2.5"/></svg>'
      : '<svg xmlns="http://www.w3.org/2000/svg" width="420" height="280"><rect width="420" height="280" rx="14" fill="#eef1f6"/><text x="210" y="146" text-anchor="middle" font-family="sans-serif" font-size="18" fill="#6b7280">Foto do documento (exemplo)</text></svg>')
  }, true)
  const s = SESSAO_FALSA()
  const resp = (c: unknown, status = 200, extra: Record<string, string> = {}) => new Response(JSON.stringify(c), { status, headers: { 'content-type': 'application/json', ...extra } })
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url)
    if (url.hostname !== 'demo.invalid') return original(input, init)
    const metodo = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
    const cab = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined))
    if (url.pathname.startsWith('/auth/v1/user')) return resp(s.user)
    if (url.pathname.startsWith('/auth/v1/')) return resp({ access_token: s.jwt, refresh_token: 'r', expires_in: 86400, expires_at: s.exp, token_type: 'bearer', user: s.user })
    if (url.pathname.startsWith('/storage/v1/')) return resp(url.pathname.includes('/sign/') ? [] : { Key: 'demo', path: 'demo' })
    if (url.pathname.startsWith('/rest/v1/rpc/')) { const f = (RPC as Record<string, (a: unknown) => unknown>)[url.pathname.split('/').pop() ?? '']; return resp(f ? f(JSON.parse(String(init?.body ?? '{}'))) : null) }
    if (url.pathname.startsWith('/functions/v1/')) { const f = (FUNCOES as Record<string, (a: unknown) => unknown>)[url.pathname.split('/').pop() ?? '']; return resp(f ? f(JSON.parse(String(init?.body ?? '{}'))) : {}) }
    if (url.pathname.startsWith('/rest/v1/')) {
      if (metodo !== 'GET' && metodo !== 'HEAD') {
        // Gravar: muda só a memória da aba, para o cartão andar no Quadro; recarregar a página volta tudo.
        const tabela = url.pathname.split('/').pop() ?? ''
        const id = (url.searchParams.get('id') ?? '').replace(/^eq\./, '')
        if (metodo === 'POST' && ['clientes', 'cotacoes', 'documentos_financeiros'].includes(tabela)) { const nova = criar(tabela, JSON.parse(String(init?.body ?? '{}'))); return (cab.get('accept') ?? '').includes('vnd.pgrst.object') ? resp(nova, 201) : resp([nova], 201) }
        if (tabela === 'operacao_reboques') { reboque(metodo, String(url.searchParams.get('operacao_id') ?? '').replace(/^eq\./, ''), init?.body ? JSON.parse(String(init.body)) : null); return resp([], 201) }
        const alvo = ((FX as Record<string, Record<string, unknown>[]>)[url.pathname.split('/').pop() ?? ''] ?? []).find((l) => id && l.id === id)
        if (metodo === 'PATCH' && alvo) { Object.assign(alvo, JSON.parse(String(init?.body ?? '{}')), { updated_at: new Date().toISOString() }); aoGravar(url.pathname.split('/').pop() ?? '', alvo) }
        return (cab.get('accept') ?? '').includes('vnd.pgrst.object') ? resp(alvo ?? {}) : resp(alvo ? [alvo] : [], 201)
      }
      const linhas = ((FX as Record<string, Linha[]>)[url.pathname.split('/').pop() ?? ''] ?? []).filter((l) => [...url.searchParams].every(([k, v]) => (k === 'or' ? casaOu(l, v) : casa(l, k, v))))
      const total = linhas.length
      ordenar(linhas, url.searchParams.get('order'))
      const limite = Number(url.searchParams.get('limit'))
      if (limite > 0) linhas.length = Math.min(linhas.length, limite)
      const objeto = (cab.get('accept') ?? '').includes('vnd.pgrst.object')
      if (objeto) return linhas.length ? resp(linhas[0]) : resp({ code: 'PGRST116', message: 'sem linhas' }, 406)
      return resp(linhas, 200, { 'content-range': `0-${Math.max(0, linhas.length - 1)}/${total}` })
    }
    return resp({})
  }
  await supabase.auth.setSession({ access_token: s.jwt, refresh_token: 'demo' })
  const faixa = document.createElement('div')
  // a faixa da prévia não pode cobrir o pé das janelas (ex.: "Enviar e-mail" da ficha)
  document.head.append(Object.assign(document.createElement('style'), { textContent: '.fixed.inset-0{bottom:37px}:root{--faixa:37px}@media(max-width:1023px){.sticky.bottom-0{bottom:37px}}' }))
  faixa.append('Prévia, dados inventados')
  faixa.setAttribute('style', 'position:fixed;left:0;right:0;bottom:0;z-index:99999;background:#fff;border-top:1px solid #e6e8ec;color:#687082;font:500 12px/1 "IBM Plex Sans",sans-serif;text-align:center;padding:6px 8px')
  document.body.appendChild(faixa)
  const css = document.createElement('style')
  css.textContent = '[data-acoes]{bottom:12px!important}[role=status].fixed{bottom:92px!important}'
  document.head.appendChild(css)
}
