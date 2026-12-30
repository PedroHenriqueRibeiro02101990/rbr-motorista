// node --test supabase/functions/_shared/modoTesteSeparado.test.ts
// Roda as funções de verdade (prospeccao-enviar e prospeccao-enviar-ficha) com banco e servidor de e-mail de mentira e olha para quem o e-mail foi.
// O resto prova a migration 20261230-1200 (PGlite; sem ele instalado é ignorado) e a ação chaves-equipe. Nomes e endereços inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as nodeModule from "node:module";
import { garantirRodape } from "./prospeccaoAgente.ts";
import { assinarPelaCaixa, modoTesteDaResposta } from "./prospeccaoRegras.ts";
import { PASSOS, explicar, montarSql } from "../../../scripts/chaves-equipe.mjs";

type Linha = Record<string, any>;
const g = globalThis as any;
const falso = (codigo: string) => `data:text/javascript,${encodeURIComponent(codigo)}`;
(nodeModule as any).registerHooks({
  resolve(esp: string, ctx: unknown, prox: (e: string, c: unknown) => unknown) {
    if (esp.startsWith("jsr:@supabase/supabase-js")) return { url: falso("export const createClient = (...a) => globalThis.__cliente(...a)"), shortCircuit: true };
    if (esp.startsWith("npm:nodemailer")) return { url: falso("export default { createTransport: (o) => globalThis.__correio(o) }"), shortCircuit: true };
    if (esp.startsWith("jsr:")) return { url: falso("export {}"), shortCircuit: true };
    return prox(esp, ctx);
  },
});

let banco: Record<string, Linha[]> = {}, saiu: { para: string[]; assunto: string; de: string; texto: string }[] = [], rpcs: string[] = [];
let ultimo: Linha = {};
const rpc = async (nome: string) => {
  rpcs.push(nome);
  if (nome === "prospeccao_segredo") return { data: "x", error: null };
  if (nome === "prospeccao_trab_envio_estado") return { data: { tem_senha: true }, error: null };
  if (nome === "comercial_caixa_email_preparar") return { data: { email_id: "m1", conversa_id: "c1", caixa_id: "cx", para: ["cliente@empresa.exemplo"], cc: [], cnpj: "11111111111111", assunto: "Re: frete", corpo: "Segue o valor.", em_resposta: null, referencias: null }, error: null };
  return { data: null, error: null };
};
const like = (p: string) => new RegExp("^" + p.replaceAll("\\_", "_").replace(/[.@]/g, "\\$&").replaceAll("%", ".*") + "$", "i");
function tabela(nome: string) {
  const linhas = () => (banco[nome] ??= []);
  const filtros: ((l: Linha) => boolean)[] = []; let mudar: Linha | null = null, novo: Linha | null = null, um = false, teto = Infinity;
  const q: any = new Proxy({}, { get(_t, m: string) {
    if (m === "then") return (ok: (v: unknown) => unknown, ruim: (e: unknown) => unknown) => Promise.resolve().then(() => {
      if (novo) { linhas().push(novo); return { data: [novo], error: null }; }
      const r = linhas().filter((l) => filtros.every((f) => f(l))).slice(0, teto);
      if (mudar) r.forEach((l) => Object.assign(l, mudar));
      return { data: um ? r[0] ?? null : r.map((l) => ({ ...l })), count: r.length, error: null };
    }).then(ok, ruim);
    return (...a: any[]) => {
      if (m === "eq") filtros.push((l) => l[a[0]] === a[1]);
      else if (m === "neq") filtros.push((l) => l[a[0]] !== a[1]);
      else if (m === "is") filtros.push((l) => (l[a[0]] ?? null) === a[1]);
      else if (m === "in") filtros.push((l) => a[1].includes(l[a[0]]));
      else if (m === "gte") filtros.push((l) => l[a[0]] >= a[1]);
      else if (m === "like" || m === "ilike") filtros.push((l) => like(a[1]).test(l[a[0]] ?? ""));
      else if (m === "update") mudar = a[0];
      else if (m === "insert") novo = { ...a[0] };
      else if (m === "limit") teto = a[0];
      else if (m === "maybeSingle" || m === "single") um = true;
      else if (!["select", "order", "or"].includes(m)) throw new Error(`banco de mentira não conhece .${m}()`);
      return q;
    };
  } });
  return q;
}
g.__cliente = () => ({ from: tabela, rpc });
g.__correio = (o: Linha) => ({ close() {}, async sendMail(m: Linha) {
  if (o.streamTransport) { ultimo = m; return { message: new Uint8Array() }; }
  saiu.push({ para: m.envelope.to, assunto: ultimo.subject, de: ultimo.from.name, texto: ultimo.text });
} });
const portas: Record<string, (r: Request) => Promise<Response>> = {};
let carregando = "";
g.Deno = { env: { get: (k: string) => (k === "SUPABASE_SERVICE_ROLE_KEY" ? "chave" : "http://x") }, serve: (h: any) => { portas[carregando] = h; } };
for (const f of ["prospeccao-enviar", "prospeccao-enviar-ficha"]) { carregando = f; await import(`../${f}/index.ts`); }
const chamar = async (f: string, corpo: unknown = {}) => (await portas[f](new Request("http://x", { method: "POST", headers: { Authorization: "Bearer chave" }, body: JSON.stringify(corpo) }))).json() as Promise<Linha>;

