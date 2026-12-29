// node --test supabase/functions/_shared/prospeccaoRodadaTeste.test.ts
// Percorre o caminho inteiro dos textos reais do robo, sem banco: (1) cria o rascunho (contato SEM nome) e valida, (2) preenche para o envio com a caixa pedro@ e valida de novo.
// Tambem prova a leitura: ponto de partida e depois uma mensagem nova para o descadastrar@ com "sair". Os textos sao lidos da propria migration 20261229-1000.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { abrirTexto, garantirRodape, textoDeEnvio, validarRascunho } from "./prospeccaoAgente.ts";
import { classificarPorRegras, classificarRelevancia, preencherModelo } from "./prospeccaoRegras.ts";
import { lerPastaIncremental, type ImapLike } from "./prospeccaoCaixa.ts";

const mig = readFileSync(new URL("../../migrations/20261229-1000-robo-email-textos-e-travas.sql", import.meta.url), "utf8");
const textos: Record<string, { assunto: string | null; corpo: string }> = {};
for (const m of mig.matchAll(/update public\.prospeccao_modelos set ativo = true,(?: assunto = '([^']*)',)? corpo =\s*'([^']*)' where tipo = '(toque\d)';/g)) textos[m[3]] = { assunto: m[1] ?? null, corpo: m[2] };
const vars = { segmento_legivel: "alimentos", segmento_frase: "distribuição de alimentos", cidade: "sua região", nome: "", empresa: "Empresa X", veiculo: "" };

test("os 4 textos reais: criar rascunho (contato sem nome) > validar > preencher para o envio > validar de novo, de manha e de tarde", () => {
  assert.deepEqual(Object.keys(textos).sort(), ["toque1", "toque2", "toque3", "toque4"]);
  for (const [tipo, t] of Object.entries(textos)) {
    const assunto = preencherModelo(t.assunto ?? "frete saindo de São Paulo", vars);
    const corpo = garantirRodape(preencherModelo(abrirTexto(t.corpo, null), vars));
    for (const hora of ["2026-12-30T11:00:00Z", "2026-12-30T17:30:00Z"]) { // 08h e 14h30 em Sao Paulo
      const agora = new Date(hora);
      const criacao = validarRascunho(assunto, corpo, "contato@empresa.com.br", agora);
      assert.equal(criacao.ok, true, `${tipo} criacao: ${criacao.motivos.join("; ")}`);
      const envio = textoDeEnvio(assunto, corpo, "Pedro | RBR Cargo", "contato@empresa.com.br", agora);
      assert.equal(envio.validacao.ok, true, `${tipo} envio: ${envio.validacao.motivos.join("; ")}`);
      assert.doesNotMatch(envio.corpo, /\{|,\s*\n|^,/);
      assert.match(envio.corpo, new RegExp(`Olá, ${hora.startsWith("2026-12-30T11") ? "bom dia" : "boa tarde"}!`));
      assert.match(envio.corpo, /Pedro\nRBR Cargo\nWhatsApp \(11\) 95397-7966\n\nSe preferir não receber mais mensagens, responda "sair"\.$/);
    }
  }
  const t1 = textoDeEnvio("x", garantirRodape(preencherModelo(abrirTexto(textos.toque1.corpo, null), vars)), "Pedro | RBR Cargo", "a@b.com", new Date("2026-12-30T11:00:00Z")).corpo;
  assert.match(t1, /^Olá, bom dia! Tudo bem\?\n\nSou o Pedro, da RBR Cargo\. Fazemos frete/);
});

test("leitura: o primeiro ciclo so guarda o ponto de partida; depois uma mensagem nova para o descadastrar@ com 'sair' e reconhecida", async () => {
  let uidNext = 500;
  const msgs = [{ uid: 100, cab: { from: "antigo@x.com", to: "pedro@rbrcargo.com.br", subject: "velho", inReplyTo: "", references: "" } }];
  const imap: ImapLike = { abrirPasta: async () => ({ uidValidity: 7, uidNext }), buscarCabecalhos: async (de) => msgs.filter((m) => m.uid >= de) };
  const p1 = await lerPastaIncremental(imap, "INBOX", undefined);
  assert.equal(p1.pontoDePartida, true); assert.equal(p1.novos.length, 0); assert.equal(p1.estado.ultimo_uid, 499); // nada antigo e processado
  msgs.push({ uid: 500, cab: { from: "Maria <maria@gmail.com>", to: "descadastrar@rbrcargo.com.br", subject: "sair", inReplyTo: "", references: "" } }); uidNext = 501;
  const p2 = await lerPastaIncremental(imap, "INBOX", p1.estado);
  assert.equal(p2.novos.length, 1); assert.equal(p2.novos[0].uid, 500); assert.equal(p2.estado.ultimo_uid, 500);
  const cab = p2.novos[0].cab as { from: string; to: string; subject: string; inReplyTo: string; references: string };
  assert.equal(classificarRelevancia(cab, new Set()), "descadastro_alias");
  assert.equal(classificarPorRegras("Por favor, sair da lista.", "sair", cab.from), "sair");
});
