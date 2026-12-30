// Liga e desliga o e-mail enviado por PESSOA (ficha e Conversas), pelo GitHub Actions, sem depender do Vercel. Passo a passo: docs/CHAVES-EQUIPE.md
// Só mexe em duas chaves, as duas das pessoas. As do robô (envio, leitura, modo teste, aprovação) não são alcançáveis por aqui.
import { pathToFileURL } from 'node:url'

const LIGADO = 'PROSPECCAO_ENVIO_FICHA_LIBERADO', TESTE = 'PROSPECCAO_MODO_TESTE_PESSOA'
export const PASSOS = {
  'ver': {},
  '1 - ligar em teste': { [TESTE]: 'sim', [LIGADO]: 'sim' },
  '2 - tirar do teste (vai para o cliente)': { [TESTE]: 'nao' },
  'voltar para teste': { [TESTE]: 'sim' },
  'desligar': { [LIGADO]: 'nao', [TESTE]: 'sim' },
}

// Uma transação só: ou muda tudo que o passo pede, ou nada.
export function montarSql(passo) {
  const muda = PASSOS[passo]
  if (!muda) throw new Error(`Passo desconhecido: ${passo}`)
  const ver = `select chave, valor #>> '{}' as valor from public.parametros_sistema where chave in ('${LIGADO}', '${TESTE}', 'PROSPECCAO_ENVIO_LIBERADO', 'PROSPECCAO_MODO_TESTE') order by chave`
  if (!Object.keys(muda).length) return ver + ';'
  const travas = [`if (select count(*) from public.parametros_sistema where chave in ('${LIGADO}', '${TESTE}')) <> 2 then raise exception 'Falta aplicar a migration 20261230-1200 (ação banco).'; end if;`]
  if (muda[LIGADO] === 'sim' || muda[TESTE] === 'nao') travas.push(`if not exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'comercial_caixa_minha') then raise exception 'Falta aplicar a migration 20261230-1100, que separa a caixa de cada pessoa.'; end if;`)
  if (muda[TESTE] === 'nao') travas.push(`if (select valor #>> '{}' from public.parametros_sistema where chave = '${LIGADO}') is distinct from 'sim' then raise exception 'Faça antes o passo 1 (ligar em teste) e mande um e-mail de teste.'; end if;`)
  const updates = Object.entries(muda).map(([c, v]) => `update public.parametros_sistema set valor = '"${v}"'::jsonb where chave = '${c}' and valor is distinct from '"${v}"'::jsonb;`)
  return `begin;\ndo $$ begin\n${travas.join('\n')}\nend $$;\n${updates.join('\n')}\ncommit;\n${ver};`
}

export function explicar(linhas) {
  const v = Object.fromEntries(linhas.map((l) => [l.chave, l.valor]))
  const pessoa = v[LIGADO] !== 'sim' ? 'DESLIGADO' : v[TESTE] === 'nao' ? 'LIGADO, vai para o cliente' : 'LIGADO em teste, só para os endereços de teste'
  const robo = v.PROSPECCAO_ENVIO_LIBERADO !== 'sim' ? 'DESLIGADO' : v.PROSPECCAO_MODO_TESTE === 'sim' ? 'LIGADO em teste' : 'LIGADO, vai para empresas'
  return `E-mail enviado por pessoa: ${pessoa}\nRobô de e-mails (esta ação não mexe nele): ${robo}`
}

async function main() {
  const token = process.env.SUPABASE_ACCESS_TOKEN
  if (!token) throw new Error('Falta SUPABASE_ACCESS_TOKEN (segredo do repositório).')
  const r = await fetch(`https://api.supabase.com/v1/projects/${process.env.SUPABASE_PROJECT_REF || 'kwscmegsfbtvlnyxougt'}/database/query`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ query: montarSql(process.env.PASSO ?? 'ver') }),
  })
  const txt = await r.text()
  if (!r.ok) throw new Error(`Banco recusou (HTTP ${r.status}), nada mudou: ${txt.slice(0, 500)}`)
  const linhas = JSON.parse(txt)
  if (!Array.isArray(linhas) || !linhas.length) throw new Error('O banco respondeu sem o estado das chaves. Rode "ver" para conferir.')
  console.log(explicar(linhas))
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => { console.error('ERRO: ' + e.message); process.exit(1) })