const TESTE = "teste@rbr.exemplo";
function preparar(flags: Record<string, string>, emails: Linha[] = [], frio = false) {
  saiu = []; rpcs = [];
  banco = {
    parametros_sistema: Object.entries({ PROSPECCAO_ROBO_CAIXA: "pedro@rbr.exemplo", PROSPECCAO_LIMITE_DIARIO: "10", ...flags }).map(([chave, valor]) => ({ chave, valor })),
    prospeccao_destinos_teste: [{ email: TESTE }],
    prospeccao_caixas: [{ id: "cx", endereco: "pedro@rbr.exemplo", nome_exibicao: "Pedro", assinatura: "Pedro | RBR Cargo", ativa: true, papel: "agente_1", limite_diario: 50, parada_motivo: null, recuo_nivel: 0, intervalo_min_seg: 60, intervalo_max_seg: 120, proximo_envio_apos: null, primeiro_envio_em: null, smtp_host: "h", smtp_porta: 465, imap_host: "h", imap_porta: 993, segredo_senha: "s", guardar_copia_enviados: false }],
    prospeccao_emails: emails.map((e, i) => ({ id: `e${i}`, conversa_id: "c1", caixa_id: "cx", direcao: "saida", status_envio: "aprovado", message_id: null, cc: null, assunto: "Re: frete", corpo_texto: "Oi", in_reply_to: null, referencias: null, motivo_ia: null, aprovado_por: null, ...e })),
  };
  if (frio) {
    banco.prospeccao_modelos = []; banco.prospeccao_rampa = [{ dia_inicio: 1, limite: 10 }]; banco.prospeccao_estado = [{ id: 1 }];
    banco.prospeccao_empresas = [{ id: "emp", cnpj: "22222222222222", razao_social: "Fria", nome_fantasia: null, classe: "A", segmento: "alimentos", cidade: "X", site: null, status: "em_contato", repouso_ate: null }];
    banco.prospeccao_contatos = [{ id: "ct", empresa_id: "emp", nome: null, email: "fria@empresa.exemplo", tipo_email: "generico", validacao_status: "verificado" }];
    banco.prospeccao_mensagens = [{ id: "msg", empresa_id: "emp", contato_id: "ct", toque: 1, assunto: "frete saindo de São Paulo", corpo: textoAprovado(), status: "aprovado", tentativas: 0, teste_enviado_em: null, message_id: null }];
  }
}
/** Primeiro texto do robô, lido da própria migration dos textos aprovados. */
function textoAprovado() {
  const mig = readFileSync(new URL("../../migrations/20261229-1000-robo-email-textos-e-travas.sql", import.meta.url), "utf8");
  const corpo = /corpo =\s*'([^']*)' where tipo = 'toque1'/.exec(mig)![1];
  return garantirRodape(corpo.replace(/\{segmento_frase\}/g, "distribuição de alimentos").replace(/\{segmento_legivel\}/g, "alimentos").replace(/\{cidade\}/g, "sua região").replace(/\{nome\}/g, "").replace(/\{empresa\}/g, "Fria").replace(/\{veiculo\}/g, ""));
}
const PESSOA = { para: "cliente@empresa.exemplo", aprovado_por: "p1" };

