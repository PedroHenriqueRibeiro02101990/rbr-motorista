// Limpa os registros e arquivos de TESTE do login testador (Muse), pelo GitHub Actions (banco > limpar-teste-ensaio | limpar-teste).
//   ensaio: lista o que sairia (banco e arquivos). Nada é apagado.
//   apagar: apaga o banco (testador_limpeza_apagar) e, só se isso deu certo, manda o banco chamar a função limpar-arquivos-teste, que apaga os arquivos do Storage.
// Usa só a API de gerenciamento do Supabase (token com permissão de banco) para rodar SQL; nada é impresso.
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
    // O banco chama a Edge Function limpar-arquivos-teste (a chave de serviço fica lá dentro, nunca no GitHub). Aqui só esperamos a lista esvaziar.
    await sql('select public.testador_limpeza_arquivos_chamar()')
    let restam = arquivos.length
    for (let i = 0; i < 12 && restam > 0; i++) {
      await new Promise((r) => setTimeout(r, 5000))
      restam = (await sql('select count(*)::int as n from public.testador_limpeza_arquivos()'))[0].n
    }
    if (restam > 0) throw new Error(`Ainda restam ${restam} arquivos de teste no Storage. A função limpar-arquivos-teste está publicada? O banco já foi limpo.`)
    console.log(`Arquivos de teste apagados do Storage: ${arquivos.length}`)
  }
} catch (e) { console.error('ERRO: ' + e.message); process.exit(1) }
