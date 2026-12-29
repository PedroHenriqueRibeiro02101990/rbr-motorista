// Edge Function: xmls-contador
//
// Devolve os XMLs dos CT-e autorizados de um mês, para o Gestor montar o ZIP do contador.
// Existe porque o endereço do XML na Focus não aceita download direto pelo navegador (sem CORS).
// Só lê: não muda nada no banco e não manda e-mail. Só gestor_rbr (publicar com verify_jwt = true).
//
// Entrada: { mes: "AAAA-MM" }. Saída: { sucesso, arquivos: [{ nome, xml }], faltas: [número do CT-e] }

import { loginDeTeste, MSG_LOGIN_DE_TESTE } from "../_shared/recusaTeste.ts";
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const resposta = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } });

/** Só o armazenamento da Focus: o endereço vem do banco, mas a função não busca em outro lugar. */
const enderecoDaFocus = (u: string | null) => {
  try {
    const url = new URL(u ?? "");
    return url.protocol === "https:" && /^focusnfe\.s3\.[a-z0-9-]+\.amazonaws\.com$/.test(url.hostname);
  } catch {
    return false;
  }
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS_HEADERS });
  try {
    const { mes } = await req.json();
    if (typeof mes !== "string" || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(mes)) return resposta({ sucesso: false, erro: "Informe o mês (AAAA-MM)." }, 400);

    // Consulta com o login de quem pediu: valem as regras de acesso do banco.
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    if (await loginDeTeste(db)) return resposta({ sucesso: false, erro: MSG_LOGIN_DE_TESTE }, 403);
    const { data: papel } = await db.rpc("current_papel");
    if (papel !== "gestor_rbr") return resposta({ sucesso: false, erro: "Só a RBR baixa os XMLs." }, 403);

    // O mês sai da chave de acesso (posições 3 a 6 = AAMM): a data de emissão nem sempre está gravada.
    const { data, error } = await db
      .from("documentacao_operacao")
      .select("numero_documento, chave_acesso, url_xml")
      .eq("tipo", "cte")
      .eq("ambiente", "producao")
      .eq("status", "emitido")
      .like("chave_acesso", `__${mes.slice(2, 4)}${mes.slice(5, 7)}%`)
      .limit(500);
    if (error) throw error;

    const arquivos: { nome: string; xml: string }[] = [];
    const faltas: string[] = [];
    const fila = [...(data ?? [])];
    await Promise.all(Array.from({ length: 6 }, async () => {
      for (let d = fila.pop(); d; d = fila.pop()) {
        const r = enderecoDaFocus(d.url_xml) ? await fetch(d.url_xml!, { redirect: "error", signal: AbortSignal.timeout(15_000) }).catch(() => null) : null;
        if (r?.ok) arquivos.push({ nome: `CTe-${d.numero_documento ?? "sem-numero"}-${d.chave_acesso}.xml`, xml: await r.text() });
        else faltas.push(d.numero_documento ?? d.chave_acesso);
      }
    }));
    return resposta({ sucesso: true, arquivos, faltas });
  } catch (e) {
    console.error("xmls-contador", e);
    return resposta({ sucesso: false, erro: "Não consegui juntar os XMLs. Tente de novo." }, 500);
  }
});