test("robô em teste e pessoa liberada: a pessoa responde o cliente e o e-mail frio do robô continua só no endereço de teste", async () => {
  preparar({ PROSPECCAO_ENVIO_LIBERADO: "sim", PROSPECCAO_MODO_TESTE: "sim", PROSPECCAO_MODO_TESTE_PESSOA: "nao" }, [PESSOA], true);
  const r = await chamar("prospeccao-enviar");
  assert.equal(r.enviado, true, JSON.stringify([r, banco.prospeccao_mensagens, banco.prospeccao_log])); assert.equal(r.teste, true);
  assert.deepEqual(saiu.map((s) => s.para), [["cliente@empresa.exemplo"], [TESTE]]);
  assert.doesNotMatch(saiu[0].assunto, /TESTE/); assert.match(saiu[1].assunto, /^\[TESTE\]/);
});

test("respostas do robô não saem do teste pela chave das pessoas, nem quando alguém aprova o texto dele", async () => {
  preparar({ PROSPECCAO_ENVIO_LIBERADO: "sim", PROSPECCAO_MODO_TESTE: "sim", PROSPECCAO_MODO_TESTE_PESSOA: "nao" }, [
    { para: "a@empresa.exemplo", motivo_ia: "confirmacao_descadastro" }, { para: "b@empresa.exemplo", motivo_ia: 'Modelo resp_cotacao para "cotacao"' }, { para: "c@empresa.exemplo", motivo_ia: "Modelo x", aprovado_por: "p1" }]);
  await chamar("prospeccao-enviar");
  assert.deepEqual(saiu.map((s) => s.para), [[TESTE], [TESTE], [TESTE]]);
});

test("robô de verdade e pessoa em teste: a resposta da pessoa não vai para o cliente", async () => {
  preparar({ PROSPECCAO_ENVIO_LIBERADO: "sim", PROSPECCAO_MODO_TESTE: "nao", PROSPECCAO_MODO_TESTE_PESSOA: "sim" }, [PESSOA, { para: "sair@empresa.exemplo", motivo_ia: "confirmacao_descadastro" }]);
  await chamar("prospeccao-enviar");
  assert.deepEqual(saiu.map((s) => s.para), [[TESTE], ["sair@empresa.exemplo"]]);
});

test("robô desligado continua desligado com a pessoa liberada", async () => {
  preparar({ PROSPECCAO_ENVIO_LIBERADO: "nao", PROSPECCAO_MODO_TESTE: "sim", PROSPECCAO_MODO_TESTE_PESSOA: "nao" }, [PESSOA], true);
  const r = await chamar("prospeccao-enviar");
  assert.equal(r.motivo, "desligado"); assert.deepEqual(saiu, []);
});

test("Conversas e ficha seguem só a chave das pessoas; sem a chave ou com valor estranho ficam em teste", async () => {
  const mandar = async (flags: Record<string, string>) => { preparar(flags); const r = await chamar("prospeccao-enviar-ficha", { caixa: true }); assert.equal(r.ok, true, JSON.stringify(r)); return { teste: r.teste, para: saiu.map((s) => s.para), toque: rpcs.includes("prospeccao_trab_registrar") }; };
  assert.deepEqual(await mandar({ PROSPECCAO_MODO_TESTE: "sim", PROSPECCAO_MODO_TESTE_PESSOA: "nao" }), { teste: false, para: [["cliente@empresa.exemplo"]], toque: true });
  for (const f of [{ PROSPECCAO_MODO_TESTE: "nao", PROSPECCAO_MODO_TESTE_PESSOA: "sim" }, { PROSPECCAO_MODO_TESTE: "nao" }, { PROSPECCAO_MODO_TESTE: "nao", PROSPECCAO_MODO_TESTE_PESSOA: "talvez" }]) assert.deepEqual(await mandar(f), { teste: true, para: [[TESTE]], toque: false });
});

