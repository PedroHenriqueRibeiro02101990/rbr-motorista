// Aplica as migrations de supabase/migrations no banco "ERP RBR" pelo GitHub Actions.
// Sem dependências (Node 24). Usa a API de gerenciamento do Supabase (token pessoal), não a senha do banco.
//
// Uso:
//   node scripts/migracoes.mjs conferir          confere os arquivos novos (sem banco, sem segredo)
//   node scripts/migracoes.mjs iniciar           cria a tabela de controle e marca o histórico antigo (_baseline.txt)
//   node scripts/migracoes.mjs aplicar --ensaio  roda cada migration nova dentro de uma transação e desfaz
//   node scripts/migracoes.mjs aplicar           ensaia todas e, se todas passarem, aplica na ordem
//
// Variáveis: SUPABASE_ACCESS_TOKEN (só aplicar/iniciar), SUPABASE_PROJECT_REF (padrão: ERP RBR).
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'

const DIR = 'supabase/migrations'
const ROLLBACK = 'supabase/rollback'
const REF = process.env.SUPABASE_PROJECT_REF || 'kwscmegsfbtvlnyxougt'
const TOKEN = process.env.SUPABASE_ACCESS_TOKEN
const API = process.env.SUPABASE_API_URL || 'https://api.supabase.com' // só os testes mudam isto
const [, , modo, ...flags] = process.argv
const ensaioSo = flags.includes('--ensaio')

