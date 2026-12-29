// node --test supabase/functions/_shared/caixaDeCadaUm.test.ts
// Prova (PGlite) a migration 20261230-1100 em cima das migrations reais: ninguém lê a caixa do outro, nem sendo gestor, por função ou direto na tabela.
// Sem @electric-sql/pglite instalado o teste é ignorado (a CI não o tem). Nomes e endereços de cliente são inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

type Db = { exec(sql: string): Promise<unknown>; query(sql: string, p?: unknown[]): Promise<{ rows: Record<string, unknown>[] }> };
let PGlite: (new () => Db) | null = null;
try { PGlite = (await import("@electric-sql/pglite" as string)).PGlite; } catch { PGlite = null; }
const ler = (c: string) => readFileSync(new URL(`../../${c}`, import.meta.url), "utf8");
const NOME = "20261230-1100-caixa-de-cada-um-e-liberacao.sql";
const corte = (t: string, de: string, ate: string) => { const i = t.indexOf(de); assert.ok(i >= 0, de); return t.slice(i, t.indexOf(ate, i) + ate.length); };

const PEDRO = "00000000-0000-4000-8000-000000000001", COMERCIAL = "00000000-0000-4000-8000-000000000002", OPERACAO = "00000000-0000-4000-8000-000000000003", VEND = "00000000-0000-4000-8000-000000000004";
const RLS = ["prospeccao_mensagens", "prospeccao_respostas", "prospeccao_avisos", "prospeccao_modelos", "prospeccao_rampa", "prospeccao_jornada", "prospeccao_destinos_teste", "prospeccao_respostas_config", "prospeccao_sugestoes", "prospeccao_empresas", "prospeccao_contatos", "prospeccao_bloqueio", "prospeccao_emails", "prospeccao_conversas", "prospeccao_caixa_mensagens", "prospeccao_caixa_acoes", "prospeccao_toques", "parametros_sistema"];