test("a leitura, o agente e o analista não usam a chave das pessoas", () => {
  for (const f of ["prospeccao-ler", "prospeccao-agente", "prospeccao-analista"]) assert.doesNotMatch(readFileSync(new URL(`../${f}/index.ts`, import.meta.url), "utf8"), /modoTestePessoa|MODO_TESTE_PESSOA/);
  assert.equal(modoTesteDaResposta({ aprovado_por: null, motivo_ia: null }, { modoTeste: true, modoTestePessoa: false }), true); // sem dono = robô
});

test("cada caixa sai com o nome do dono: remetente, rodapé e texto automático, sem nome nem WhatsApp do Pedro", async () => {
  const flags = { PROSPECCAO_ENVIO_LIBERADO: "sim", PROSPECCAO_MODO_TESTE: "sim", PROSPECCAO_MODO_TESTE_PESSOA: "nao" };
  const auto = { para: "a@empresa.exemplo", motivo_ia: "confirmacao_descadastro", corpo_texto: "Combinado, tirei você da nossa lista.\n\nPedro" };
  preparar(flags, [PESSOA, auto]);
  Object.assign(banco.prospeccao_caixas[0], { endereco: "comercial@rbr.exemplo", nome_exibicao: "Fulano Souza | RBR Cargo", assinatura: "Fulano Souza | RBR Cargo" });
  await chamar("prospeccao-enviar"); await chamar("prospeccao-enviar-ficha", { caixa: true });
  assert.equal(saiu.length, 3);
  for (const s of saiu) { assert.equal(s.de, "Fulano Souza | RBR Cargo"); assert.match(s.texto, /\n--\nFulano Souza \| RBR Cargo\ncomercial@rbr\.exemplo\n(WhatsApp [^\n]+\n)?www/); assert.doesNotMatch(s.texto, /Pedro|95101-2846/); }
  assert.match(saiu[1].texto, /lista\.\n\nFulano Souza\n/);
  preparar(flags, [auto]); await chamar("prospeccao-enviar");                                      // pela caixa do Pedro, igual a hoje
  assert.equal(saiu[0].texto, "Combinado, tirei você da nossa lista.\n\nPedro\n\n--\nPedro | RBR Cargo\npedro@rbr.exemplo\nwww.rbrcargo.com.br");
  assert.equal(assinarPelaCaixa("Falei com o Pedro\n\nPedro", "Beltrano | RBR Cargo"), "Falei com o Pedro\n\nBeltrano");
  assert.match(readFileSync(new URL("../prospeccao-ler/index.ts", import.meta.url), "utf8"), /texto: assinarPelaCaixa\(preencherModelo\(mm\.corpo, vars\), smtp\.nome\)/);
});