const sha = (t) => createHash('sha256').update(t).digest('hex')
const aspas = (t) => "'" + t.replaceAll("'", "''") + "'"
const arquivos = () => readdirSync(DIR).filter((f) => f.endsWith('.sql') && !f.startsWith('_')).sort()
const baseline = () => {
  const p = join(DIR, '_baseline.txt')
  if (!existsSync(p)) return []
  return readFileSync(p, 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
}

async function sql(query) {
  if (!TOKEN) throw new Error('Falta SUPABASE_ACCESS_TOKEN (segredo do repositório).')
  const r = await fetch(`${API}/v1/projects/${REF}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  })
  const txt = await r.text()
  if (!r.ok) throw new Error(`Banco recusou (HTTP ${r.status}): ${txt.slice(0, 800)}`)
  try { return JSON.parse(txt) } catch { return txt }
}

const temBegin = (t) => /^\s*begin\s*;/im.test(t)
const commits = (t) => (t.match(/^\s*commit\s*;/gim) || []).length

function lint(nome, texto) {
  const erros = []
  if (!/^\d{8}-\d{4}-[a-z0-9-]+\.sql$/.test(nome)) erros.push('nome fora do padrão AAAAMMDD-HHMM-assunto.sql')
  if (!existsSync(join(ROLLBACK, `rollback-${nome}`))) erros.push(`falta o rollback supabase/rollback/rollback-${nome}`)
  // JWT dentro do SQL só passa se for a chave ANON (pública por desenho: role "anon", a mesma que vai no site); service_role e qualquer outro continuam barrados.
  const jwtSecreto = (texto.match(/eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}(?:\.[A-Za-z0-9_-]+)?/g) || []).some((j) => {
    try { return JSON.parse(Buffer.from(j.split('.')[1], 'base64url').toString('utf8')).role !== 'anon' } catch { return true }
  })
  if (jwtSecreto || /sb_secret_[A-Za-z0-9]/.test(texto)) erros.push('parece ter chave/segredo dentro do SQL')
  if (commits(texto) > 1) erros.push('mais de um commit; o ensaio não consegue desfazer. Use um begin/commit só')
  if (temBegin(texto) !== (commits(texto) === 1)) erros.push('begin e commit têm que vir juntos (ou nenhum dos dois)')
  return erros
}

// Texto que de fato roda. Ensaio troca o commit por rollback.
function montar(nome, texto, { ensaio }) {
  let corpo = texto.trimEnd()
  const marca = `insert into public.migracoes_aplicadas (arquivo, sha256, origem) values (${aspas(nome)}, ${aspas(sha(texto))}, 'github') on conflict (arquivo) do nothing;`
  if (ensaio) {
    return temBegin(corpo) ? corpo.replace(/^\s*commit\s*;/im, 'rollback;') : `begin;\n${corpo}\nrollback;`
  }
  return temBegin(corpo) ? `${corpo}\n${marca}` : `begin;\n${corpo}\n${marca}\ncommit;`
}

const CRIAR = `
create table if not exists public.migracoes_aplicadas (
  arquivo text primary key,
  sha256 text not null,
  origem text not null default 'github',
  aplicada_em timestamptz not null default now()
);
alter table public.migracoes_aplicadas enable row level security;
revoke all on public.migracoes_aplicadas from anon, authenticated;
`

async function aplicadas() {
  const r = await sql('select arquivo, sha256 from public.migracoes_aplicadas')
  if (!Array.isArray(r)) throw new Error('Resposta inesperada ao ler a tabela de controle.')
  return new Map(r.map((x) => [x.arquivo, x.sha256]))
}

async function main() {
  const todos = arquivos()
  const antigos = new Set(baseline())

  if (modo === 'conferir') {
    const novos = todos.filter((f) => !antigos.has(f))
    let falhou = false
    for (const f of novos) {
      const erros = lint(f, readFileSync(join(DIR, f), 'utf8'))
      console.log(`${erros.length ? '✗' : '✓'} ${f}${erros.length ? '\n    - ' + erros.join('\n    - ') : ''}`)
      if (erros.length) falhou = true
    }
    if (!novos.length) console.log('Nenhuma migration fora do histórico antigo.')
    if (falhou) process.exit(1)
    return
  }

  if (modo === 'iniciar') {
    await sql(CRIAR)
    const sem = [...antigos].filter((f) => !todos.includes(f))
    if (sem.length) console.log('Aviso: no _baseline.txt mas sem arquivo:', sem.join(', '))
    const linhas = todos.filter((f) => antigos.has(f)).map((f) => `(${aspas(f)}, ${aspas(sha(readFileSync(join(DIR, f), 'utf8')))}, 'historico-antigo')`)
    if (linhas.length) await sql(`insert into public.migracoes_aplicadas (arquivo, sha256, origem) values ${linhas.join(',')} on conflict (arquivo) do nothing;`)
    console.log(`Tabela de controle pronta. ${linhas.length} arquivos antigos marcados como já tratados (não serão rodados).`)
    return
  }

  if (modo === 'aplicar') {
    const feitas = await aplicadas().catch((e) => {
      throw new Error(`Tabela de controle ausente ou ilegível. Rode a ação "iniciar" antes. (${e.message})`)
    })
    for (const [f, h] of feitas) {
      if (todos.includes(f) && sha(readFileSync(join(DIR, f), 'utf8')) !== h && feitas.get(f) !== h)
        console.log(`Aviso: ${f} mudou depois de aplicada. Nada será refeito; crie uma migration nova.`)
    }
    const pendentes = todos.filter((f) => !feitas.has(f) && !antigos.has(f)) // o histórico antigo nunca roda, mesmo se entrar depois do "iniciar"
    if (!pendentes.length) { console.log('Nada novo para aplicar. O banco está em dia com os arquivos.'); return }
    console.log('Pendentes, em ordem:\n' + pendentes.map((f) => '  - ' + f).join('\n'))

    const textos = new Map(pendentes.map((f) => [f, readFileSync(join(DIR, f), 'utf8')]))
    for (const f of pendentes) {
      const erros = lint(f, textos.get(f))
      if (erros.length) throw new Error(`${f}: ${erros.join('; ')}`)
    }
    // 1) ensaio de todas juntas, na ordem, numa transação só que é desfeita no fim (uma enxerga a anterior).
    // Se qualquer uma falhar, nada é aplicado.
    const semTransacao = (t) => t.replace(/^\s*begin\s*;/im, '').replace(/^\s*commit\s*;/im, '')
    await sql('begin;\n' + pendentes.map((f) => `-- ${f}\n${semTransacao(textos.get(f))}`).join('\n') + '\nrollback;')
    console.log('Ensaio ok (tudo desfeito): ' + pendentes.join(', '))
    if (ensaioSo) { console.log('Só ensaio: nada foi gravado.'); return }
    // 2) aplicar na ordem; para na primeira que falhar.
    for (const f of pendentes) {
      await sql(montar(f, textos.get(f), { ensaio: false }))
      console.log(`APLICADA: ${f}`)
    }
    return
  }

  console.error('Uso: node scripts/migracoes.mjs conferir | iniciar | aplicar [--ensaio]')
  process.exit(2)
}

main().catch((e) => { console.error('ERRO: ' + e.message); process.exit(1) })
