// Edge Function: convite-cadastro (link público de cadastro do motorista, sem senha · 22/12/2026). Publicar sem verificação de JWT.
//
// Ações (corpo JSON, sempre com { codigo }):
//  - ver                                → primeiro nome, o que já foi enviado e o texto da autorização.
//  - arquivo  { tipo, arquivo }         → guarda (ou troca) um documento no bucket privado cadastro-documentos.
//  - concluir { nome, cpf, pix, aceito, assinatura } → grava o aceite com hora, IP e assinatura, e fecha o link.
//
// Segurança: acesso só pelo código (12 caracteres aleatórios, vence em 7 dias, morre ao concluir). Nunca devolve arquivo, CPF ou
// telefone. Mesma resposta para código inexistente. Limite de tentativas por IP e por convite. Nada vira cadastro aqui.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { codigoValido, ipDaRequisicao, primeiroNome } from "../link-motorista/regras.ts";
import { conviteFechado, decodificarArquivo, faltamObrigatorios, TERMO, tipoValido, validarAceite } from "./regras.ts";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const BUCKET = "cadastro-documentos";
const FECHADO = {
  concluido: "Seus documentos já chegaram na RBR Cargo. Obrigado!",
  cancelado: "Este link foi cancelado. Fale com a RBR Cargo.",
  vencido: "Este link venceu. Peça um novo para a RBR Cargo.",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS_HEADERS });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } });
  if (req.method !== "POST") return json({ ok: false, mensagem: "Use POST." }, 405);

  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const acao = String(body.acao ?? "");
    if (!["ver", "arquivo", "concluir"].includes(acao)) return json({ ok: false, mensagem: "Ação desconhecida." }, 400);
    const ip = ipDaRequisicao(req.headers.get("x-forwarded-for"));
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const excedeu = async (chave: string, limite: number) => {
      const desde = new Date(Date.now() - 60 * 60 * 1000).toISOString();
      const { count } = await admin.from("tentativas_acesso_publico").select("id", { count: "exact", head: true })
        .eq("chave", chave).eq("acao", "convite_cadastro").gte("criado_em", desde);
      if ((count ?? 0) >= limite) return true;
      await admin.from("tentativas_acesso_publico").insert({ chave, acao: "convite_cadastro" });
      return false;
    };
    const muitas = () => json({ ok: false, mensagem: "Muitas tentativas. Aguarde alguns minutos e tente de novo." }, 429);
    const invalido = () => json({ ok: false, mensagem: "Este link não é válido. Fale com a RBR Cargo." }, 404);

    if (await excedeu(`ip:${ip}`, 150)) return muitas();
    if (!codigoValido(body.codigo)) return invalido();
    const { data: c } = await admin.from("cadastro_convites")
      .select("id, nome, expira_em, revogado_em, concluido_em, aberto_em").eq("codigo", body.codigo).maybeSingle();
    if (!c) return invalido();
    const fechado = conviteFechado(c, Date.now());
    if (fechado) return json({ ok: false, motivo: fechado, mensagem: FECHADO[fechado] }, 410);

    const enviados = async () => ((await admin.from("cadastro_convites_arquivos").select("tipo").eq("convite_id", c.id)).data ?? []).map((a) => a.tipo as string);

    if (acao === "ver") {
      if (!c.aberto_em) await admin.from("cadastro_convites").update({ aberto_em: new Date().toISOString() }).eq("id", c.id);
      return json({ ok: true, nome: primeiroNome(c.nome), enviados: await enviados(), termo: TERMO.texto });
    }
    if (await excedeu(`convite:${c.id}`, 60)) return muitas();

    const subir = async (nome: string, arquivo: unknown) => {
      const a = decodificarArquivo(arquivo);
      if (!a.ok) return a;
      const path = `convite/${c.id}/${nome}-${Date.now()}.${a.ext}`;
      const { error } = await admin.storage.from(BUCKET).upload(path, a.bytes, { contentType: a.tipo });
      if (error) throw new Error(error.message);
      return { ok: true as const, path, tipo: a.tipo };
    };

    if (acao === "arquivo") {
      if (!tipoValido(body.tipo)) return json({ ok: false, mensagem: "Documento desconhecido." }, 400);
      const { data: antigo } = await admin.from("cadastro_convites_arquivos").select("path").eq("convite_id", c.id).eq("tipo", body.tipo).maybeSingle();
      const s = await subir(body.tipo, body.arquivo);
      if (!s.ok) return json({ ok: false, mensagem: s.erro }, 400);
      const { error } = await admin.from("cadastro_convites_arquivos").upsert({ convite_id: c.id, tipo: body.tipo, path: s.path, enviado_em: new Date().toISOString() });
      if (error) {
        await admin.storage.from(BUCKET).remove([s.path]);
        throw new Error(error.message);
      }
      if (antigo?.path) await admin.storage.from(BUCKET).remove([antigo.path]);
      return json({ ok: true, enviados: await enviados() });
    }

    // concluir
    const v = validarAceite(body);
    if (!v.ok) return json({ ok: false, mensagem: v.erro }, 400);
    const faltam = faltamObrigatorios(await enviados());
    if (faltam.length) return json({ ok: false, mensagem: `Falta mandar: ${faltam.join(" e ")}.` }, 400);
    const ass = await subir("assinatura", body.assinatura);
    if (!ass.ok || ass.tipo !== "image/png") return json({ ok: false, mensagem: "Assine com o dedo no quadro branco." }, 400);
    const { data: gravado, error } = await admin.from("cadastro_convites").update({
      aceite_nome: v.nome, aceite_cpf: v.cpf, pix: v.pix, aceite_versao: TERMO.versao, aceite_texto: TERMO.texto, aceite_ip: ip,
      assinatura_path: ass.path, concluido_em: new Date().toISOString(),
    }).eq("id", c.id).is("concluido_em", null).select("id");
    if (error || !gravado?.length) {
      await admin.storage.from(BUCKET).remove([ass.path]);
      if (error) throw new Error(error.message);
    }
    return json({ ok: true, mensagem: FECHADO.concluido });
  } catch (e) {
    console.error("convite-cadastro:", e instanceof Error ? e.message : e);
    return json({ ok: false, mensagem: "Não consegui agora. Tente de novo em instantes." }, 500);
  }
});