// ---- banco -----------------------------------------------------------------------------------------------
type Db = { exec(sql: string): Promise<any>; query(sql: string, p?: unknown[]): Promise<{ rows: Linha[] }> };
let PGlite: (new () => Db) | null = null;
try { PGlite = (await import("@electric-sql/pglite" as string)).PGlite; } catch { PGlite = null; }
const NOME = "20261230-1200-modo-teste-pessoa-e-vinculo-de-login.sql";
const ler = (c: string) => readFileSync(new URL(`../../${c}`, import.meta.url), "utf8");
const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`; // 1 Pedro, 2 e 3 gestores, 4 motorista; o login de cada um é 11..14
const login = (n: number) => `00000000-0000-4000-8000-00000000001${n}`;
async function montar() {
  const db = new PGlite!();
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create type papel_pessoa as enum ('gestor_rbr','vendedor','titular_motorista');
    create table pessoas(id uuid primary key, nome text, papel papel_pessoa, auth_user_id uuid unique, email text default 'particular@login.exemplo', celular text, deleted_at timestamptz);
    create table parametros_sistema(chave text primary key, valor jsonb, descricao text);
    create table prospeccao_caixas(id uuid primary key, endereco text, segredo_senha text, nome_exibicao text, assinatura text default 'Pedro | RBR Cargo');
    create table comercial_caixa_pessoas(caixa_id uuid, pessoa_id uuid); create table comercial_perfil(pessoa_id uuid, nome text, cargo text, telefone text, whatsapp text, email text, frase text);
    create function meu_uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true), '')::uuid $$;
    create function current_pessoa_id() returns uuid language sql stable security definer as $$ select id from pessoas where auth_user_id = meu_uid() $$;
    create function prospeccao_eh_pedro() returns boolean language sql stable security definer as $$ select coalesce(current_pessoa_id() = '${id(1)}', false) $$;
    create function prospeccao_trab_papel() returns text language sql as $$ select 'gestor' $$; create function prospeccao_trab_caixa_envio() returns uuid language sql as $$ select null::uuid $$;
    create function prospeccao_segredo(text) returns text language sql as $$ select 'x' $$;
    create function registrar_meu_cadastro(p uuid) returns void language sql security definer as $$ insert into pessoas values (p, 'Novo', 'titular_motorista', meu_uid()) $$;
    grant select, insert, update, delete on pessoas to authenticated, service_role;
    insert into pessoas values ('${id(1)}','P','gestor_rbr','${login(1)}'),('${id(2)}','Fulano Souza','gestor_rbr','${login(2)}'),('${id(3)}','José  Beltrano ','gestor_rbr','${login(3)}'),('${id(4)}','M','titular_motorista',null);
    insert into parametros_sistema values ('PROSPECCAO_MODO_TESTE','"sim"'),('PROSPECCAO_ENVIO_LIBERADO','"nao"'),('PROSPECCAO_ENVIO_FICHA_LIBERADO','"nao"'),('PROSPECCAO_ADMIN_PESSOA_ID','"${id(1)}"');
    insert into prospeccao_caixas values ('${id(1)}','pedro@rbrcargo.com.br','s','Pedro | RBR Cargo','Pedro | RBR Cargo'),('${id(2)}','comercial@rbrcargo.com.br','s','Pedro | RBR Cargo','Pedro | RBR Cargo'),('${id(3)}','operacional@rbrcargo.com.br','s','RBR Cargo Operacional','RBR Cargo');
    insert into comercial_caixa_pessoas values ('${id(1)}','${id(1)}'),('${id(2)}','${id(2)}'),('${id(3)}','${id(3)}');`);
  return db;
}
const como = async (db: Db, n: number, sql: string, papel = "authenticated") => { await db.exec(`select set_config('t.uid','${n ? login(n) : ""}',false); set role ${papel};`); try { await db.exec(sql); } finally { await db.exec("reset role; select set_config('t.uid','',false);"); } };
const chave = async (db: Db, c: string) => (await db.query("select valor #>> '{}' v from parametros_sistema where chave = $1", [c])).rows[0]?.v;

test("banco: ninguém troca o próprio vínculo de login; convite, app e edição comum seguem funcionando", { skip: !PGlite }, async () => {
  const db = await montar(); await db.exec(ler(`migrations/${NOME}`));
  const nega = (n: number, sql: string) => assert.rejects(como(db, n, sql), /só o Pedro|pelo convite/);
  await nega(2, `update pessoas set auth_user_id = null where id = '${id(1)}'`);
  await nega(2, `update pessoas set auth_user_id = '${login(9)}' where id = '${id(2)}'`);
  await nega(2, `update pessoas set id = '${id(8)}' where id = '${id(2)}'`);
  await nega(2, `update pessoas set papel = 'titular_motorista' where id = '${id(1)}'`);
  await nega(2, `update pessoas set papel = 'gestor_rbr' where id = '${id(4)}'`);
  await nega(2, `insert into pessoas values ('${id(5)}','X','vendedor','${login(5)}')`);
  await como(db, 2, `update pessoas set nome = 'Fulano Lima', auth_user_id = auth_user_id where id = '${id(2)}'; insert into pessoas values ('${id(5)}','X','titular_motorista',null); update pessoas set papel = 'vendedor' where id = '${id(5)}'`);
  await como(db, 0, `update pessoas set auth_user_id = '${login(4)}' where id = '${id(4)}'`, "service_role");       // convite (acesso-app)
  await como(db, 6, `select registrar_meu_cadastro('${id(6)}')`);                                                  // app do motorista
  await como(db, 1, `update pessoas set papel = 'vendedor' where id = '${id(3)}'`);                                 // Pedro pode
  await db.exec(ler(`rollback/rollback-${NOME}`)); assert.equal(await chave(db, "PROSPECCAO_MODO_TESTE_PESSOA"), undefined);
  await db.exec(ler(`migrations/${NOME}`)); await db.exec(ler(`migrations/${NOME}`));                               // reaplica sem erro
});

