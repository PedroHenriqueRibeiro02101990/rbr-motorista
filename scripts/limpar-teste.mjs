// Limpa os registros e arquivos de TESTE do login testador (Muse), pelo GitHub Actions (banco > limpar-teste-ensaio | limpar-teste).
//   ensaio: lista o que sairia (banco e arquivos). Nada é apagado.
//   apagar: apaga o banco (testador_limpeza_apagar) e, só se isso deu certo, os arquivos do Storage pela API.
// Usa a API de gerenciamento do Supabase (token pessoal) para o SQL e para ler a chave de serviço do Storage; nada é impresso.
const REF = process.env.SUPABASE_PROJECT_REF || 'kwscmegsfbtvlnyxougt'
const TOKEN = process.env.SUPABASE_ACCESS_TOKEN
const API = process.env.SUPABASE_API_URL || 'https://api.supabase.com'
const modo = process.argv[2] // ensaio | apagar
const numeracao = process.argv.includes('--numeracao')
if (!['ensaio', 'apagar'].includes(modo)) { console.error('Uso: node scripts/limpar-teste.mjs ensaio|apagar [--numeracao]'); process.exit(2) }
if (!TOKEN) { console.error('Falta SUPABASE_ACCESS_TOKEN.'); process.exit(1) }
const h = { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' }
async function sql(query) {
  const r = await fetch(`${API}/v1/projects/${REF}/database/query`, { method: 'POST', headers: h, body: JSON.stringify({ query }) })
  const t = await r.text(); if (!r.ok) throw new Error(`Banco recusou (HTTP ${r.status}): ${t.slice(0, 600)}`)
  return JSON.parse(t)
}
const quadro = (rows) => rows.map((x) => `  ${String(x.tabela).padEnd(34)} ${x.linhas}`).join('\n')
try {
  const arquivos = await sql('select bucket, nome from public.testador_limpeza_arquivos()')
  console.log(`Arquivos de teste no Storage: ${arquivos.length}`)
  const rows = await sql(`select * from public.testador_limpeza_apagar(${modo === 'apagar'}, ${modo === 'apagar' && numeracao})`)
  console.log((modo === 'apagar' ? 'APAGADO no banco:\n' : 'ENSAIO (nada apagado):\n') + quadro(rows))
  if (modo === 'apagar' && arquivos.length) {
    // chave de serviço lida na hora, usada só aqui e nunca escrita no log
    const keys = await (await fetch(`${API}/v1/projects/${REF}/api-keys?reveal=true`, { headers: h })).json()
    const svc = Array.isArray(keys) ? keys.find((k) => k.name === 'service_role')?.api_key : null
    if (!svc) throw new Error('Não achei a chave de serviço para apagar os arquivos. O banco já foi limpo; apague os arquivos de testador_limpeza_arquivos() depois.')
    const porBucket = new Map(); for (const a of arquivos) porBucket.set(a.bucket, [...(porBucket.get(a.bucket) ?? []), a.nome])
    for (const [bucket, nomes] of porBucket) {
      const r = await fetch(`https://${REF}.supabase.co/storage/v1/object/${bucket}`, { method: 'DELETE', headers: { Authorization: `Bearer ${svc}`, apikey: svc, 'Content-Type': 'application/json' }, body: JSON.stringify({ prefixes: nomes }) })
      if (!r.ok) throw new Error(`Storage recusou (${bucket}, HTTP ${r.status}).`)
      console.log(`Arquivos apagados em ${bucket}: ${nomes.length}`)
    }
  }
} catch (e) { console.error('ERRO: ' + e.message); process.exit(1) }
