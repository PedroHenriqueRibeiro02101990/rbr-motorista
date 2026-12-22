// Edge Function: link-motorista  (link público da viagem, sem senha · 02/12/2026)
//
// Ações (corpo JSON, sempre com { codigo }):
//  - ver                          → dados mínimos da viagem + passo atual + documentos. Conta a abertura (hora).
//  - local    { lat, lng, prec }  → grava onde o motorista estava ao abrir (um ponto, não rastreio).
//  - estado                       → passo atual e documentos, sem contar abertura (a página pergunta enquanto espera).
//  - marcar   { passo, lat?, ... }→ 'cheguei' | 'estou_aqui' (repetível) | 'chegou_cliente' | 'carregado' e 'descarregado' sem foto.
//  - foto     { etapa, foto, ...} → 'carregado' (caminhão carregado) | 'descarregado' (baú vazio).
//  - canhoto  { foto, lat?, ... } → sobe a foto, marca a entrega e libera o "Finalizar viagem".
//  Cada toque leva o status da viagem junto (statusPelosToques): chegou = carregando, carregou = em trânsito, descarregou = entregue.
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
  statusPelosToques,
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

    if (!["ver", "estado", "local", "marcar", "foto", "canhoto", "problema"].includes(acao)) return json({ ok: false, erro: "Ação desconhecida." }, 400);
    // "estado" tem conta própria: a página pergunta de minuto em minuto e vários motoristas dividem o mesmo IP da operadora.
    if (await excedeu(`ip:${ip}`, acao === "estado" ? "link_motorista_estado" : "link_motorista", acao === "estado" ? 1200 : 200)) {
      return json({ ok: false, motivo: "limite", mensagem: "Muitas tentativas. Aguarde alguns minutos e tente de novo." }, 429);
    }
    if (!codigoValido(body.codigo)) return invalido();

    const { data: link } = await admin
      .from("links_motorista")
      .select("id, operacao_id, revogado_em, aberturas, primeira_abertura_em, cheguei_em, carregado_em, estou_aqui_em, chegou_cliente_em, descarregado_em, canhoto_em")
      .eq("codigo", body.codigo)
      .maybeSingle();
    if (!link) return invalido();

    const { data: op } = await admin
      .from("operacoes")
      .select("id, status, deleted_at, liberada_em, coleta_em, entregue_em, peso_bruto, coleta_prevista, cotacao_id, veiculo_id, pessoa_alocada_id")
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
    // Pode rodar: a Operação liberou ou o MDF-e já está autorizado.
    const liberado = !!op.liberada_em || !!mdfeEmitido;
    const passosDe = (l: typeof link) => ({
      cheguei_em: l.cheguei_em, carregado_em: l.carregado_em, estou_aqui_em: l.estou_aqui_em,
      chegou_cliente_em: l.chegou_cliente_em, descarregado_em: l.descarregado_em, canhoto_em: l.canhoto_em,
    });
    const documentos = (docs ?? [])
      .filter((d) => d.status === "emitido" && d.url_pdf)
      .filter((d, i, arr) => arr.findIndex((x) => x.tipo === d.tipo) === i)
      .map((d) => ({ tipo: d.tipo, rotulo: ROTULO_DOC[d.tipo] ?? d.tipo, url: d.url_pdf }));
    // Leva o status da operação até onde os toques já chegaram. Se o banco recusar, o toque continua gravado e o Quadro anda por ele.
    const acompanharStatus = async (l: typeof link, extra: Record<string, unknown> = {}): Promise<boolean> => {
      const novo = statusPelosToques(l, op.status, !!op.liberada_em);
      if (!novo) return false;
      const r = await admin.from("operacoes")
        .update({ status: novo, coleta_em: op.coleta_em ?? l.cheguei_em ?? l.carregado_em ?? agora, ...extra })
        .eq("id", op.id).eq("status", op.status);
      if (r.error) console.error("link-motorista status:", r.error.message);
      return !r.error;
    };
    const gravarPasso = async (campos: Record<string, unknown>) => {
      const { data, error } = await admin.from("links_motorista").update(campos).eq("id", link.id)
        .select("id, operacao_id, revogado_em, aberturas, primeira_abertura_em, cheguei_em, carregado_em, estou_aqui_em, chegou_cliente_em, descarregado_em, canhoto_em")
        .single();
      if (error || !data) throw new Error(error?.message ?? "toque não gravado");
      return data;
    };
    // Carregou antes dos documentos: ele fica parado esperando, então a equipe precisa saber na hora.
    const avisarSeEspera = async (l: typeof link) => {
      if (passoAtual(l, liberado) === "esperar") {
        await avisarGestores("link_motorista_problema", `${rotuloOp} · motorista já carregou e está parado esperando os documentos.`);
      }
    };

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
        passos: passosDe(link),
        passo_atual: passoAtual(link, liberado),
        liberado,
        documentos,
      });
    }

    if (encerrado) {
      return json({ ok: false, motivo: "encerrado", mensagem: "Esta viagem já foi encerrada. Não precisa fazer mais nada." }, 410);
    }

    if (acao === "estado") {
      return json({ ok: true, passos: passosDe(link), passo_atual: passoAtual(link, liberado), liberado, documentos });
    }

    if (acao === "local") {
      if (!loc) return json({ ok: true, gravado: false });
      await guardarLocal();
      await registrar("localizacao");
      return json({ ok: true, gravado: true });
    }

    if (acao === "marcar") {
      const passo = String(body.passo ?? "");
      // "Estou aqui" guarda o último toque (pode tocar várias vezes na estrada); os outros guardam o primeiro.
      // 'carregado' e 'descarregado' sem foto: tem lugar que não deixa fotografar, e a viagem não pode parar por isso.
      const CAMPO: Record<string, "cheguei_em" | "carregado_em" | "estou_aqui_em" | "chegou_cliente_em" | "descarregado_em"> = {
        cheguei: "cheguei_em", carregado: "carregado_em", estou_aqui: "estou_aqui_em", chegou_cliente: "chegou_cliente_em", descarregado: "descarregado_em",
      };
      const campo = CAMPO[passo];
      if (!campo) return json({ ok: false, erro: "Passo desconhecido." }, 400);
      const primeiro = !link[campo];
      const l = passo === "estou_aqui" || primeiro ? await gravarPasso({ [campo]: agora }) : link;
      await guardarLocal();
      await registrar(passo, passo === "carregado" || passo === "descarregado" ? "sem_foto" : null);
      await acompanharStatus(l);
      if (passo === "carregado" && primeiro) await avisarSeEspera(l);
      return json({ ok: true, passos: passosDe(l), passo_atual: passoAtual(l, liberado), liberado, documentos });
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

    // Fotos: caminhão carregado, baú vazio e canhoto.
    const etapa = acao === "canhoto" ? "canhoto" : String(body.etapa ?? "");
    const PASTA: Record<string, string> = { carregado: "carregamento", descarregado: "descarga", canhoto: "canhoto" };
    if (!PASTA[etapa]) return json({ ok: false, erro: "Foto desconhecida." }, 400);
    if (await excedeu(`link:${link.id}`, "link_motorista_canhoto", 30)) {
      return json({ ok: false, motivo: "limite", mensagem: "Muitas fotos enviadas. Fale com a RBR Cargo." }, 429);
    }
    const foto = decodificarFoto(body.foto);
    if (!foto.ok) return json({ ok: false, motivo: "dados", mensagem: foto.erro }, 400);
    const path = `${op.id}/${PASTA[etapa]}/link-${Date.now()}.${foto.ext}`;
    const up = await admin.storage.from("operacao-fotos").upload(path, foto.bytes, { contentType: foto.tipo, upsert: false });
    if (up.error) {
      console.error("link-motorista upload:", up.error.message);
      return json({ ok: false, mensagem: "Não consegui guardar a foto. Tente de novo." }, 500);
    }
    await admin.from("operacao_checklist_fotos").insert({ operacao_id: op.id, etapa: PASTA[etapa], foto_url: path });

    if (etapa !== "canhoto") {
      const primeiro = etapa === "carregado" ? !link.carregado_em : !link.descarregado_em;
      const l = await gravarPasso(etapa === "carregado"
        ? { carregado_em: link.carregado_em ?? agora, carregado_path: path }
        : { descarregado_em: link.descarregado_em ?? agora, descarregado_path: path });
      await guardarLocal();
      await registrar(etapa);
      await acompanharStatus(l);
      if (etapa === "carregado" && primeiro) await avisarSeEspera(l);
      return json({ ok: true, passos: passosDe(l), passo_atual: passoAtual(l, liberado), liberado, documentos });
    }

    // Antes da liberação para coleta não existe entrega: guarda a foto, mas NÃO marca entregue (senão o "Finalizar viagem"
    // libera o encerramento do MDF-e antes da viagem). O gestor confere a foto no sino.
    // MDF-e autorizado e caminhão carregado também valem: a viagem existiu, só faltou alguém liberar no sistema.
    if (!op.liberada_em && !(mdfeEmitido && link.carregado_em)) {
      await guardarLocal();
      await registrar("canhoto", "antes_da_liberacao");
      await avisarGestores("link_motorista_canhoto", `${rotuloOp} · chegou uma foto de canhoto ANTES da liberação para coleta. Confira a foto; a entrega não foi marcada.`);
      return json({ ok: true, passos: passosDe(link), passo_atual: passoAtual(link, liberado), aviso: "A RBR vai conferir a foto. Se a viagem ainda não começou, siga normalmente." });
    }
    const l = await gravarPasso({ canhoto_em: agora, canhoto_path: path });

    // Marca a entrega. Se o status não pode virar "entregue" (parado por falta de atualização, ou já entregue na descarga),
    // grava só entregue_em e a foto: é o que o botão "Finalizar viagem" olha.
    const statusOk = await acompanharStatus(l, { comprovante_entrega_path: path });
    if (!statusOk) {
      const r = await admin.from("operacoes").update({ entregue_em: op.entregue_em ?? agora, comprovante_entrega_path: path }).eq("id", op.id);
      if (r.error) console.error("link-motorista entregue_em:", r.error.message);
    }
    await guardarLocal();
    await registrar("canhoto");
    await avisarGestores("link_motorista_canhoto", `${rotuloOp} · canhoto recebido pelo link. Já dá para finalizar a viagem (encerrar o MDF-e).`);
    return json({ ok: true, passos: passosDe(l), passo_atual: "pronto" });
  } catch (e) {
    console.error("link-motorista:", e instanceof Error ? e.message : "erro");
    return json({ ok: false, erro: "Não foi possível concluir agora. Tente de novo em instantes." }, 500);
  }
});
