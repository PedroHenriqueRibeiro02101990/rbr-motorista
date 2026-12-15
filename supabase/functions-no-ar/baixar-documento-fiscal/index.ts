// Edge Function: baixar-documento-fiscal (v2)
//
// v2: links absolutos da Focus apontam para o S3 (focusnfe.s3...amazonaws.com) e o S3 devolve 403 se vier o header
// Authorization — agora o token só vai quando o host é a API da Focus; se der 401/403, tenta o outro modo.
//
// Entrega o PDF (DANFE / DACTE / DAMDFE) ou o XML de um documento fiscal da operação para o gestor baixar.
// Body: { operacao_id, tipo: "nfe" | "cte" | "mdfe", formato?: "pdf" | "xml" (padrão "pdf") }.
// Só gestor RBR. Busca o arquivo na Focus NFe (ambiente do documento) e devolve os bytes com
// Content-Disposition: attachment — o app baixa como Blob (supabase.functions.invoke devolve Blob para application/pdf|xml).
// CT-e/MDF-e: usa o ambiente e a referência de documentacao_operacao; NF-e: ref rbr-nfe-prod-/rbr-nfe-teste-<cotacao_id>
// conforme o ambiente fiscal atual.
// Erros voltam em JSON { sucesso:false, erro } com status 4xx/5xx.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Expose-Headers": "content-disposition",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

const digitos = (v: unknown) => String(v ?? "").replace(/\D/g, "");

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS_HEADERS });

  try {
    const { operacao_id, tipo, formato } = await req.json();
    const fmt = formato === "xml" ? "xml" : "pdf";
    if (!operacao_id || typeof operacao_id !== "string" || (tipo !== "nfe" && tipo !== "cte" && tipo !== "mdfe")) {
      return jsonResponse({ sucesso: false, erro: 'Informe operacao_id e tipo ("nfe", "cte" ou "mdfe").' }, 400);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    const supabaseAsUser = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: userData, error: userError } = await supabaseAsUser.auth.getUser();
    if (userError || !userData?.user) return jsonResponse({ sucesso: false, erro: "Não autenticado" }, 401);

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);
    const { data: pessoaAtor } = await supabaseAdmin
      .from("pessoas")
      .select("papel")
      .eq("auth_user_id", userData.user.id)
      .maybeSingle();
    if (!pessoaAtor || pessoaAtor.papel !== "gestor_rbr") {
      return jsonResponse({ sucesso: false, erro: "Só um gestor RBR pode baixar documentos fiscais." }, 403);
    }

    // 1) ambiente + referência + chave
    let ambiente: "producao" | "homologacao" = "homologacao";
    let ref: string | null = null;
    let chave: string | null = null;
    let caminhoSalvo: string | null = null;
    const segmento: "nfe" | "cte" | "mdfe" = tipo;

    if (tipo === "nfe") {
      const { data: op } = await supabaseAdmin
        .from("v_checklist_prontidao")
        .select("cotacao_id, ambiente_fiscal")
        .eq("operacao_id", operacao_id)
        .maybeSingle();
      if (!op?.cotacao_id) return jsonResponse({ sucesso: false, erro: "Operação sem cotação." }, 404);
      ambiente = op.ambiente_fiscal === "producao" ? "producao" : "homologacao";
      ref = ambiente === "producao" ? `rbr-nfe-prod-${op.cotacao_id}` : `rbr-nfe-teste-${op.cotacao_id}`;
      const { data: cot } = await supabaseAdmin
        .from("cotacoes")
        .select("nf_chave_acesso")
        .eq("id", op.cotacao_id)
        .maybeSingle();
      chave = cot?.nf_chave_acesso ?? null;
    } else {
      const { data: doc } = await supabaseAdmin
        .from("documentacao_operacao")
        .select("referencia, ambiente, chave_acesso, url_pdf, url_xml")
        .eq("operacao_id", operacao_id)
        .eq("tipo", tipo)
        .maybeSingle();
      if (!doc?.referencia) return jsonResponse({ sucesso: false, erro: `Esta operação não tem ${tipo.toUpperCase()} emitido.` }, 404);
      ambiente = doc.ambiente === "producao" ? "producao" : "homologacao";
      ref = doc.referencia;
      chave = doc.chave_acesso ?? null;
      caminhoSalvo = fmt === "pdf" ? doc.url_pdf : doc.url_xml;
    }

    const { data: token, error: tokenError } = await supabaseAdmin.rpc("get_focus_nfe_token", { p_ambiente: ambiente });
    if (tokenError || !token) return jsonResponse({ sucesso: false, erro: "Token Focus NFe não encontrado no Vault." }, 503);
    const auth = `Basic ${btoa(`${token}:`)}`;
    const base = ambiente === "producao" ? "https://api.focusnfe.com.br" : "https://homologacao.focusnfe.com.br";

    // 2) caminho do arquivo: o salvo no banco ou, se não houver, o que a Focus devolve na consulta
    let caminho = caminhoSalvo;
    if (!caminho) {
      const r = await fetch(`${base}/v2/${segmento}/${encodeURIComponent(ref!)}`, { headers: { Authorization: auth } });
      const j = await r.json().catch(() => null);
      if (!r.ok) {
        return jsonResponse({ sucesso: false, erro: j?.mensagem ?? `Focus NFe respondeu ${r.status} ao consultar o documento.`, detalhe: j }, 502);
      }
      if (j?.status !== "autorizado" && j?.status !== "cancelado" && j?.status !== "encerrado") {
        return jsonResponse({ sucesso: false, erro: `Documento ainda não está autorizado (status: ${j?.status ?? "desconhecido"}).` }, 422);
      }
      chave = chave ?? (digitos(j?.chave_nfe ?? j?.chave_cte ?? j?.chave_mdfe ?? j?.chave) || null);
      caminho = fmt === "pdf"
        ? (j?.caminho_danfe ?? j?.caminho_dacte ?? j?.caminho_damdfe ?? j?.caminho_pdf ?? null)
        : (j?.caminho_xml_nota_fiscal ?? j?.caminho_xml_cte ?? j?.caminho_xml ?? null);
    }
    if (!caminho) return jsonResponse({ sucesso: false, erro: `A Focus não devolveu o ${fmt.toUpperCase()} deste documento.` }, 404);

    const url = /^https?:\/\//i.test(caminho) ? caminho : `${base}${caminho.startsWith("/") ? "" : "/"}${caminho}`;
    const hostFocusApi = new URL(url).host.endsWith("focusnfe.com.br");
    let arq = await fetch(url, hostFocusApi ? { headers: { Authorization: auth } } : {});
    if (!arq.ok && (arq.status === 401 || arq.status === 403)) {
      arq = await fetch(url, hostFocusApi ? {} : { headers: { Authorization: auth } });
    }
    if (!arq.ok) {
      return jsonResponse({ sucesso: false, erro: `Não consegui baixar o arquivo na Focus (HTTP ${arq.status}).` }, 502);
    }
    const bytes = new Uint8Array(await arq.arrayBuffer());
    const rotulo = { nfe: "NFe", cte: "CTe", mdfe: "MDFe" }[tipo as "nfe" | "cte" | "mdfe"];
    const nome = `${rotulo}-${digitos(chave) || ref}${ambiente === "homologacao" ? "-HOMOLOGACAO" : ""}.${fmt}`;
    return new Response(bytes, {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        "Content-Type": fmt === "pdf" ? "application/pdf" : "application/xml",
        "Content-Disposition": `attachment; filename="${nome}"`,
      },
    });
  } catch (e) {
    return jsonResponse({ sucesso: false, erro: String(e) }, 500);
  }
});