async function montar(): Promise<Db> {
  const db = new PGlite!();
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create function auth.role() returns text language sql as $$ select null::text $$;
    create table pessoas(id uuid primary key default gen_random_uuid(), nome text, papel text, email text, celular text, deleted_at timestamptz);
    create table parametros_sistema(chave text primary key, valor jsonb, descricao text);
    create table auditoria_log(pessoa_id_ator uuid, papel text, acao text, entidade text, dado_antes jsonb, dado_depois jsonb);
    create table cotacoes(id uuid); create table leads(id uuid primary key); create table clientes(id uuid, cnpj text, email text, deleted_at timestamptz);
    create schema storage; create table storage.objects(bucket_id text, name text, metadata jsonb); alter table storage.objects enable row level security;
    create function storage.foldername(n text) returns text[] language sql as $$ select (string_to_array(n,'/'))[1:array_length(string_to_array(n,'/'),1)-1] $$;
    create table prospeccao_respostas(id uuid primary key default gen_random_uuid(), corpo text);
    create table prospeccao_empresas(id uuid primary key default gen_random_uuid(), cnpj text);
    create table prospeccao_base(cnpj text primary key, razao_social text, nome_fantasia text, municipio text, uf text, segmento_rbr text, porte text, pontuacao int, classe text, telefone1 text, telefone2 text, whatsapp text, melhor_email text, email text, site_encontrado text, veiculo_provavel text);
    create table prospeccao_nao_contatar(tipo text, valor text, motivo text, pessoa_id uuid); create table prospeccao_bloqueio(tipo text, valor text);
    create table prospeccao_mensagens(id int, status text, corpo text); create table prospeccao_avisos(id int, texto text);
    create table prospeccao_modelos(id int); create table prospeccao_rampa(id int); create table prospeccao_jornada(id int); create table prospeccao_destinos_teste(id int); create table prospeccao_respostas_config(id int); create table prospeccao_sugestoes(id int); create table prospeccao_contatos(id int); create table prospeccao_caixa_acoes(id int);
    create table prospeccao_trabalho(cnpj text primary key, status text, responsavel_id uuid, reservada_em timestamptz default now(), retornar_em timestamptz, tentativas int default 0, ultimo_toque_em timestamptz, lead_id uuid, atualizado_em timestamptz default now());
    create table prospeccao_toques(cnpj text, pessoa_id uuid, canal text, resultado text, anotacao text, criado_em timestamptz default now());
    create table prospeccao_caixas(id uuid primary key default gen_random_uuid(), endereco text, papel text, ativa boolean, limite_diario int default 50, parada_motivo text, segredo_senha text default 's', modo_caixa_completa boolean default false);
    create table prospeccao_conversas(id uuid primary key default gen_random_uuid(), empresa_id uuid, caixa_id uuid not null, assunto text, thread_raiz text, status text, ultima_mensagem_em timestamptz default now(), nao_lidas int default 0, encerrada_em timestamptz);
    create table prospeccao_emails(id uuid primary key default gen_random_uuid(), conversa_id uuid not null, caixa_id uuid not null, direcao text, message_id text, in_reply_to text, referencias text, de text default '', para text default '', cc text, assunto text default '', corpo_texto text, recebido_em timestamptz default now(), lido boolean default false, status_envio text, aprovado_por uuid, aprovado_em timestamptz, erro text, anexos jsonb default '[]', criado_em timestamptz default now());
    create function current_pessoa_id() returns uuid language sql stable as $$ select nullif(current_setting('t.eu', true), '')::uuid $$;
    create function current_papel() returns text language sql stable security definer as $$ select papel from pessoas where id = current_pessoa_id() $$;
    create function prospeccao_eh_pedro() returns boolean language sql stable security definer as $$ select coalesce((select valor #>> '{}' = current_pessoa_id()::text from parametros_sistema where chave = 'PROSPECCAO_ADMIN_PESSOA_ID'), false) $$;
    create function central_eh_admin() returns boolean language sql stable security definer as $$ select prospeccao_eh_pedro() $$;
    create function prospeccao_segredo(text) returns text language sql as $$ select 'x' $$;
    create function prospeccao_trab_elegivel(text, int) returns boolean language sql as $$ select true $$;
    create function prospeccao_robo_fila_base(int, boolean) returns jsonb language sql as $$ select '{}'::jsonb $$;
    create policy prospeccao_anexos_sel on storage.objects for select to authenticated using (current_papel() = 'gestor_rbr');
    create policy prospeccao_anexos_ins on storage.objects for insert to authenticated with check (current_papel() = 'gestor_rbr');
    grant usage on schema storage, public to authenticated, anon, service_role; grant select on storage.objects to authenticated;
    insert into pessoas(id, nome, papel, email) values ('${PEDRO}','Dono','gestor_rbr','dono@teste.exemplo'),('${COMERCIAL}','Comercial','gestor_rbr','comercial@rbrcargo.com.br'),('${OPERACAO}','Operação','gestor_rbr','op@teste.exemplo'),('${VEND}','Vendedor','comercial','vend@teste.exemplo');
    insert into parametros_sistema values ('PROSPECCAO_ADMIN_PESSOA_ID','"${PEDRO}"'),('PROSPECCAO_LIMITE_DIARIO','10'),('PROSPECCAO_ENVIO_LIBERADO','"sim"'),('OUTRA','1');`);
  const trab = ler("migrations/20261219-1100-prospeccao-trabalho-comercial.sql");
  for (const f of ["prospeccao_trab_papel()", "prospeccao_trab_acesso()", "prospeccao_trab_horario_ok()", "prospeccao_trab_fila("]) await db.exec(corte(trab, `create or replace function public.${f}`, "$$;"));
  const radar = ler("migrations/20261119-0100-radar-modulo.sql");
  await db.exec(corte(radar, "create table public.prospeccao_caixa_mensagens", "\n);"));
  for (const f of ["20261222-0900-prospeccao-conversa-sugestao", "20261222-1000-comercial-email-e-negociacao", "20261222-1100-comercial-caixa-de-email"]) await db.exec(ler(`migrations/${f}.sql`));
  await db.exec(corte(ler("migrations/20261222-1200-prospeccao-radar-vendedor.sql"), "create or replace function public.prospeccao_radar_minhas(", "$$;"));
  await db.exec(ler("migrations/20261222-1900-anexos-ficha-e-recebidos.sql"));
  const saida = ler("migrations/20261222-1300-comercial-perfil-e-contatos.sql");
  await db.exec(corte(saida, "create or replace function public.prospeccao_respondeu()", "$$;")); await db.exec(corte(saida, "create trigger prospeccao_respondeu", ";"));
  const guarda = readFileSync(new URL("../../../supabase-migrations/20261116-1000-prospeccao-parte-a.sql", import.meta.url), "utf8");
  await db.exec(corte(guarda, "create function public.trg_fn_prospeccao_flag_guarda()", "execute function public.trg_fn_prospeccao_flag_guarda();"));
  for (const t of RLS) await db.exec(`alter table ${t} enable row level security; grant select, insert, update, delete on ${t} to authenticated, service_role; drop policy if exists gestor_tudo on ${t}; create policy gestor_tudo on ${t} for all to authenticated using (current_papel() = 'gestor_rbr') with check (current_papel() = 'gestor_rbr');`);
  await db.exec(`insert into prospeccao_caixas(endereco,papel,ativa) values('pedro@rbrcargo.com.br','agente_1',true),('comercial@rbrcargo.com.br','agente_2',true),('operacional@rbrcargo.com.br','reserva',true);
    update parametros_sistema set valor='"sim"' where chave='PROSPECCAO_ENVIO_FICHA_LIBERADO';
    grant select on prospeccao_caixas to authenticated;
    insert into prospeccao_base(cnpj,razao_social) values ('11111111111111','AGRO TESTE');
    insert into prospeccao_trabalho(cnpj,status,responsavel_id) values ('11111111111111','reservada','${COMERCIAL}');
    insert into storage.objects values ('prospeccao-anexos','entrada/p/1/0-segredo.pdf','{}'),('prospeccao-anexos','entrada/c/1/0-nota.pdf','{}'),('prospeccao-anexos','saida/${PEDRO}/u/x.pdf','{"size":10}');`);
  return db;
}
const um = async (db: Db, s: string, p?: unknown[]) => Object.values((await db.query(s, p)).rows[0] ?? {})[0] as never;
const como = async <T>(db: Db, id: string, f: () => Promise<T>): Promise<T> => { await db.exec(`set t.eu='${id}'; set role authenticated`); try { return await f(); } finally { await db.exec("reset role; set t.eu=''"); } };
/** Uma mensagem em cada caixa, com texto que só o dono pode ver. */
async function semear(db: Db) {
  for (const [c, s, anexo] of [["pedro", "SEGREDO-PEDRO", "entrada/p/1/0-segredo.pdf"], ["comercial", "SEGREDO-COMERCIAL", "entrada/c/1/0-nota.pdf"], ["operacional", "SEGREDO-OPERACAO", "entrada/o/1/0-z.pdf"]]) {
    await db.query(`insert into prospeccao_caixa_mensagens(caixa,uid_imap,message_id,de,para,assunto,corpo_texto,anexos) values($1,1,$2,'Fulano <fulano@cliente.exemplo>','x',$3,$3,$4)`, [`${c}@rbrcargo.com.br`, `<${c}@x>`, s, JSON.stringify([{ nome: "a.pdf", caminho: anexo }])]);
    await db.query(`with k as (insert into prospeccao_conversas(caixa_id,assunto) select id,$2 from prospeccao_caixas where endereco=$1 returning id, caixa_id) insert into prospeccao_emails(conversa_id,caixa_id,direcao,message_id,corpo_texto) select id,caixa_id,'entrada',$3,$2 from k`, [`${c}@rbrcargo.com.br`, s, `<${c}@x>`]);
  }
}
const mig = () => ler(`migrations/${NOME}`);
const DONOS: [string, string, string][] = [[PEDRO, "pedro", "SEGREDO-PEDRO"], [COMERCIAL, "comercial", "SEGREDO-COMERCIAL"], [OPERACAO, "operacional", "SEGREDO-OPERACAO"]];

test("antes da migration o buraco existe; depois cada um lê só a sua caixa, por função e direto na tabela", { skip: !PGlite }, async () => {
  const db = await montar(); await semear(db);
  assert.equal(await como(db, COMERCIAL, () => um(db, "select count(*)::int from prospeccao_caixa_mensagens")), 3); // hoje: gestor lê tudo direto
  await db.exec(mig()); await db.exec(mig()); // pode rodar de novo
  for (const [id, caixa, meu] of DONOS) {
    const ids = (await db.query("select id, caixa from prospeccao_caixa_mensagens order by caixa")).rows as { id: string; caixa: string }[];
    await como(db, id, async () => {
      const lista = await um(db, "select comercial_caixa_listar()") as { itens: { caixa: string }[]; contagem: { entrada: number } };
      assert.deepEqual(lista.itens.map((i) => i.caixa), [`${caixa}@rbrcargo.com.br`]); assert.equal(lista.contagem.entrada, 1);
      assert.equal(((await um(db, "select comercial_caixa_listar('entrada','SEGREDO')")) as { itens: unknown[] }).itens.length, 1); // busca
      for (const t of ["prospeccao_caixa_mensagens", "prospeccao_emails"]) assert.deepEqual((await db.query(`select corpo_texto t from ${t}`)).rows, [{ t: meu }], t);
      assert.deepEqual((await db.query("select assunto t from prospeccao_conversas")).rows, [{ t: meu }]);
    });
    for (const m of ids) {
      const chamadas = [`comercial_caixa_abrir('${m.id}')`, `comercial_caixa_mudar('${m.id}','nao_lida')`, `comercial_caixa_classe('${m.id}','outro')`, `comercial_caixa_pedir_ia('${m.id}')`, `comercial_caixa_rascunho(null,'${m.id}','a@b.exemplo','','Re','texto do rascunho')`];
      if (m.caixa.startsWith(caixa)) for (const c of chamadas) await como(db, id, () => db.query(`select ${c}`));
      else for (const c of [...chamadas, `comercial_caixa_email_preparar('${m.id}',null,'a@b.exemplo','','Resposta','texto bem longo','<r1@rbr>')`]) await assert.rejects(como(db, id, () => db.query(`select ${c}`)), /não encontrada/, c);
    }
  }
  // anexos
  const arq = (id: string) => como(db, id, async () => (await db.query("select name from storage.objects order by 1")).rows.map((r) => r.name));
  assert.deepEqual(await arq(PEDRO), ["entrada/p/1/0-segredo.pdf", `saida/${PEDRO}/u/x.pdf`]);
  assert.deepEqual(await arq(COMERCIAL), ["entrada/c/1/0-nota.pdf"]); assert.deepEqual(await arq(OPERACAO), []);
  // robôs (service_role) seguem lendo tudo; vendedor não liberado continua fora
  await db.exec("set role service_role"); assert.equal(await um(db, "select count(*)::int from prospeccao_emails"), 3); await db.exec("reset role");
  await assert.rejects(como(db, VEND, () => db.query("select comercial_caixa_listar()")), /Sem permiss/);
});

test("rascunho e envio: só o autor e quem tem a caixa; quem escreveu na caixa do outro não vê a conversa dela", { skip: !PGlite }, async () => {
  const db = await montar(); await semear(db); await db.exec(mig());
  const r = await como(db, COMERCIAL, () => um(db, "select comercial_caixa_rascunho(null,null,'fulano@cliente.exemplo','','Oi','RASCUNHO-COMERCIAL')"));
  await assert.rejects(como(db, PEDRO, () => db.query("select comercial_caixa_abrir($1)", [r])), /não encontrada/);
  // e-mail que o comercial mandou pela pedro@ no passado: ele abre o que escreveu, mas o fio não traz o resto da pedro@
  const m = await um(db, `insert into prospeccao_caixa_mensagens(caixa,pasta,direcao,message_id,de,para,assunto,corpo_texto,criado_por) values('pedro@rbrcargo.com.br','enviados','saida','<v@x>','pedro@rbrcargo.com.br','fulano@cliente.exemplo','a','MEU-TEXTO','${COMERCIAL}') returning id`);
  const a = JSON.stringify(await como(db, COMERCIAL, () => um(db, "select comercial_caixa_abrir($1)", [m])));
  assert.match(a, /MEU-TEXTO/); assert.doesNotMatch(a, /SEGREDO/);
  // cada um envia pela própria caixa; quem não tem caixa não envia (antes caía na pedro@)
  for (const [id, caixa] of DONOS) assert.equal(((await como(db, id, () => um(db, "select prospeccao_trab_envio_estado()"))) as { de: string }).de, `${caixa}@rbrcargo.com.br`);
  await db.exec(`insert into prospeccao_liberados values ('${VEND}')`);
  assert.equal(((await como(db, VEND, () => um(db, "select prospeccao_trab_envio_estado()"))) as { de: string | null }).de, null);
});

test("empresa do comercial responde na caixa de outra pessoa: ele fica sabendo, sem o texto", { skip: !PGlite }, async () => {
  const db = await montar(); await db.exec(mig());
  await db.exec(`insert into prospeccao_caixa_mensagens(caixa,uid_imap,message_id,de,para,assunto,corpo_texto,cnpj) values('pedro@rbrcargo.com.br',9,'<n@x>','Carla <carla@agro.exemplo>','x','a','SEGREDO-PEDRO','11111111111111');
    insert into prospeccao_toques(cnpj,pessoa_id,canal,resultado,anotacao) values('11111111111111','${PEDRO}','email','enviado','CORPO-PEDRO'),('11111111111111','${COMERCIAL}','ligacao','atendeu','LIGUEI');`);
  assert.equal(await um(db, "select status from prospeccao_trabalho"), "atendeu"); // sobe sozinha na lista dele
  const c = JSON.stringify(await como(db, COMERCIAL, () => um(db, "select prospeccao_trab_conversa('11111111111111')")));
  assert.match(c, /Respondeu por e-mail na caixa pedro@/); assert.match(c, /LIGUEI/); assert.doesNotMatch(c, /SEGREDO|CORPO-PEDRO|carla/i);
  assert.match(JSON.stringify(await como(db, PEDRO, () => um(db, "select prospeccao_trab_conversa('11111111111111')"))), /SEGREDO-PEDRO/);
  assert.doesNotMatch(JSON.stringify(await como(db, COMERCIAL, () => um(db, "select jsonb_build_array(prospeccao_trab_fila(p_todos=>true), prospeccao_radar_minhas(true))"))), /CORPO-PEDRO/);
  assert.equal(await como(db, COMERCIAL, () => um(db, "select count(*)::int from prospeccao_toques where canal='email'")), 0);
  await como(db, PEDRO, () => db.query("select prospeccao_trab_pedir_sugestao('11111111111111')"));
  await db.exec("update prospeccao_ia_pedidos set status='ok', texto='RASCUNHO-IA' where tipo='resposta'");
  assert.doesNotMatch(JSON.stringify(await como(db, COMERCIAL, () => um(db, "select prospeccao_trab_conversa('11111111111111')"))), /RASCUNHO-IA/);
});

test("caixa completa: e-mail de fora da prospecção não vai sozinho para a IA", { skip: !PGlite }, async () => {
  const db = await montar(); await db.exec(mig()); await semear(db);
  assert.equal(await um(db, "select count(*)::int from prospeccao_ia_pedidos where tipo='caixa'"), 0);
  await db.exec("insert into prospeccao_caixa_mensagens(caixa,uid_imap,message_id,de,para,assunto,corpo_texto,cnpj) values('comercial@rbrcargo.com.br',5,'<e@x>','c@agro.exemplo','x','a','quero cotar','11111111111111')");
  assert.equal(await um(db, "select count(*)::int from prospeccao_ia_pedidos where tipo='caixa'"), 1);
});

test("só o Pedro mexe no robô: chaves, aprovação, modelos, fila e lista de liberados", { skip: !PGlite }, async () => {
  const db = await montar(); await db.exec("insert into prospeccao_mensagens values (1,'rascunho','t'); insert into prospeccao_modelos values (1); insert into prospeccao_bloqueio values ('email','a@b')"); await db.exec(mig());
  const n = async (id: string, s: string) => como(db, id, async () => (await db.query(`${s} returning 1`)).rows.length);
  for (const id of [COMERCIAL, OPERACAO]) {
    assert.equal(await n(id, "update prospeccao_mensagens set status='aprovado'"), 0); assert.equal(await n(id, "update prospeccao_modelos set id=2"), 0); assert.equal(await n(id, "delete from prospeccao_bloqueio"), 0);
    for (const s of ["insert into prospeccao_mensagens values (2,'aprovado','x')", "insert into prospeccao_empresas(cnpj) values ('1')", `insert into prospeccao_liberados values ('${VEND}')`, `insert into comercial_caixa_pessoas select id,'${id}' from prospeccao_caixas`, "insert into prospeccao_emails(conversa_id,caixa_id,direcao,status_envio) select gen_random_uuid(), id,'saida','aprovado' from prospeccao_caixas"]) await assert.rejects(como(db, id, () => db.query(s)), /row-level security/, s);
    for (const s of ["set valor='90' where chave='PROSPECCAO_LIMITE_DIARIO'", `set valor='"nao"' where chave='PROSPECCAO_ENVIO_LIBERADO'`, "set chave='X' where chave='PROSPECCAO_ADMIN_PESSOA_ID'"]) await assert.rejects(como(db, id, () => db.query(`update parametros_sistema ${s}`)), /So o usuario do Pedro/, s);
    assert.equal(await n(id, "update parametros_sistema set valor='2' where chave='OUTRA'"), 1); // as outras chaves seguem como estavam
    await assert.rejects(como(db, id, () => db.query("select prospeccao_robo_fila_base(1,false)")), /permission denied/);
  }
  assert.equal(await n(PEDRO, "update prospeccao_mensagens set status='aprovado'"), 1); assert.equal(await n(PEDRO, "update parametros_sistema set valor='20' where chave='PROSPECCAO_LIMITE_DIARIO'"), 1);
  assert.deepEqual(await como(db, COMERCIAL, () => um(db, "select prospeccao_trab_acesso()")), { papel: "gestor", em_teste: true, prospeccao: true });
  assert.deepEqual(await como(db, OPERACAO, () => um(db, "select prospeccao_trab_acesso()")), { papel: "gestor", em_teste: true, prospeccao: false });
  assert.equal(((await como(db, VEND, () => um(db, "select prospeccao_trab_acesso()"))) as { papel: null }).papel, null);
});

test("rollback volta ao que era, recusa com a caixa completa ligada, e a migration aplica de novo", { skip: !PGlite }, async () => {
  const db = await montar();
  const foto = async () => (await db.query("select proname||md5(regexp_replace(prosrc,'\\s+','','g')) f from pg_proc where pronamespace='public'::regnamespace union all select polname||polrelid::regclass::text from pg_policy order by 1")).rows;
  const antes = await foto(); await db.exec(mig());
  await db.exec("update prospeccao_caixas set modo_caixa_completa=true where papel='agente_1'");
  await assert.rejects(db.exec(ler(`rollback/rollback-${NOME}`)), /Desligue a Caixa completa/); await db.exec("rollback; update prospeccao_caixas set modo_caixa_completa=false");
  await db.exec(ler(`rollback/rollback-${NOME}`)); assert.deepEqual(await foto(), antes); await db.exec(mig());
});

test("cadastro que não bate com a decisão para tudo", { skip: !PGlite }, async () => {
  const db = await montar(); await db.exec("insert into pessoas(nome,papel) values ('Outro','gestor_rbr')");
  await assert.rejects(db.exec(`begin;${mig()}commit;`), /1 outro gestor/); await db.exec("rollback");
  assert.equal(await um(db, "select to_regclass('public.comercial_caixa_pessoas')"), null);
});
