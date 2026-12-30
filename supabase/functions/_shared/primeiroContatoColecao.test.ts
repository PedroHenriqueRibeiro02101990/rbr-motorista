import { test } from "node:test";
import assert from "node:assert/strict";
import { CTAS_COM_WHATSAPP, produtoDoCnae, CTAS_SEM_WHATSAPP, whatsappParaTexto, ABERTURAS_COM_NOME, ABERTURAS_SEM_NOME, candidatas, cidadeParaTexto, escolherVariacao, familiaDoRamo, montarTexto, nomeParaTexto, primeiroNome, type Variacao } from "./primeiroContatoColecao.ts";

test("nome: fantasia vence; razao social perde LTDA/S.A./Industria e Comercio; tudo maiusculo vira Titulo", () => {
  assert.equal(nomeParaTexto("TRIOSPUMA INDUSTRIA E COMERCIO LTDA", "TRIOSPUMA"), "Triospuma");
  assert.equal(nomeParaTexto("ISSAM IMPORTACAO E EXPORTACAO LTDA", null), "Issam");
  assert.equal(nomeParaTexto("POLI-NUTRI ALIMENTOS S.A.", null), "Poli-nutri Alimentos");
  assert.equal(nomeParaTexto("GUACU S A DE PAPEIS E EMBALAGENS", null), "Guacu de Papeis e Embalagens");
  assert.equal(nomeParaTexto("Casa do Pão Ltda", null), "Casa do Pão");
  assert.equal(nomeParaTexto("LTDA", null), "Ltda");
  assert.equal(nomeParaTexto("COMERCIO DE FERRO AREVALO & JUNIOR LTDA", "COFARJA"), "Cofarja");
  assert.equal(nomeParaTexto("", "  "), null);
  assert.equal(nomeParaTexto(null, null), null);
});
test("cidade: acento e caixa certos; vazia ou lixo vira null", () => {
  assert.equal(cidadeParaTexto("SAO PAULO"), "São Paulo");
  assert.equal(cidadeParaTexto("EMBU DAS ARTES"), "Embu das Artes");
  assert.equal(cidadeParaTexto("ITU"), "Itu"); assert.equal(cidadeParaTexto("TABOAO DA SERRA"), "Taboão da Serra");
  assert.equal(cidadeParaTexto("  "), null);
  assert.equal(cidadeParaTexto("123"), null);
  assert.equal(cidadeParaTexto(null), null);
});
test("familia: segmento do TMS primeiro; sem segmento tenta o CNAE; senao geral", () => {
  assert.equal(familiaDoRamo("plasticos", null), "plasticos");
  assert.equal(familiaDoRamo(null, "Fundição de ferro e aço"), "metalurgia");
  assert.equal(familiaDoRamo("", "Comércio atacadista de bebidas"), "atacadistas");
  assert.equal(familiaDoRamo("outro", "Atividade rara"), "geral");
  assert.equal(familiaDoRamo(null, null), "geral");
});
const V = (id: string, familia: Variacao["familia"], texto: string): Variacao => ({ id, familia, texto });
const VARS = [V("p1", "plasticos", "{saudacao}! Sobre {empresa} em {cidade}?"), V("p2", "plasticos", "{saudacao}! {empresa}, tudo bem?"), V("p3", "plasticos", "{saudacao}! Plástico em {cidade}?"), V("g1", "geral", "{saudacao}! Vocês movimentam carga?")];
const EMP = { cnpj: "11111111000191", razao_social: "TRIOSPUMA INDUSTRIA E COMERCIO LTDA", nome_fantasia: "TRIOSPUMA", municipio: "EMBU DAS ARTES", segmento: "plasticos" };
const MANHA = new Date("2026-12-30T13:00:00Z"), TARDE = new Date("2026-12-30T19:00:00Z");
test("monta: saudacao pelo horario, empresa e cidade limpas, sem marcador sobrando", () => {
  const r = montarTexto([V("p1", "plasticos", "{saudacao}! Sobre {empresa} em {cidade}?")], EMP, {}, MANHA);
  assert.deepEqual(r, { ok: true, texto: "Bom dia! Sobre Triospuma em Embu das Artes?", variacao_id: "p1", familia: "plasticos" });
  assert.match((montarTexto(VARS, EMP, {}, TARDE) as { texto: string }).texto, /^Boa tarde!/);
});
test("cidade vazia: so entram variacoes sem {cidade}; sem nenhuma na familia, cai na geral; sem nada, falha clara", () => {
  const c = { ...EMP, municipio: null };
  assert.deepEqual(candidatas(VARS, "plasticos", false, true).map((v) => v.id), ["p2"]);
  assert.equal((montarTexto(VARS, c, {}, MANHA) as { variacao_id: string }).variacao_id, "p2");
  assert.equal((montarTexto([V("p1", "plasticos", "{cidade}")], c, {}, MANHA) as { erro: string }).erro, "sem_variacao");
  assert.equal((montarTexto([V("x", "plasticos", "Oi {outro}")], EMP, {}, MANHA) as { erro: string }).erro, "marcador_sobrando");
  const semNome = { ...EMP, razao_social: "", nome_fantasia: "" };
  assert.deepEqual(candidatas(VARS, "plasticos", true, false).map((v) => v.id), ["p3"]);
  assert.equal((montarTexto(VARS, semNome, {}, MANHA) as { variacao_id: string }).variacao_id, "p3");
});
test("escolha: menos usada primeiro; empate decidido pelo CNPJ (mesmo CNPJ, mesma escolha); espalha entre empresas", () => {
  const c = candidatas(VARS, "plasticos", true, true);
  assert.equal(escolherVariacao(c, { p1: 3, p2: 3, p3: 1 }, "1")!.id, "p3");
  assert.equal(escolherVariacao(c, {}, "123")!.id, escolherVariacao(c, {}, "123")!.id);
  const vistas = new Set(Array.from({ length: 30 }, (_, i) => escolherVariacao(c, {}, String(10000 + i * 7919))!.id));
  assert.ok(vistas.size >= 2, "nao cai sempre na mesma");
  const usos: Record<string, number> = {};
  for (let i = 0; i < 30; i++) { const v = escolherVariacao(c, usos, String(i))!; usos[v.id] = (usos[v.id] ?? 0) + 1; }
  assert.ok(Math.max(...Object.values(usos)) - Math.min(...Object.values(usos)) <= 1, JSON.stringify(usos));
  assert.equal(escolherVariacao([], {}, "1"), null);
});

