// Edge Function: link-motorista  (link público da viagem, sem senha · 02/12/2026)
//
// Ações (corpo JSON, sempre com { codigo }):
//  - ver                          → dados mínimos da viagem + passo atual + documentos. Conta a abertura (hora).
//  - local    { lat, lng, prec }  → grava onde o motorista estava ao abrir (um ponto, não rastreio).
//  - marcar   { passo, lat?, ... }→ passo = 'cheguei' (1º toque) | 'estou_aqui' (último toque, repetível) + local.
//  - canhoto  { foto, lat?, ... } → sobe a foto, marca a entrega (entregue_em) e libera o "Finalizar viagem".
//  - problema { motivo, texto }   → avisa os gestores no sino.
//
// Segurança:
//  - Sem login: o acesso é só pelo código (12 caracteres aleatórios). Código fora do formato nem consulta o banco.
//  - Mesma resposta para código inexistente: "link inválido".
//  - Nunca devolve valor de frete, margem, CNPJ, CPF ou telefone. Só cidade, carga, peso, placa e o 1º nome.
//  - O link morre quando a operação é finalizada/cancelada ou o MDF-e é encerrado.
//  - Limite de tentativas por IP (tentativas_acesso_publico). Chave de serviço só aqui dentro.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import {
  codigoValido,
  decodificarFoto,
  ipDaRequisicao,
  linkEncerrado,
  localizacaoValida,
  MOTIVOS_PROBLEMA,
  passoAtual,
  primeiroNome,
  STATUS_QUE_VIRAM_ENTREGUE,
  validarProblema,
} from "./regras.ts";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const ROTULO_DOC: Record<string, string> = { mdfe: "MDF-e (DAMDFE)", cte: "CT-e (DACTE)" };

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS_HEADERS });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } });
  if (req.method !== "POST") return json({ ok: false, erro: "Use POST." }, 405);

  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const acao = String(body.acao ?? "");
    const ip = ipDaRequisicao(req.headers.get("x-forwarded-for"));
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const excedeu = async (chave: string, a: string, limite: number) => {
      const desde = new Date(Date.now() - 60 * 60 * 1000).toISOString();
      const { count } = await admin
        .from("tentativas_acesso_publico")
        .select("id", { count: "exact", head: true })
        .eq("chave", chave)
        .eq("acao", a)
        .gte("criado_em", desde);
      if ((count ?? 0) >= limite) return true;
      await admin.from("tentativas_acesso_publico").insert({ chave, acao: a });
      return false;
    };
    const invalido = () => json({ ok: false, motivo: "invalido", mensagem: "Este link não é válido. Fale com a RBR Cargo." }, 404);

    if (!["ver", "local", "marcar", "canhoto", "problema"].includes(acao)) return json({ ok: false, erro: "Ação desconhecida." }, 400);
    if (await excedeu(`ip:${ip}`, "link_motorista", 200)) {
      return json({ ok: false, motivo: "limite", mensagem: "Muitas tentativas. Aguarde alguns minutos e tente de novo." }, 429);
    }
    if (!codigoValido(body.codigo)) return invalido();

    const { data: link } = await admin
      .from("links_motorista")
      .select("id, operacao_id, revogado_em, aberturas, primeira_abertura_em, cheguei_em, estou_aqui_em, canhoto_em")
      .eq("codigo", body.codigo)
      .maybeSingle();
    if (!link) return invalido();

    const { data: op } = await admin
      .from("operacoes")
      .select("id, status, deleted_at, liberada_em, entregue_em, peso_bruto, coleta_prevista, cotacao_id, veiculo_id, pessoa_alocada_id")
      .eq("id", link.operacao_id)
      .maybeSingle();
    if (!op) return invalido();

    const { data: docs } = await admin
      .from("documentacao_operacao")
      .select("tipo, status, url_pdf, encerrado_em, atualizado_em")
      .eq("operacao_id", op.id)
      .in("tipo", ["mdfe", "cte"])
      .order("atualizado_em", { ascending: false });
    const mdfeEmitido = (docs ?? []).find((d) => d.tipo === "mdfe" && d.status === "emitido");

    const agora = new Date().toISOString();
    const loc = localizacaoValida(body.lat, body.lng, body.prec);
    const registrar = (tipo: string, detalhe: string | null = null) =>
      admin.from("links_motorista_eventos").insert({
        link_id: link.id,
        operacao_id: op.id,
        tipo,
        detalhe,
        lat: loc?.lat ?? null,
        lng: loc?.lng ?? null,
        precisao_m: loc?.precisao ?? null,
        ip,
      });
    const guardarLocal = () =>
      loc
        ? admin.from("links_motorista").update({ ultima_lat: loc.lat, ultima_lng: loc.lng, ultima_precisao_m: loc.precisao, ultima_localizacao_em: agora }).eq("id", link.id)
        : Promise.resolve();
    const avisarGestores = async (tipo: string, conteudo: string) => {
      const { data: gestores } = await admin.from("pessoas").select("id").eq("papel", "gestor_rbr").is("deleted_at", null);
      if (gestores && gestores.length > 0) {
        await admin.from("notificacoes").insert(
          gestores.map((g: { id: string }) => ({ pessoa_id: g.id, tipo, referencia_id: op.id, canal: "push", status_entrega: "pendente", conteudo })),
        );
      }
    };
    const rotuloOp = `OP-${String(op.id).slice(0, 4)}`;

    const encerrado = linkEncerrado({
      revogado_em: link.revogado_em,
      status: op.status,
      deleted_at: op.deleted_at,
      mdfe_encerrado_em: mdfeEmitido?.encerrado_em ?? null,
    });

    if (acao === "ver") {
      await admin
        .from("links_motorista")
        .update({ aberturas: (link.aberturas ?? 0) + 1, ultima_abertura_em: agora, primeira_abertura_em: link.primeira_abertura_em ?? agora })
        .eq("id", link.id);
      await registrar("abriu");
      if (encerrado) {
        return json({ ok: false, motivo: "encerrado", mensagem: "Esta viagem já foi encerrada. Obrigado! Qualquer coisa, fale com a RBR Cargo." }, 410);
      }
      const [cot, veic, mot] = await Promise.all([
        op.cotacao_id
          ? admin.from("cotacoes").select("cidade_origem, uf_origem, cidade_destino, uf_destino, tipo_carga, nf_produto_predominante, peso_bruto_kg").eq("id", op.cotacao_id).maybeSingle()
          : Promise.resolve({ data: null }),
        op.veiculo_id ? admin.from("veiculos").select("placa").eq("id", op.veiculo_id).maybeSingle() : Promise.resolve({ data: null }),
        op.pessoa_alocada_id ? admin.from("pessoas").select("nome").eq("id", op.pessoa_alocada_id).maybeSingle() : Promise.resolve({ data: null }),
      ]);
      const c = cot.data as Record<string, unknown> | null;
      const cidade = (nome: unknown, uf: unknown) => [nome, uf].filter((x) => x && String(x).trim()).join("/") || null;
      const documentos = (docs ?? [])
        .filter((d) => d.status === "emitido" && d.url_pdf)
        .filter((d, i, arr) => arr.findIndex((x) => x.tipo === d.tipo) === i)
        .map((d) => ({ tipo: d.tipo, rotulo: ROTULO_DOC[d.tipo] ?? d.tipo, url: d.url_pdf }));
      return json({
        ok: true,
        viagem: {
          operacao: rotuloOp,
          motorista: primeiroNome((mot.data as { nome?: string } | null)?.nome),
          carga: (c?.nf_produto_predominante as string) || (c?.tipo_carga as string) || null,
          peso_kg: op.peso_bruto ?? (c?.peso_bruto_kg as number | null) ?? null,
          coleta: cidade(c?.cidade_origem, c?.uf_origem),
          coleta_prevista: op.coleta_prevista,
          entrega: cidade(c?.cidade_destino, c?.uf_destino),
          placa: (veic.data as { placa?: string } | null)?.placa ?? null,
        },
        passos: { cheguei_em: link.cheguei_em, estou_aqui_em: link.estou_aqui_em, canhoto_em: link.canhoto_em },
        passo_atual: passoAtual(link),
        documentos,
      });
    }

    if (encerrado) {
      return json({ ok: false, motivo: "encerrado", mensagem: "Esta viagem já foi encerrada. Não precisa fazer mais nada." }, 410);
    }

    if (acao === "local") {
      if (!loc) return json({ ok: true, gravado: false });
      await guardarLocal();
      await registrar("localizacao");
      return json({ ok: true, gravado: true });
    }

    if (acao === "marcar") {
      const passo = String(body.passo ?? "");
      if (passo !== "cheguei" && passo !== "estou_aqui") return json({ ok: false, erro: "Passo desconhecido." }, 400);
      // "Cheguei" guarda só o primeiro toque; "Estou aqui" guarda o último (pode tocar várias vezes na estrada).
      if (passo === "cheguei") await admin.from("links_motorista").update({ cheguei_em: agora }).eq("id", link.id).is("cheguei_em", null);
      else await admin.from("links_motorista").update({ estou_aqui_em: agora }).eq("id", link.id);
      await guardarLocal();
      await registrar(passo);
      const { data: atual } = await admin.from("links_motorista").select("cheguei_em, estou_aqui_em, canhoto_em").eq("id", link.id).single();
      return json({ ok: true, passos: atual, passo_atual: passoAtual(atual!) });
    }

    if (acao === "problema") {
      if (await excedeu(`link:${link.id}`, "link_motorista_problema", 20)) {
        return json({ ok: false, motivo: "limite", mensagem: "Já recebemos seus avisos. A RBR vai te chamar." }, 429);
      }
      const v = validarProblema(body.motivo, body.texto);
      if (!v.ok) return json({ ok: false, motivo: "dados", mensagem: v.erro }, 400);
      const detalhe = `${MOTIVOS_PROBLEMA[v.motivo]}${v.texto ? `: ${v.texto}` : ""}`;
      await guardarLocal();
      await registrar("problema", detalhe);
      await avisarGestores("link_motorista_problema", `${rotuloOp} · motorista avisou: ${detalhe}`);
      return json({ ok: true });
    }

    // canhoto
    if (await excedeu(`link:${link.id}`, "link_motorista_canhoto", 15)) {
      return json({ ok: false, motivo: "limite", mensagem: "Muitas fotos enviadas. Fale com a RBR Cargo." }, 429);
    }
    const foto = decodificarFoto(body.foto);
    if (!foto.ok) return json({ ok: false, motivo: "dados", mensagem: foto.erro }, 400);
    const path = `${op.id}/canhoto/link-${Date.now()}.${foto.ext}`;
    const up = await admin.storage.from("operacao-fotos").upload(path, foto.bytes, { contentType: foto.tipo, upsert: false });
    if (up.error) {
      console.error("link-motorista upload:", up.error.message);
      return json({ ok: false, mensagem: "Não consegui guardar a foto. Tente de novo." }, 500);
    }
    await admin.from("operacao_checklist_fotos").insert({ operacao_id: op.id, etapa: "canhoto", foto_url: path });

    // Antes da liberação para coleta não existe entrega: guarda a foto, mas NÃO marca entregue (senão o "Finalizar viagem"
    // libera o encerramento do MDF-e antes da viagem). O gestor confere a foto no sino.
    if (!op.liberada_em) {
      await guardarLocal();
      await registrar("canhoto", "antes_da_liberacao");
      await avisarGestores("link_motorista_canhoto", `${rotuloOp} · chegou uma foto de canhoto ANTES da liberação para coleta. Confira a foto; a entrega não foi marcada.`);
      return json({ ok: true, passo_atual: passoAtual(link), aviso: "A RBR vai conferir a foto. Se a viagem ainda não começou, siga normalmente." });
    }
    await admin.from("links_motorista").update({ canhoto_em: agora, canhoto_path: path }).eq("id", link.id);

    // Marca a entrega. Se a operação está num status que pode virar "entregue", vira. Senão (ex.: status parado
    // por falta de atualização), grava só entregue_em: é o que o botão "Finalizar viagem" passa a olhar.
    const viraEntregue = STATUS_QUE_VIRAM_ENTREGUE.includes(String(op.status)) && !!op.liberada_em;
    let statusOk = false;
    if (viraEntregue) {
      const r = await admin.from("operacoes").update({ status: "entregue", comprovante_entrega_path: path }).eq("id", op.id);
      statusOk = !r.error;
      if (r.error) console.error("link-motorista status:", r.error.message);
    }
    if (!statusOk) {
      const r = await admin.from("operacoes").update({ entregue_em: op.entregue_em ?? agora, comprovante_entrega_path: path }).eq("id", op.id);
      if (r.error) console.error("link-motorista entregue_em:", r.error.message);
    }
    await guardarLocal();
    await registrar("canhoto");
    await avisarGestores("link_motorista_canhoto", `${rotuloOp} · canhoto recebido pelo link. Já dá para finalizar a viagem (encerrar o MDF-e).`);
    return json({ ok: true, passo_atual: "pronto" });
  } catch (e) {
    console.error("link-motorista:", e instanceof Error ? e.message : "erro");
    return json({ ok: false, erro: "Não foi possível concluir agora. Tente de novo em instantes." }, 500);
  }
});
