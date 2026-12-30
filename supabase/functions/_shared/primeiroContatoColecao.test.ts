import { test } from "node:test";
import assert from "node:assert/strict";
import { candidatas, cidadeParaTexto, escolherVariacao, familiaDoRamo, montarTexto, nomeParaTexto, type Variacao } from "./primeiroContatoColecao.ts";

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
  assert.equal(cidadeParaTexto("ITU"), "Itu");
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