test("banco: comercial@ e operacional@ assinam com o nome do cadastro, a do Pedro não muda, e a tela mostra o que o envio usa", { skip: !PGlite }, async () => {
  const db = await montar(); await db.exec(ler(`migrations/${NOME}`));
  const cx = async () => (await db.query("select split_part(endereco,'@',1) c, nome_exibicao n, assinatura a from prospeccao_caixas order by 1")).rows;
  const certo = [{ c: "comercial", n: "Fulano Souza | RBR Cargo", a: "Fulano Souza | RBR Cargo" }, { c: "operacional", n: "Beltrano | RBR Cargo", a: "Beltrano | RBR Cargo" }, { c: "pedro", n: "Pedro | RBR Cargo", a: "Pedro | RBR Cargo" }];
  assert.deepEqual(await cx(), certo);
  const ass = async (n: number) => (await db.query(`select comercial_assinatura('${id(n)}') s`)).rows[0].s;
  assert.equal(await ass(3), "Beltrano | RBR Cargo\noperacional@rbrcargo.com.br\nwww.rbrcargo.com.br"); assert.equal(await ass(4), null);
  await db.exec(`select set_config('t.uid','${login(3)}',false)`);
  assert.equal((await db.query("select comercial_perfil_ler()->>'email' e")).rows[0].e, "operacional@rbrcargo.com.br");
  await db.exec(`insert into comercial_perfil values ('${id(3)}','Beltrano','Operação',null,'(11) 90000-0000',null,null)`);
  assert.equal(await ass(3), "Beltrano\nOperação | RBR Cargo\nWhatsApp (11) 90000-0000\nwww.rbrcargo.com.br");
  await db.exec(ler(`rollback/rollback-${NOME}`)); assert.deepEqual(await cx(), certo); assert.equal(await ass(2), null);
  const db2 = await montar(); await db2.exec(`update pessoas set nome = 'Só' where id = '${id(2)}'`);
  await assert.rejects(db2.exec(ler(`migrations/${NOME}`)), /duas palavras/);
});

test("ação chaves-equipe: só mexe nas chaves das pessoas, na ordem certa, e a tela mostra o estado certo", { skip: !PGlite }, async () => {
  const db = await montar();
  const passo = async (p: string) => { try { return (await db.exec(montarSql(p))).at(-1).rows as Linha[]; } catch (e) { await db.exec("rollback"); throw e; } };
  await assert.rejects(passo("1 - ligar em teste"), /20261230-1200/);
  await db.exec(ler(`migrations/${NOME}`));
  assert.equal(await chave(db, "PROSPECCAO_MODO_TESTE_PESSOA"), "sim");
  await assert.rejects(passo("1 - ligar em teste"), /20261230-1100/);
  await db.exec("create function comercial_caixa_minha(text) returns boolean language sql as $$ select true $$");
  await assert.rejects(passo("2 - tirar do teste (vai para o cliente)"), /passo 1/);
  assert.match(explicar(await passo("1 - ligar em teste")), /pessoa: LIGADO em teste/);
  assert.match(explicar(await passo("2 - tirar do teste (vai para o cliente)")), /pessoa: LIGADO, vai para o cliente\nRobô.*: DESLIGADO/);
  assert.equal((await db.query("select prospeccao_trab_envio_estado()->>'teste' t")).rows[0].t, "false");
  assert.match(explicar(await passo("voltar para teste")), /em teste/);
  assert.match(explicar(await passo("desligar")), /pessoa: DESLIGADO/);
  assert.equal(await chave(db, "PROSPECCAO_MODO_TESTE"), "sim"); assert.equal(await chave(db, "PROSPECCAO_ENVIO_LIBERADO"), "nao");
});

test("os passos do botão do GitHub são os mesmos do script", () => {
  const yml = readFileSync(new URL("../../../.github/workflows/chaves-equipe.yml", import.meta.url), "utf8");
  assert.deepEqual([.../options: \[(.*)\]/.exec(yml)![1].matchAll(/'([^']+)'/g)].map((m) => m[1]), Object.keys(PASSOS));
});
