// Edge Function: prospeccao-enviar-ficha (verify_jwt = true) - 22/12/2026.
// Botao "Enviar" da ficha da Prospeccao e da caixa de e-mail do Comercial: UM e-mail por clique de uma pessoa logada. Nao e o robo de envio (prospeccao-enviar) e nao o liga.
// Quem decide se pode (papel, reserva da empresa, chave PROSPECCAO_ENVIO_FICHA_LIBERADO, nao contatar, limite do dia, repetido) e o banco,
// na RPC prospeccao_trab_email_preparar, chamada com o login da pessoa. Ela tambem reserva o message_id ANTES do SMTP: nunca sai duas vezes.
// Modo teste das pessoas (PROSPECCAO_MODO_TESTE_PESSOA, separado do modo teste do robo): vai so para prospeccao_destinos_teste, e o toque nao e registrado na empresa.
//   ficha: { cnpj, para, assunto, corpo, anexos? } -> { ok, teste?, de?, erro? }
//   Comercial · E-mails: { caixa: true, responder_a?, rascunho?, para, cc?, assunto, corpo, anexos? } (RPC comercial_caixa_email_preparar; mesmas travas)
import { lerWhatsapp, montarCorpo } from "../_shared/assinaturaWhatsapp.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { admin, enviarEmail, lerCaixas, lerFlags, logar, smtpDaCaixa } from "../_shared/prospeccaoEdge.ts";
import { cabecalhosCaixa, acaoParaErroSmtp } from "../_shared/prospeccaoCaixa.ts";
import { certezaDeNaoEnviado, erroDeDestinatario, novoMessageId } from "../_shared/prospeccaoRegras.ts";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
// Recusa de regra volta com 200 e ok:false, para a tela mostrar o motivo (o cliente do Supabase esconde o corpo quando o status e de erro).
const resp = (c: unknown, status = 200) => new Response(JSON.stringify(c), { status, headers: { ...CORS, "Content-Type": "application/json" } });
type Preparado = { email_id: string; conversa_id: string; caixa_id: string; para: string | string[]; cc?: string[]; cnpj?: string | null; assunto: string; corpo: string; em_resposta: string | null; referencias: string | null; anexos?: { nome: string; tipo: string; caminho: string }[] };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return resp({ ok: false, erro: "Use POST." }, 405);
  const usuario = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } }, auth: { persistSession: false } });
  const b = await req.json().catch(() => ({})) as Record<string, unknown>;
  const cnpj = String(b.cnpj ?? "");

  try {
    // sem senha cadastrada nem chega a reservar o envio
    const { data: estado, error: eEst } = await usuario.rpc("prospeccao_trab_envio_estado");
    if (eEst) return resp({ ok: false, erro: "Sem permissão para enviar." });
    if (!(estado as { tem_senha?: boolean } | null)?.tem_senha) return resp({ ok: false, erro: "A senha da caixa de e-mail ainda não foi cadastrada." });

    const messageId = novoMessageId(crypto.randomUUID());
    const daCaixa = b.caixa === true;
    const idOuNulo = (v: unknown) => (typeof v === "string" && v ? v : null);
    const { data, error } = daCaixa
      ? await usuario.rpc("comercial_caixa_email_preparar", { p_responder_a: idOuNulo(b.responder_a), p_rascunho: idOuNulo(b.rascunho), p_para: String(b.para ?? ""), p_cc: String(b.cc ?? ""), p_assunto: String(b.assunto ?? ""), p_corpo: String(b.corpo ?? ""), p_message_id: messageId, p_anexos: Array.isArray(b.anexos) ? b.anexos : [] })
      : await usuario.rpc("prospeccao_trab_email_preparar", { p_cnpj: cnpj, p_para: String(b.para ?? ""), p_assunto: String(b.assunto ?? ""), p_corpo: String(b.corpo ?? ""), p_message_id: messageId, ...(Array.isArray(b.anexos) && b.anexos.length ? { p_anexos: b.anexos } : {}) });
    if (error) return resp({ ok: false, erro: error.message });
    const p = data as Preparado;

    const gravar = (campos: Record<string, unknown>) => admin.from("prospeccao_emails").update(campos).eq("id", p.email_id);
    const caixa = (await lerCaixas()).find((c) => c.id === p.caixa_id);
    const smtp = caixa ? await smtpDaCaixa(caixa) : null;
    if (!caixa || !smtp) { await gravar({ status_envio: "falhou", erro: "caixa sem credencial" }); return resp({ ok: false, erro: "A caixa de e-mail não está pronta." }); }

    // baixa os anexos antes de falar com o servidor de e-mail: se um faltar, nada sai
    const anexos: { filename: string; content: Uint8Array; contentType: string }[] = [];
    for (const a of p.anexos ?? []) {
      const { data: arq, error: eArq } = await admin.storage.from("prospeccao-anexos").download(a.caminho);
      if (eArq || !arq) { await gravar({ status_envio: "falhou", erro: "anexo indisponivel" }); return resp({ ok: false, erro: `Não consegui ler o anexo ${a.nome}. O e-mail não saiu; anexe de novo.` }); }
      anexos.push({ filename: a.nome, content: new Uint8Array(await arq.arrayBuffer()), contentType: a.tipo });
    }
    // assinatura do perfil de quem envia; sem perfil preenchido vale a da caixa
    const { data: minha } = await usuario.rpc("comercial_minha_assinatura");
    const assinatura = typeof minha === "string" && minha.trim() ? minha.trim() : `${caixa.assinatura}\n${caixa.endereco}\nwww.rbrcargo.com.br`;
    // um WhatsApp só (o da RBR, parâmetro RBR_WHATSAPP) com link clicável; o e-mail sai com as duas versões, texto e HTML simples
    const { data: zap } = await admin.from("parametros_sistema").select("valor").eq("chave", "RBR_WHATSAPP").maybeSingle();
    const corpoFinal = montarCorpo(p.corpo, assinatura, lerWhatsapp(zap?.valor));

    const f = await lerFlags();
    const cab = cabecalhosCaixa({ messageId, emResposta: p.em_resposta ? { messageId: p.em_resposta, referencias: p.referencias } : undefined });
    try {
      await enviarEmail(smtp, { para: [p.para].flat(), cc: p.cc ?? [], assunto: p.assunto, texto: corpoFinal.texto, html: corpoFinal.html, anexos, messageId, inReplyTo: cab.inReplyTo, references: cab.references, headers: cab.headers }, f.modoTestePessoa);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const codigo = (err as { responseCode?: number }).responseCode ?? null;
      const codigoErro = (err as { code?: string }).code ?? null;
      const certeza = certezaDeNaoEnviado(codigo, codigoErro);
      await gravar({ status_envio: certeza ? "falhou" : "incerto", erro: msg.slice(0, 250) });
      await logar("enviar", certeza ? "ficha_falhou" : "ficha_incerta", { caixa_id: caixa.id, erro: msg });
      const acao = acaoParaErroSmtp(codigo, codigoErro, msg, erroDeDestinatario(codigo, msg));
      return resp({
        ok: false,
        erro: !certeza ? "A conexão caiu no meio do envio. Confira a pasta Enviados antes de mandar de novo."
          : acao === "parar_caixa_autenticacao" ? "A Hostinger recusou a senha da caixa. O e-mail não saiu."
          : acao === "destinatario_invalido" ? "O e-mail do cliente não existe ou recusou a mensagem."
          : "O servidor de e-mail recusou agora. O e-mail não saiu; tente mais tarde.",
      });
    }

    // Daqui em diante o e-mail JA saiu: falha de gravacao vai para o log e nao vira "nao enviado" na tela.
    const { error: eStatus } = await gravar({ status_envio: "enviado", recebido_em: new Date().toISOString(), erro: null });
    if (eStatus) await logar("enviar", "ficha_status_nao_gravado", { caixa_id: caixa.id, erro: eStatus.message });
    await admin.from("prospeccao_conversas").update({ status: "aguardando_cliente", ultima_mensagem_em: new Date().toISOString(), atualizado_em: new Date().toISOString() }).eq("id", p.conversa_id);
    const cnpjToque = daCaixa ? p.cnpj : cnpj;
    if (!f.modoTestePessoa && cnpjToque) {
      const { error: eToque } = await usuario.rpc("prospeccao_trab_registrar", { p_cnpj: cnpjToque, p_canal: "email", p_resultado: "enviado", p_anotacao: `${p.assunto}\n\n${p.corpo}`.slice(0, 1000), p_retornar_em: null });
      // pela caixa, a empresa pode estar com outra pessoa: o e-mail fica na conversa do mesmo jeito
      if (eToque && !daCaixa) await logar("enviar", "ficha_toque_nao_gravado", { caixa_id: caixa.id, erro: eToque.message });
    }
    await logar("enviar", f.modoTestePessoa ? "ficha_teste" : "ficha_enviado", { caixa_id: caixa.id });
    return resp({ ok: true, teste: f.modoTestePessoa, de: caixa.endereco });
  } catch (e) {
    console.error(JSON.stringify({ fn: "prospeccao-enviar-ficha", erro: e instanceof Error ? e.message.slice(0, 200) : "erro" }));
    return resp({ ok: false, erro: "Não consegui enviar agora." });
  }
});
