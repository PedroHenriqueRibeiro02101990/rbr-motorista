import { test } from "node:test";
import assert from "node:assert/strict";
import { caminhoRecebido, guardaAnexo, MAX_ANEXO_RECEBIDO_BYTES, tipoParaAbrir } from "./prospeccaoAnexos.ts";

test("guarda documento comum; programa, vazio e grande demais ficam só com o nome", () => {
  assert.equal(guardaAnexo("nota.pdf", 1000), true);
  for (const n of ["fatura.pdf.exe", "abre.html", "x.JS", "logo.svg"]) assert.equal(guardaAnexo(n, 1000), false, n);
  assert.equal(guardaAnexo("nota.pdf", 0), false);
  assert.equal(guardaAnexo("nota.pdf", MAX_ANEXO_RECEBIDO_BYTES + 1), false);
});
test("caminho: sempre dentro de entrada/<caixa>/, igual para a mesma mensagem e sem barra vinda do nome", () => {
  const a = caminhoRecebido("c1", "<abc/../x@y.com>", 0, "../../Lista de Materiais ção.pdf");
  assert.equal(a, caminhoRecebido("c1", "<abc/../x@y.com>", 0, "../../Lista de Materiais ção.pdf"));
  assert.equal(a.split("/").length, 4);
  assert.match(a, /^entrada\/c1\/[^/]+\/0-[A-Za-z0-9._-]+\.pdf$/);
  assert.notEqual(a, caminhoRecebido("c1", "<abc/../x@y.com>", 1, "../../Lista de Materiais ção.pdf"));
});
test("tipo: pdf e foto abrem; o resto baixa", () => {
  assert.equal(tipoParaAbrir("application/PDF"), "application/pdf");
  assert.equal(tipoParaAbrir("image/svg+xml"), "application/octet-stream");
  assert.equal(tipoParaAbrir("text/html"), "application/octet-stream");
});
