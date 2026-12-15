// Edge Function: repom-saldo  (verify_jwt = true; só gestor_rbr)  NÃO PUBLICADA: deploy só depois de revisão.
// Saldo das contas Repom: 9520 (Frete) e 9501 (Vale-pedágio). Corpo: { acao: 'consultar', forcar? } | { acao: 'registrar_manual', conta, valor }.
// Trava PRÓPRIA: REPOM_SALDO_LIBERADA = "sim" (ausente = 503 simples). Ambiente por REPOM_AMBIENTE (qa = valor de teste).
// 9520: só devolve saldo da API quando REPOM_FRETE_SALDO_API_CONFIRMADA = "sim" (formato e login confirmados pela Repom) e o leitor
//       interpretarSaldoFrete (repomSaldo.ts, única camada a ajustar) souber ler a resposta; senão "saldo por API ainda não configurado".
//       Login financeiro opcional e separado: REPOM_FRETE_FIN_USUARIO / _SENHA / _TOKEN (em qa: REPOM_QA_FRETE_FIN_*).
// 9501: não há API de saldo; só valor digitado (registrar_manual), gravado em repom_saldo_manual e auditoria_log.
// Cache de 60 s (pela última consulta registrada); "Consultar saldo" força nova consulta no máximo 1 vez a cada 15 s.
import { admin, servir } from "../_shared/repomEdge.ts";
import { criarRepomFreteClient } from "../_shared/repomFreteClient.ts";
import { configFreteDoAmbiente } from "../_shared/repomFreteConfig.ts";
import { fluxoSaldo, saldoApi9520, type ContaRepom, type EntradaSaldo } from "../_shared/repomSaldo.ts";
import { dbSaldo } from "../_shared/repomSaldoDb.ts";
import { travaLiberada } from "../_shared/repomTrava.ts";

const hoje = () => new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);

servir("saldo", async (corpo, ctx) => {
  const db = dbSaldo(admin, ctx.ambiente);
  const liberado = travaLiberada(await ctx.segredo("REPOM_SALDO_LIBERADA"));
  const confirmada = travaLiberada(await ctx.segredo("REPOM_FRETE_SALDO_API_CONFIRMADA"));
  return fluxoSaldo(corpo as unknown as EntradaSaldo, {
    ambiente: ctx.ambiente,
    saldoLiberado: liberado,
    ultimaApi: db.ultimaApi,
    lerManual: db.lerManual,
    gravarManual: (conta: ContaRepom, valor: number) => db.gravarManual(conta, valor, ctx.userId),
    consultarApi9520: async () => {
      // só chega aqui quando a consulta é de fato necessária; respeita o limite diário global
      const lim = await ctx.deps.antesDeChamar();
      if (lim) return { estado: "erro", mensagem: lim };
      const frete = criarRepomFreteClient(await configFreteDoAmbiente(ctx.ambiente, ctx.segredo));
      const dia = hoje();
      return saldoApi9520({ confirmada, agora: Date.now(), consultar: () => frete.consultarSaldoCliente(dia, dia) });
    },
  });
});
