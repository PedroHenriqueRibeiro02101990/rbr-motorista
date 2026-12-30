import { test } from "node:test";
import assert from "node:assert/strict";
import { lerWhatsapp, linkWhatsapp, montarCorpo, nomeDaAssinatura, WHATSAPP_PADRAO } from "./assinaturaWhatsapp.ts";

const SIG = "José Carlos\nComercial | RBR Cargo\nTel. (11) 4000-0000 | WhatsApp (11) 90000-0000\njose@rbrcargo.com.br\nwww.rbrcargo.com.br";
test("um WhatsApp só: o da RBR, com link clicável no HTML e endereço visível no texto", () => {
  const { texto, html } = montarCorpo("Oi, tudo bem?\n\nObrigado!", "José Carlos\nComercial | RBR Cargo\nWhatsApp (11) 90000-0000\nwww.rbrcargo.com.br");
  assert.match(texto, /WhatsApp \(11\) 95397-7966 - https:\/\/wa\.me\/5511953977966\n/);
  assert.doesNotMatch(texto, /90000/);
  assert.match(html, /<a href="https:\/\/wa\.me\/5511953977966\?text=[^"]+">WhatsApp \(11\) 95397-7966<\/a>/);
  assert.match(html, /Jos%C3%A9%20Carlos/);
  assert.doesNotMatch(html, /<img|bit\.ly|utm_/);
});
test("nome vem da primeira linha, também na assinatura da caixa ('Pedro | RBR Cargo')", () => {
  assert.equal(nomeDaAssinatura("Pedro | RBR Cargo\ncontato@x\nwww.rbrcargo.com.br"), "Pedro");
  assert.match(linkWhatsapp(WHATSAPP_PADRAO, "Eduardo"), /text=Ol%C3%A1!%20Recebi%20o%20e-mail%20do%20Eduardo%2C%20da%20RBR%20Cargo\./);
});
test("sem linha de WhatsApp na assinatura, entra uma (antes do site); texto do e-mail é escapado no HTML", () => {
  const { texto, html } = montarCorpo("a < b & c", SIG);
  assert.ok(texto.indexOf("WhatsApp (11) 95397-7966") < texto.indexOf("www.rbrcargo.com.br"));
  assert.equal((texto.match(/WhatsApp/g) ?? []).length, 1);
  assert.match(html, /a &lt; b &amp; c/);
});
test("parâmetro inválido volta ao número da RBR", () => {
  assert.deepEqual(lerWhatsapp({ numero: "123", exibir: "x" }), WHATSAPP_PADRAO);
  assert.deepEqual(lerWhatsapp({ numero: "5511911112222", exibir: "(11) 91111-2222" }), { numero: "5511911112222", exibir: "(11) 91111-2222" });
});
