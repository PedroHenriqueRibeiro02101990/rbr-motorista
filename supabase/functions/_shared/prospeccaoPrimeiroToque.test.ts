// node --test supabase/functions/_shared/prospeccaoPrimeiroToque.test.ts
// 1o toque do robo pela colecao de primeiro contato (30/12/2026): todos os 38 textos passam pelo mesmo caminho do robo
// (criar rascunho -> validar -> preencher no envio -> validar de novo) de manha e de tarde, com e sem nome, cidade e produto.
import { test } from "node:test";
import assert from "node:assert/strict";
import { abrirTexto, garantirRodape, primeiroToqueDaColecao, textoDeEnvio, validarRascunho } from "./prospeccaoAgente.ts";
import { corpoComLinkWhatsapp, WHATSAPP_PADRAO } from "./assinaturaWhatsapp.ts";
import { preencherModelo, RASCUNHOS_PENDENTES_MAX, vagasDeRascunho } from "./prospeccaoRegras.ts";
import { TEXTOS_INICIAIS } from "./primeiroContatoTextos.ts";

const MANHA = new Date("2026-12-30T13:00:00Z"); // 10h em Sao Paulo
const TARDE = new Date("2026-12-30T19:00:00Z"); // 16h
const EMAIL = "contato@empresa.com.br";
const SEGMENTOS = ["atacadistas", "metalurgia", "autopecas", "maquinas", "alimentos", "plasticos", "eletro_eletronicos", "eventos_shows", "moveis_colchoes", "reciclagem_sucata", "papel_embalagens", "locacao_maquinas", "bebidas", "cimento", "estruturas_galpoes", "pneus_borracha"];
const empresas = SEGMENTOS.flatMap((segmento, i) => [
  { cnpj: `1000000000${String(i).padStart(4, "0")}`, razao_social: "ACME INDUSTRIA E COMERCIO LTDA", nome_fantasia: null, municipio: "SAO PAULO", segmento, cnae_descricao: "Fabricação de produtos de trefilados de metal" },
  { cnpj: `2000000000${String(i).padStart(4, "0")}`, razao_social: "", nome_fantasia: null, municipio: "CIDADE DESCONHECIDA", segmento, cnae_descricao: null },
]);

function rodada(agora: Date, assinatura: string | null) {
  const usos: Record<string, number> = {};
  const saidas: { corpo: string; final: string; id: string }[] = [];
  for (const e of empresas) {
    const r = primeiroToqueDaColecao(TEXTOS_INICIAIS, e, usos, assinatura, agora);
    assert.equal(r.ok, true, `${e.segmento}: ${JSON.stringify(r)}`);
    if (!r.ok) continue;
    usos[r.variacao_id] = (usos[r.variacao_id] ?? 0) + 1;
    const corpoFinal = garantirRodape(preencherModelo(abrirTexto(r.corpo, null), {}));
    const v = validarRascunho("frete saindo de São Paulo", corpoFinal, EMAIL, agora);
    assert.equal(v.ok, true, `${r.variacao_id} reprovado na criacao: ${JSON.stringify(v)}\n${corpoFinal}`);
    const fim = textoDeEnvio("frete saindo de São Paulo", corpoFinal, assinatura, EMAIL, agora);
    assert.equal(fim.validacao.ok, true, `${r.variacao_id} reprovado no envio: ${JSON.stringify(fim.validacao)}\n${fim.corpo}`);
    assert.doesNotMatch(fim.corpo, /\{[a-z_]+\}/i, "sobrou marcador no texto enviado");
    saidas.push({ corpo: corpoFinal, final: fim.corpo, id: r.variacao_id });
  }
  return { saidas, usos };
}

test("1o toque da colecao: todos os textos passam criacao e envio, de manha e de tarde, pela caixa do Pedro", () => {
  for (const [agora, sd] of [[MANHA, "Bom dia!"], [TARDE, "Boa tarde!"]] as const) {
    const { saidas } = rodada(agora, "Pedro | RBR Cargo");
    assert.ok(saidas.length >= 32);
    for (const s of saidas) {
      assert.ok(s.corpo.startsWith("{saudacao}!"), "rascunho guarda {saudacao} para o horario do envio");
      assert.ok(s.final.startsWith(sd), `saudacao no envio: ${s.final.slice(0, 20)}`);
      assert.match(s.final, /(Meu nome é Pedro|Aqui é Pedro|Me chamo Pedro)/);
      assert.match(s.final, /\nPedro\nRBR Cargo\nWhatsApp \(11\) 95397-7966\n?/);
      assert.match(s.final, /responda "sair"/i);
      assert.doesNotMatch(s.final, /José Carlos|\(11\) 9\d{4}-(?!7966)/);
    }
  }
});

test("1o toque da colecao: usa as variacoes por rodizio (nao repete sempre a mesma) e a abertura sem nome quando a caixa e generica", () => {
  const { usos } = rodada(MANHA, "Pedro | RBR Cargo");
  assert.ok(Object.keys(usos).length >= 20, `variacoes usadas: ${Object.keys(usos).length}`);
  const generica = rodada(MANHA, "RBR Cargo");
  for (const s of generica.saidas) assert.match(s.final, /(Aqui é da RBR Cargo|Sou da RBR Cargo|Falo da RBR Cargo)/);
});

test("1o toque da colecao: colecao vazia ou sem variacao devolve falha (o robo usa o modelo toque1)", () => {
  const r = primeiroToqueDaColecao([], empresas[0], {}, "Pedro | RBR Cargo", MANHA);
  assert.deepEqual(r, { ok: false, erro: "sem_variacao" });
});

test("rascunhos pendentes: o robo so cria o que cabe no maximo", () => {
  assert.equal(RASCUNHOS_PENDENTES_MAX, 30);
  assert.equal(vagasDeRascunho(0), 10);
  assert.equal(vagasDeRascunho(25), 5);
  assert.equal(vagasDeRascunho(30), 0);
  assert.equal(vagasDeRascunho(99), 0);
  assert.equal(vagasDeRascunho(-3), 10);
});

test("WhatsApp clicavel: link na linha da assinatura (texto) e no numero (HTML), sempre o da RBR", () => {
  const corpo = "Bom dia!\n\nMe chame no WhatsApp (11) 95397-7966 ou responda.\n\nPedro\nRBR Cargo\nWhatsApp (11) 95397-7966\n\nSe preferir <b>não</b> receber & tal";
  const r = corpoComLinkWhatsapp(corpo, WHATSAPP_PADRAO, "Pedro");
  assert.match(r.texto, /\nWhatsApp \(11\) 95397-7966 - https:\/\/wa\.me\/5511953977966\n/);
  assert.match(r.texto, /Me chame no WhatsApp \(11\) 95397-7966 ou responda\./); // frase do meio fica como esta
  assert.equal((r.html.match(/<a href="https:\/\/wa\.me\/5511953977966\?text=/g) ?? []).length, 2);
  assert.match(r.html, /&lt;b&gt;não&lt;\/b&gt; receber &amp; tal/); // nada do texto vira HTML
  assert.doesNotMatch(r.html, /<img|<script|track/i);
});
