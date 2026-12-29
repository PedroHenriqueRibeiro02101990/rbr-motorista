// Publicação de Edge Function pelo GitHub (ação manual "funcoes"). Sem dependências (Node 24).
// Modos: conferir | estado | depois
//   conferir  valida o nome, bloqueia funções sensíveis e confere que o código existe no commit informado
//   estado    lê a versão e o verify_jwt que estão no ar (API de gerenciamento) e grava em GITHUB_OUTPUT
//   depois    confere, depois do deploy, que a versão subiu +1 e que o verify_jwt não mudou
// Variáveis: FUNCAO, CODIGO_DIR (pasta com o commit), SUPABASE_FUNCOES_TOKEN, SUPABASE_PROJECT_REF,
//            VERSAO_ANTES, VERIFY_ANTES (só em "depois").
import { existsSync, appendFileSync } from 'node:fs'
import { join } from 'node:path'

const REF = process.env.SUPABASE_PROJECT_REF || 'kwscmegsfbtvlnyxougt'
const API = process.env.SUPABASE_API_URL || 'https://api.supabase.com'
const TOKEN = process.env.SUPABASE_FUNCOES_TOKEN
const FUNCAO = process.env.FUNCAO || ''
const CODIGO = process.env.CODIGO_DIR || '.'

// Funções que NUNCA saem por aqui: emissão fiscal, cancelamento, averbação, pagamento/CIOT/Repom/pedágio.
export const BLOQUEADAS = [
  /^emitir-/, /^cancelar-/, /^eventos-fiscais$/, /^sincronizar-documentos-fiscais$/, /^enviar-averbacao/,
  /^repom-/, /^efrete-/, /^nspedagio-/, /pagamento/, /pix/, /cobranca/, /boleto/, /^ciot/,
]
export const nomeValido = (n) => /^[a-z0-9][a-z0-9-]{1,60}$/.test(n)
export const bloqueada = (n) => BLOQUEADAS.some((r) => r.test(n))

const saida = (k, v) => { if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${k}=${v}\n`) }
const falha = (m) => { console.error('ERRO: ' + m); process.exit(1) }

async function ler() {
  if (!TOKEN) falha('Falta o segredo SUPABASE_FUNCOES_TOKEN.')
  const r = await fetch(`${API}/v1/projects/${REF}/functions/${FUNCAO}`, { headers: { Authorization: `Bearer ${TOKEN}` } })
  if (r.status === 404) return null
  if (!r.ok) falha(`API recusou (HTTP ${r.status}): ${(await r.text()).slice(0, 400)}. Se for 401/403, o token novo precisa de "Edge Functions: Read and write".`)
  return r.json()
}

async function main(modo) {
  if (modo === 'conferir') {
    if (!nomeValido(FUNCAO)) falha('Nome de função inválido (só letras minúsculas, números e hífen).')
    if (bloqueada(FUNCAO)) falha(`"${FUNCAO}" é de emissão, pagamento, CIOT ou Repom. Essas só saem pelo Claude do CMD, com aprovação do Pedro.`)
    if (!existsSync(join(CODIGO, 'supabase/functions', FUNCAO, 'index.ts'))) falha(`Não existe supabase/functions/${FUNCAO}/index.ts no commit informado.`)
    console.log(`Função ${FUNCAO}: nome ok, não bloqueada, código encontrado.`)
    return
  }
  if (modo === 'estado') {
    const f = await ler()
    if (!f) { console.log('Função NOVA (não existe no ar). Versão 0; será criada com verify_jwt ligado.'); saida('versao', 0); saida('verify_jwt', 'true'); saida('existe', 'nao'); return }
    const t = Number(f.updated_at); const em = t ? new Date(t < 1e12 ? t * 1000 : t).toISOString() : '?'
    console.log(`No ar: versão ${f.version}, verify_jwt=${f.verify_jwt}, status ${f.status}, atualizada em ${em}`)
    saida('versao', f.version); saida('verify_jwt', String(f.verify_jwt)); saida('existe', 'sim')
    return
  }
  if (modo === 'depois') {
    const f = await ler()
    if (!f) falha('A função não aparece no ar depois do deploy.')
    const antes = Number(process.env.VERSAO_ANTES || 0)
    console.log(`Depois: versão ${f.version}, verify_jwt=${f.verify_jwt}`)
    if (f.version <= antes) falha(`A versão não subiu (antes ${antes}, agora ${f.version}).`)
    if (String(f.verify_jwt) !== String(process.env.VERIFY_ANTES)) falha(`verify_jwt mudou de ${process.env.VERIFY_ANTES} para ${f.verify_jwt}! Corrigir já (peça ao Claude).`)
    return
  }
  falha('Uso: node scripts/funcoes.mjs conferir | estado | depois')
}

if (process.argv[1] && import.meta.url === new URL(process.argv[1], 'file://').href) await main(process.argv[2])
