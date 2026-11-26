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
import { admin, servir } from "../_shared/repomEdge.ts";
import { criarRepomFreteClient } from "../_shared/repomFreteClient.ts";
import { configFreteDoAmbiente } from "../_shared/repomFreteConfig.ts";
import { efeitoCiotRepom, fluxoFrete, type EntradaFrete } from "../_shared/repomFluxos.ts";

servir("frete", async (corpo, ctx) => {
  // qa (padrão): só REPOM_QA_FRETE_*; prd: só REPOM_FRETE_* (ver _shared/repomFreteConfig.ts)
  const frete = criarRepomFreteClient(await configFreteDoAmbiente(ctx.ambiente, ctx.segredo));
  const entrada = corpo as unknown as EntradaFrete;
  const saida = await fluxoFrete(entrada, frete, ctx.deps);
  // O CIOT confirmado vem SÓ da conta 9520 (aqui) e vai para operacao_ciot_vpo (o MDF-e lê de lá). Só em produção: o CIOT de QA nunca vira dado da operação.
  const efeito = ctx.ambiente === "prd" && entrada.operacao_id ? efeitoCiotRepom(entrada.acao, saida) : null;
  if (efeito) {
    const { data: existe } = await admin.from("operacao_ciot_vpo").select("id").eq("operacao_id", entrada.operacao_id!).maybeSingle();
    const campos = "gravar" in efeito
      ? { ...efeito.gravar, ciot_status: "emitido", ciot_origem: "rbr_repom", ciot_ambiente: "producao", ciot_emitido_em: new Date().toISOString() }
      : { ciot_status: "cancelado", ciot_cancelado_em: new Date().toISOString() };
    if (existe) await admin.from("operacao_ciot_vpo").update(campos).eq("id", existe.id);
    else if ("gravar" in efeito) await admin.from("operacao_ciot_vpo").insert({ operacao_id: entrada.operacao_id!, origem: "api", ...campos });
  }
  return saida;
});
