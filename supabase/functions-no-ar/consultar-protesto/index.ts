// Edge Function: consultar-protesto (v1)
// Consulta de protestos por CNPJ — Direct Data, "Protestos Nacional - IEPTB Online" (GET /api/ProtestosOnline).
// Entrada: { cnpj, forcar?: boolean }
// - Só gestor_rbr (cada consulta nova custa dinheiro; o valor vem de parametros_sistema.consulta_protesto).
// - Valida os dígitos verificadores do CNPJ ANTES de chamar (CNPJ inválido não gasta saldo).
// - Cache em consultas_externas pelo prazo validade_dias; com forcar=true consulta de novo.
// - Token no Vault (get_directdata_token). Nunca é devolvido ao app.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const resp = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const dig = (v: unknown) => String(v ?? "").replace(/\D/g, "");

function cnpjValido(c: string): boolean {
  if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false;
  const calc = (n: number) => {
    let soma = 0, peso = n - 7;
    for (let i = 0; i < n; i++) {
      soma += Number(c[i]) * peso--;
      if (peso < 2) peso = 9;
    }
    const r = soma % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return calc(12) === Number(c[12]) && calc(13) === Number(c[13]);
}

// deno-lint-ignore no-explicit-any
function resumir(retorno: any) {
  const r = retorno ?? {};
  return {
    cnpj: r.documentoConsultado ?? null,
    constam_protestos: r.constamProtestos === true,
    numero_total_protestos: Number(r.numeroTotalProtestos ?? 0),
    valor_total_protestos: r.valorTotalProtestos ?? null,
    observacoes: r.observacoes ?? null,
    // deno-lint-ignore no-explicit-any
    estados: (Array.isArray(r.protestos) ? r.protestos : []).map((e: any) => ({
      uf: e.estado ?? null,
      numero_protestos: Number(e.numeroTotalProtestosUF ?? 0),
      valor_total: e.valorTotalProtestosEstado ?? null,
      // deno-lint-ignore no-explicit-any
      cartorios: (Array.isArray(e.cartorios) ? e.cartorios : []).map((c: any) => ({
        cidade: c.cidade ?? null,
        numero_protestos: Number(c.numeroProtestos ?? 0),
        valor_total: c.valorTotalProtestosCartorio ?? null,
      })),
    })),
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  try {
    const body = await req.json().catch(() => ({}));
    const cnpj = dig(body?.cnpj);
    const forcar = body?.forcar === true;
    if (!cnpjValido(cnpj)) return resp({ sucesso: false, erro: "CNPJ inválido. Confira os 14 dígitos — nada foi cobrado." }, 400);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const admin = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    // --- Autenticação: só gestor_rbr ---
    const authHeader = req.headers.get("Authorization") ?? "";
    const asUser = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authHeader } } });
    const { data: u, error: ue } = await asUser.auth.getUser();
    if (ue || !u?.user) return resp({ sucesso: false, erro: "Não autenticado" }, 401);
    const { data: pessoa } = await admin.from("pessoas").select("id, papel").eq("auth_user_id", u.user.id).maybeSingle();
    if (pessoa?.papel !== "gestor_rbr") return resp({ sucesso: false, erro: "Sem permissão para consultar protestos." }, 403);

    // --- Parâmetros ---
    const { data: par } = await admin.from("parametros_sistema").select("valor").eq("chave", "consulta_protesto").maybeSingle();
    const validadeDias = Number(par?.valor?.validade_dias ?? 30);
    const custo = Number(par?.valor?.custo_centavos ?? 350);
    const fonte = String(par?.valor?.fonte ?? "ieptb_online");

    // --- Cache ---
    if (!forcar) {
      const desde = new Date(Date.now() - validadeDias * 86400000).toISOString();
      const { data: cache } = await admin
        .from("consultas_externas")
        .select("resultado, tem_protesto, created_at, custo_centavos")
        .eq("cnpj", cnpj).eq("fonte", fonte).gte("created_at", desde)
        .order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (cache?.resultado) {
        return resp({ sucesso: true, do_cache: true, consultado_em: cache.created_at, validade_dias: validadeDias, custo_centavos: 0, dados: resumir(cache.resultado) });
      }
    }

    // --- Direct Data ---
    const { data: token } = await admin.rpc("get_directdata_token");
    if (!token) return resp({ sucesso: false, erro: "Token da Direct Data não encontrado no cofre." }, 503);

    const url = `https://apiv3.directd.com.br/api/ProtestosOnline?CNPJ=${cnpj}&TOKEN=${encodeURIComponent(token)}`;
    let r: Response;
    try {
      r = await fetch(url, { signal: AbortSignal.timeout(45000) });
    } catch (_) {
      return resp({ sucesso: false, erro: "A consulta de protestos não respondeu a tempo. Tente de novo em instantes." }, 504);
    }
    const j = await r.json().catch(() => null);
    const meta = j?.metaDados ?? {};
    if (!j || !j.retorno) {
      const msg = meta?.mensagem ? `${meta.resultado ?? "Falha"}: ${meta.mensagem}` : `HTTP ${r.status}`;
      return resp({ sucesso: false, erro: `A Direct Data não retornou o resultado (${msg}).`, resultado_id: meta?.resultadoId ?? null }, 502);
    }

    const resumo = resumir(j.retorno);
    const guardar = { retorno: j.retorno, meta: { consultaUid: meta.consultaUid ?? null, resultadoId: meta.resultadoId ?? null, resultado: meta.resultado ?? null, data: meta.data ?? null } };
    const { error: ie } = await admin.from("consultas_externas").insert({
      cnpj, fonte, resultado: guardar.retorno, tem_protesto: resumo.constam_protestos,
      custo_centavos: custo, consultado_por: pessoa.id,
    });
    return resp({ sucesso: true, do_cache: false, consultado_em: new Date().toISOString(), validade_dias: validadeDias, custo_centavos: custo, aviso_gravacao: ie ? ie.message : null, dados: resumo });
  } catch (e) {
    return resp({ sucesso: false, erro: String(e) }, 500);
  }
});
