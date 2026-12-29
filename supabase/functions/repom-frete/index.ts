// Edge Function: repom-frete  (verify_jwt = true; só gestor_rbr)  NÃO PUBLICADA: deploy só depois de revisão.
// Repom Frete (guia 3.0, cliente 9520): cadastros (contratado, motorista, veículo), validações, prévia e emissão de contrato/CIOT,
// consulta, cancelamento, interrupção, CIOT TAC-Agregado, autorização de pagamento e quitação. Saldo do cliente: acao 'consultar_saldo' { dados: { inicio, fim } } (caminho informado pela Repom fora do guia; resposta devolvida como veio, D-F15).
// Corpo: { acao, operacao_id?, contrato?, valor?, confirmacao?: { nome, em, previa_hash }, recurso?, metodo?, chave?, corpo?, dados? } (ver repomFluxos.ts).
// Travas (nascem DESLIGADAS): REPOM_API_LIBERADA = sim (503); emissão e pagamento exigem confirmação humana da prévia (400);
// valor acima de REPOM_VALOR_MAXIMO_OPERACAO (padrão 3000) = 422 sem chamar a Repom; limite diário global REPOM_LIMITE_DIARIO = 429.
// Contrato é assíncrono: fica "enviado" até a consulta confirmar; timeout/5xx NUNCA reenvia, confere por Identifier/OperationKey antes.
// Esta função NÃO substitui a efrete (CIOT continua pela efrete; a Repom entra como fornecedor selecionável).
// Segredos (Vault; nunca no chat). QA (padrão): REPOM_QA_FRETE_USER/_PASSWORD/_PARTNER/_URL_TOKEN/_URL_BASE (+ opcionais _VERSION, _TOKEN_FORMATO); recusa URL de produção.
// PRD (REPOM_AMBIENTE=prd): REPOM_FRETE_USER, REPOM_FRETE_VERSION (opcional), REPOM_FRETE_TOKEN_FORMATO (form|form_pascal|json), REPOM_FRETE_PASSWORD,
// REPOM_FRETE_PARTNER (CNPJ), REPOM_FRETE_URL_TOKEN, REPOM_FRETE_URL_BASE (obrigatória em prd; em qa tem padrão).
import { gravarNaEsteira, servir } from "../_shared/repomEdge.ts";
import { criarRepomFreteClient } from "../_shared/repomFreteClient.ts";
import { configFreteDoAmbiente } from "../_shared/repomFreteConfig.ts";
import { efeitoCiotNaEsteira, fluxoFrete, type EntradaFrete } from "../_shared/repomFluxos.ts";

servir("frete", async (corpo, ctx) => {
  // qa (padrão): só REPOM_QA_FRETE_*; prd: só REPOM_FRETE_* (ver _shared/repomFreteConfig.ts)
  const frete = criarRepomFreteClient(await configFreteDoAmbiente(ctx.ambiente, ctx.segredo));
  const entrada = corpo as unknown as EntradaFrete;
  const saida = await fluxoFrete(entrada, frete, ctx.deps);
  // Sem isto o CIOT saía na Repom e a esteira do Fiscal continuava "a emitir", travando o MDF-e.
  if (ctx.ambiente === "prd" && entrada.operacao_id) await gravarNaEsteira(entrada.operacao_id, efeitoCiotNaEsteira(entrada.acao, saida), "ciot", { ciot: null, ciot_verificador: null, ciot_status: "cancelado" });
  return saida;
});