test("abertura: leva o nome do vendedor (so o primeiro); sem nome, sai sem nome, nunca com outro", () => {
  const v = [V("a1", "plasticos", "{saudacao}! {abertura}\nPergunta?")];
  assert.equal(primeiroNome("  maria da Silva "), "Maria da Silva"); assert.equal(primeiroNome("José Carlos | RBR Cargo"), "José Carlos");
  assert.equal(primeiroNome("J"), null); assert.equal(primeiroNome(""), null); assert.equal(primeiroNome(null), null); assert.equal(primeiroNome("123"), null);
  const com = (montarTexto(v, EMP, {}, MANHA, "JOSE CARLOS SILVA") as { texto: string }).texto;
  assert.ok(ABERTURAS_COM_NOME.some((a) => com.includes(a.replace("{vendedor}", "Jose Carlos Silva"))), com);
  const sem = (montarTexto(v, EMP, {}, MANHA, null) as { texto: string }).texto;
  assert.ok(ABERTURAS_SEM_NOME.some((a) => sem.includes(a)), sem);
  assert.doesNotMatch(sem, /nome é|Aqui é [A-Z]/);
});

test("CTA: com WhatsApp do dono da caixa cita o numero; sem numero (ou invalido) fala so em responder o e-mail; nunca sobra marcador", () => {
  assert.equal(whatsappParaTexto("11953977966"), "(11) 95397-7966");
  assert.equal(whatsappParaTexto("+55 (11) 95397-7966"), "(11) 95397-7966");
  assert.equal(whatsappParaTexto("123"), null); assert.equal(whatsappParaTexto(null), null);
  const v = [V("c1", "plasticos", "{saudacao}! {abertura}\nPergunta?\n{cta}")];
  for (let i = 0; i < 12; i++) {
    const e = { ...EMP, cnpj: String(1000 + i) };
    const com = (montarTexto(v, e, {}, MANHA, "Pedro", "11953977966") as { texto: string }).texto;
    assert.match(com, /\(11\) 95397-7966/); assert.doesNotMatch(com, /[{}]/);
    const sem = (montarTexto(v, e, {}, MANHA, "Pedro", null) as { texto: string }).texto;
    assert.doesNotMatch(sem, /WhatsApp/); assert.ok(CTAS_SEM_WHATSAPP.some((c) => sem.endsWith(c)), sem);
  }
  const usadas = new Set(Array.from({ length: 30 }, (_, i) => (montarTexto(v, { ...EMP, cnpj: String(5000 + i * 31) }, {}, MANHA, "P", null) as { texto: string }).texto.split("\n").pop()));
  assert.ok(usadas.size >= 5, "varia a chamada");
});

test("produto do CNAE: nome de dia a dia; sem nome bom vira null (e a variacao com {produto} sai da escolha)", () => {
  assert.equal(produtoDoCnae("Comércio atacadista de cerveja, chope e refrigerante"), "bebidas");
  assert.equal(produtoDoCnae("Fabricação de produtos de trefilados de metal padronizados"), "cabos e arames");
  assert.equal(produtoDoCnae("Fabricação de móveis com predominância de metal"), "móveis de metal");
  assert.equal(produtoDoCnae("Comércio atacadista de resíduos e sucatas metálicos"), "sucata metálica");
  assert.equal(produtoDoCnae("Fabricação de aparelhos e equipamentos de medida, teste e controle"), "equipamentos de medição");
  assert.equal(produtoDoCnae("Comércio atacadista de outros equipamentos e artigos de uso pessoal e doméstico não especificados anteriormente"), null);
  assert.equal(produtoDoCnae("Preparação de massa de concreto e argamassa para construção"), null);
  assert.equal(produtoDoCnae("Tratamento e disposição de resíduos não perigosos"), null);
  assert.equal(produtoDoCnae(null), null);
  const vs = [V("a", "plasticos", "{saudacao} {produto}?"), V("b", "plasticos", "{saudacao} oi?")];
  assert.deepEqual(candidatas(vs, "plasticos", true, true, false).map((v) => v.id), ["b"]);
  assert.equal((montarTexto(vs, { ...EMP, cnae_descricao: "Atividade rara" }, {}, MANHA) as { variacao_id: string }).variacao_id, "b");
});
test("CTAs: nenhuma e pergunta nem promete prazo; cidade fora da lista conferida vira null", () => {
  for (const c of [...CTAS_SEM_WHATSAPP, ...CTAS_COM_WHATSAPP]) { assert.doesNotMatch(c, /\?/); assert.doesNotMatch(c, /na hora|imediat|em minutos/i); }
  assert.equal(cidadeParaTexto("SAO ROQUE DO NADA"), null);
  assert.equal(cidadeParaTexto("MOGI GUACU"), "Mogi Guaçu");
});
