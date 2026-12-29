// Edge Function: validar-emails (v1, 23/12/2026)
//
// Robo da nuvem que substitui a etapa E6 do garimpo do PC: verifica o "melhor e-mail" das empresas da base (prospeccao_base) no
// QuickEmailVerification (QEV, 95/dia) e, se faltar, na Verifalia (24/dia). A regra esta em _shared/validarEmails.ts (testada sem rede).
//
// Quem chama: o pg_cron (job 'central-validar-emails', de hora em hora, 08h-19h de Sao Paulo), SO quando a flag
// CENTRAL_VALIDAR_EMAIL_NUVEM esta "sim". Nasce desligado.
// Seguranca: verify_jwt desligado porque quem chama e o banco; exige o cabecalho x-sync-secret igual ao segredo 'sync_documentos_secret'
// do Vault (RPC validar_sync_secret, so service_role executa). Chaves dos fornecedores: Vault, nomes PROSPECCAO_QEV_KEY,
// PROSPECCAO_VERIFALIA_USER e PROSPECCAO_VERIFALIA_PASS (lidas pela RPC prospeccao_segredo). Nada disso entra em log ou resposta.
// Corpo opcional: {"simular": true} = so mostra os proximos e a cota, sem chamar fornecedor, sem gastar cota e sem gravar nada.
//
// Nao envia e-mail, nao mexe em fiscal, Repom ou pagamento. Grava so em central_email_validacao, prospeccao_base (email_verificado,
// melhor_email quando invalido, nota_pendente), central_uso (usado_nuvem), central_trava e central_robos (ultima rodada).

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import {
  erroSeguro, executarRodada, lerQev, lerVerifalia, normalizarEmail, ORCAMENTO_MS, resumoDaRodada, urlQev,
  type Dependencias, type Fornecedor, type Resultado,
} from "../_shared/validarEmails.ts";

const ROBO = "validar_emails";
const FLAG = "CENTRAL_VALIDAR_EMAIL_NUVEM";
const LIMITE_FILA = 60;

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const json = (c: unknown, status = 200) => new Response(JSON.stringify(c), { status, headers: { "Content-Type": "application/json" } });

async function segredo(nome: string): Promise<string | null> {
  const { data, error } = await admin.rpc("prospeccao_segredo", { p_nome: nome });
  if (error) throw new Error("Nao consegui ler a configuracao de chaves.");
  const v = (data as string | null) ?? null;
  return v && v.trim() ? v.trim() : null;
}

async function pedirJson(url: string, init: RequestInit): Promise<Record<string, unknown>> {
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(45_000) });
  const texto = await r.text();
  let j: Record<string, unknown> = {};
  try { j = JSON.parse(texto) as Record<string, unknown>; } catch { /* corpo nao e JSON */ }
  if (!r.ok && !(r.status === 200 || r.status === 202)) throw new Error(`HTTP ${r.status} ${String(j.message ?? j.error ?? "").slice(0, 120)}`.trim());
  return j;
}

