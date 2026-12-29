// Liga (ou desliga) o login da ponte do FreeLLM do Muse, pelo GitHub Actions. Passo a passo: docs/FREELLM-NO-MUSE-2026-12-23.md
// Só mexe em UMA linha de public.pessoas: a do e-mail abaixo, com o papel agente_muse (que só recebe pedido de primeiro contato). Nenhuma chave nem senha passa por aqui.
import { pathToFileURL } from 'node:url'

export const EMAIL = 'muse.freellm@rbrcargo.com.br'
export const ACOES = ['ver', 'ligar', 'desligar']

const ver = `select (select count(*) from pg_enum e join pg_type t on t.oid = e.enumtypid where t.typname = 'papel_pessoa' and e.enumlabel = 'agente_muse') as papel_existe,
  (select count(*) from auth.users where lower(email) = '${EMAIL}') as login_existe,
  (select count(*) from public.pessoas where papel::text = 'agente_muse') as ligados,
  (select count(*) from public.pessoas p join auth.users u on u.id = p.auth_user_id where p.papel::text = 'agente_muse' and lower(u.email) = '${EMAIL}') as ligado_ao_login`

// Uma transação só. O valor do papel precisa já estar gravado (ação "aplicar" do banco antes); por isso este passo NÃO é uma migration.
export function montarSql(acao) {
  if (!ACOES.includes(acao)) throw new Error(`Ação desconhecida: ${acao}`)
  if (acao === 'ver') return ver + ';'
  if (acao === 'desligar') return `begin;\ndelete from public.pessoas where papel::text = 'agente_muse' and lower(email) = '${EMAIL}';\ncommit;\n${ver};`
  return `begin;
do $$
declare v_uid uuid;
begin
  if not exists (select 1 from pg_enum e join pg_type t on t.oid = e.enumtypid where t.typname = 'papel_pessoa' and e.enumlabel = 'agente_muse') then
    raise exception 'Falta aplicar a migration 20261230-1300 (Actions > banco > aplicar).'; end if;
  select id into v_uid from auth.users where lower(email) = '${EMAIL}';
  if v_uid is null then raise exception 'Crie primeiro o usuário ${EMAIL} em Supabase > Authentication > Add user (Auto Confirm User).'; end if;
  if exists (select 1 from public.pessoas where auth_user_id = v_uid) then return; end if;
  insert into public.pessoas (nome, email, papel, auth_user_id) values ('Ponte FreeLLM (Muse)', '${EMAIL}', 'agente_muse'::public.papel_pessoa, v_uid);
end $$;
commit;
${ver};`
}

export function explicar(l) {
  const sim = (n) => (Number(n) > 0 ? 'sim' : 'não')
  return `Papel agente_muse existe no banco: ${sim(l.papel_existe)}\nLogin ${EMAIL} criado em Authentication: ${sim(l.login_existe)}\nLogin ligado à ponte (pessoas): ${sim(l.ligado_ao_login)}${Number(l.ligados) > 1 ? '\nATENÇÃO: há mais de uma pessoa com o papel agente_muse.' : ''}`
}

async function main() {
  const token = process.env.SUPABASE_ACCESS_TOKEN
  if (!token) throw new Error('Falta SUPABASE_ACCESS_TOKEN (segredo do repositório).')
  const r = await fetch(`https://api.supabase.com/v1/projects/${process.env.SUPABASE_PROJECT_REF || 'kwscmegsfbtvlnyxougt'}/database/query`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ query: montarSql(process.env.ACAO ?? 'ver') }),
  })
  const txt = await r.text()
  if (!r.ok) throw new Error(`Banco recusou (HTTP ${r.status}), nada mudou: ${txt.slice(0, 500)}`)
  const linhas = JSON.parse(txt)
  if (!Array.isArray(linhas) || !linhas.length) throw new Error('O banco respondeu sem o estado. Rode "ver" para conferir.')
  console.log(explicar(linhas[0]))
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => { console.error('ERRO: ' + e.message); process.exit(1) })