Deno.serve(async (req: Request) => {
  try {
    const { data: ok } = await admin.rpc("validar_sync_secret", { p_secret: req.headers.get("x-sync-secret") ?? "" });
    if (ok !== true) return json({ ok: false, erro: "Nao autorizado." }, 401);
    const corpo = await req.json().catch(() => ({})) as { simular?: boolean };
    const simular = corpo.simular === true;

    const { data: flag } = await admin.from("parametros_sistema").select("valor").eq("chave", FLAG).maybeSingle();
    const ligado = String((flag as { valor: unknown } | null)?.valor ?? "") === "sim";
    if (!ligado && !simular) return json({ ok: true, ligado: false, motivo: "Robo desligado (CENTRAL_VALIDAR_EMAIL_NUVEM)." });

    const qev = await segredo("PROSPECCAO_QEV_KEY");
    const vUser = await segredo("PROSPECCAO_VERIFALIA_USER");
    const vPass = await segredo("PROSPECCAO_VERIFALIA_PASS");
    const disponiveis: Fornecedor[] = [...(qev ? ["qev" as const] : []), ...(vUser && vPass ? ["verifalia" as const] : [])];
    const segredos = [qev ?? "", vUser ?? "", vPass ?? ""];

    if (simular) {
      const { data: prox } = await admin.rpc("central_validacao_proximos", { p_limite: 10 });
      const { data: falta } = await admin.rpc("central_validacao_pendentes");
      return json({ ok: true, simulacao: true, fornecedores_com_chave: disponiveis, pendentes: falta, proximos: ((prox ?? []) as { email: string }[]).map((p) => p.email.replace(/^(.).*@/, "$1***@")) });
    }

    const dono = crypto.randomUUID();
    const { data: pegou } = await admin.rpc("central_trava_pegar", { p_robo: ROBO, p_dono: dono, p_minutos: 5 });
    if (pegou !== true) return json({ ok: true, pulou: true, motivo: "Outra rodada ainda esta em andamento." });

    const inicio = new Date();
    let resultadoTexto = "";
    try {
      if (disponiveis.length === 0) {
        resultadoTexto = "erro: faltam as chaves no Vault (PROSPECCAO_QEV_KEY ou PROSPECCAO_VERIFALIA_USER/PASS)";
      } else {
        const { data: sync, error: eSync } = await admin.rpc("central_validacao_sincronizar");
        if (eSync) throw new Error("sincronizar: " + eSync.message);
        const { data: fila, error: eFila } = await admin.rpc("central_validacao_proximos", { p_limite: LIMITE_FILA });
        if (eFila) throw new Error("fila: " + eFila.message);
        const candidatos = ((fila ?? []) as { cnpj: string; email: string }[]).filter((c) => normalizarEmail(c.email));

        const deps: Dependencias = {
          disponiveis,
          reservarCota: async (f) => {
            const { data, error } = await admin.rpc("central_validacao_cota_reservar", { p_servico: f });
            if (error) throw new Error("cota: " + error.message);
            return data === true;
          },
          devolverCota: async (f) => { await admin.rpc("central_validacao_cota_devolver", { p_servico: f }); },
          consultar: async (f, email): Promise<Resultado> => {
            if (f === "qev") return lerQev(await pedirJson(urlQev(email, qev!), { method: "GET" }));
            const tok = btoa(`${vUser}:${vPass}`);
            return lerVerifalia(await pedirJson("https://api.verifalia.com/v2.7/email-validations?waitTime=30000", {
              method: "POST", headers: { "Content-Type": "application/json", Authorization: `Basic ${tok}` }, body: JSON.stringify({ entries: [{ inputData: email }] }),
            }));
          },
          gravar: async (email, r, f) => {
            const { error } = await admin.rpc("central_validacao_registrar", { p_email: email, p_resultado: r, p_fornecedor: f });
            if (error) throw new Error("gravar: " + error.message);
          },
          agora: () => Date.now(),
        };
        const rel = await executarRodada(candidatos, deps, ORCAMENTO_MS, segredos);
        const { data: falta } = await admin.rpc("central_validacao_pendentes");
        resultadoTexto = `${resumoDaRodada(rel)}; faltam ${falta ?? "?"}`;
        return await fechar(dono, inicio, resultadoTexto, { ok: true, ...rel, faltam: falta, sincronizado: sync });
      }
      return await fechar(dono, inicio, resultadoTexto, { ok: false, erro: resultadoTexto });
    } catch (e) {
      resultadoTexto = "erro: " + erroSeguro(e);
      return await fechar(dono, inicio, resultadoTexto, { ok: false, erro: resultadoTexto });
    }
  } catch (e) {
    return json({ ok: false, erro: erroSeguro(e) }, 500);
  }
});

/** Grava a ultima rodada no cartao do robo (a Mesa da Central mostra), solta a trava e responde. */
async function fechar(dono: string, inicio: Date, resultado: string, corpo: Record<string, unknown>) {
  await admin.from("central_robos").update({ ultimo_inicio: inicio.toISOString(), ultimo_fim: new Date().toISOString(), ultimo_resultado: resultado.slice(0, 300) }).eq("id", ROBO);
  await admin.rpc("central_trava_soltar", { p_robo: ROBO, p_dono: dono });
  return json(corpo, corpo.ok === false ? 500 : 200);
}
