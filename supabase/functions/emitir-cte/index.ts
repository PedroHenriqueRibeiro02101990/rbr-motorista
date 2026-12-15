// Edge Function: emitir-cte (v24)
//
// v24 (2026-11-03): CFOP 5932/6932 quando a prestação começa em UF diferente da UF da RBR; o 1º dígito segue
// início x fim da prestação (mesma UF = 5932, UFs diferentes = 6932). Mudança só em cte.ts. (v23 usava a UF do tomador
// e a SEFAZ recusou o 5932 em Brasília -> SP: rejeição 519.)
//
// v22 (2026-10-24, passo 4): NF-e do CLIENTE na operação (operacao_nfes). O CT-e cita todas as notas da operação e usa
// a soma de valor (vai para a averbação pelo XML) e de peso. Sem nota na operação, em produção fora do modo teste,
// bloqueia: a chave da cotação só vale em homologação ou em operação de teste (a RBR não emite NF-e em operação real).
//
// Emite o CT-e de uma operação via Focus NFe (POST /v2/cte, resposta assíncrona 202; status final via
// consultar-documento-fiscal). Lê os dados -> monta payload e bloqueios (cte.ts, testado em cte.test.ts) ->
// chama Focus -> grava em documentacao_operacao (upsert por operacao_id+tipo).
//
// v21 (2026-10-15): resposta traz `regras` (cada bloqueio/aviso com origem sefaz/antt/rbr/info) e os avisos da
// trava_teste_fiscal. Classificação em cte.ts; hoje nenhum bloqueio do CT-e é regra só da RBR.
// v20 (2026-10-09): natureza da operação do CT-e é sempre o texto fixo de transporte (cte.ts). Antes usava
// cotacoes.natureza_operacao, que em algumas cotações guarda a natureza da NF-e ("Venda") e iria para o CT-e.
//
// v19 (2026-10-08): data_emissao do CT-e vai com o fuso de Brasília (-03:00) em vez de UTC (+00:00). Mesmo
// instante, só muda a forma de escrever — elimina o fuso como dúvida na investigação da rejeição 230.
//
// v18 (2026-10-08): comparado com um CT-e real autorizado em SP: telefone do destinatário vira aviso (a SEFAZ
// aceita sem); componentes_valor com o frete.
//
// v17 (2026-10-07): conferido com a doc de campos da Focus (ConhecimentoTransporteXML): telefone de remetente e
// destinatário é obrigatório na Focus (volta a bloquear; vem do <fone> da NF-e ou do cadastro do cliente);
// municipio_emitente e códigos IBGE de remetente/destinatário; responsável técnico em campos planos
// (cnpj_/contato_/email_/telefone_responsavel_tecnico — o objeto aninhado não existe na Focus); sem icms_origem
// (não existe no CT-e); tomador "terceiro" = toma 4 com os dados do cadastro do cliente (nome literal em homologação).
//
// v16 (2026-10-07): homologação passa pelo MESMO caminho da produção. (1) Em homologação, nome de remetente e
// destinatário vão como "CT-E EMITIDO EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL" (exigência SEFAZ, rejeições
// 646/649); (2) remetente terceiro: endereço/IE vêm da aba NF-e da cotação (antes só aceitava a RBR como
// remetente); (3) cMunIni/cMunFim resolvidos em municipios_ibge (antes só origem São Paulo); municipio_envio
// passa a ser a sede da RBR; (4) destinatário usa o endereço da NF-e e, sem ele, o cadastro do cliente;
// telefone do destinatário deixa de bloquear (é opcional no leiaute); (5) tomador segue cotacoes.tomador_papel
// (remetente/destinatário; terceiro bloqueia); (6) valida CNPJs e a chave da NF-e (DV) antes de enviar;
// (7) `avisos` na resposta: o que muda por ser homologação e o que só a SEFAZ confere (ex.: SP valida se a NF-e
// existe — rejeição 661). O payload enviado continua salvo em documentacao_operacao.payload_enviado.
//
// v15 (2026-10-01): modo `previa: true` (payload + bloqueios, sem gravar nem chamar a Focus); peso bruto vem de
// cotacoes.peso_bruto_kg. v1–v14 (2026-09-29): Simples Nacional => icms_situacao_tributaria "90_simples_nacional"
// + indicador "1"; RNTRC de 8 dígitos; retirar_mercadoria "1"; nfes[].chave_nfe. Frete intramunicipal é NFS-e/ISS.
// CFOP assume destinatário estabelecimento comercial (5353 intra / 6353 inter) — revisar com o contador se mudar.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { montarCte, normalizarCidade } from "./cte.ts";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: CORS_HEADERS });
  }

  try {
    const { operacao_id, previa } = await req.json();
    if (!operacao_id || typeof operacao_id !== "string") {
      return jsonResponse({ sucesso: false, erro: "Informe operacao_id." }, 400);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    const authHeader = req.headers.get("Authorization") ?? "";
    const supabaseAsUser = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userError } = await supabaseAsUser.auth.getUser();
    if (userError || !userData?.user) {
      return jsonResponse({ sucesso: false, erro: "Não autenticado" }, 401);
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

    const { data: pessoaAtor } = await supabaseAdmin
      .from("pessoas")
      .select("papel")
      .eq("auth_user_id", userData.user.id)
      .maybeSingle();
    if (!pessoaAtor || pessoaAtor.papel !== "gestor_rbr") {
      return jsonResponse({ sucesso: false, erro: "Só um gestor RBR pode emitir CT-e." }, 403);
    }

    const { data: op, error: opError } = await supabaseAdmin
      .from("v_checklist_prontidao")
      .select("*")
      .eq("operacao_id", operacao_id)
      .maybeSingle();

    if (opError || !op) {
      return jsonResponse({ sucesso: false, erro: "Operação não encontrada." }, 404);
    }

    const { data: pf } = await supabaseAdmin
      .from("parametros_fiscais")
      .select(
        "endereco_logradouro, endereco_numero, endereco_complemento, endereco_bairro, endereco_cep, endereco_codigo_municipio, endereco_uf, responsavel_tecnico_cnpj, responsavel_tecnico_contato, responsavel_tecnico_email, responsavel_tecnico_telefone, rntrc, telefone_contato",
      )
      .eq("id", op.parametros_fiscais_id)
      .maybeSingle();

    // Dados da aba NF-e que a view não traz (endereços estruturados, IEs, tomador, peso) + cadastro do cliente
    // (tomador "terceiro" e reserva de telefone).
    let cotacao = null;
    let cliente = null;
    if (op.cotacao_id) {
      const { data: cot } = await supabaseAdmin
        .from("cotacoes")
        .select("cliente_id, peso_bruto_kg, nf_remetente_endereco, nf_remetente_ie, nf_destinatario_endereco, nf_destinatario_ie, tomador_papel")
        .eq("id", op.cotacao_id)
        .maybeSingle();
      if (cot) cotacao = { ...cot, peso_bruto_kg: cot.peso_bruto_kg != null ? Number(cot.peso_bruto_kg) : null };
      if (cot?.cliente_id) {
        const { data: cl } = await supabaseAdmin
          .from("clientes")
          .select("cnpj, cpf, razao_social, nome_fantasia, inscricao_estadual, celular_whatsapp, email, logradouro, numero_endereco, complemento, bairro, cidade, uf, cep")
          .eq("id", cot.cliente_id)
          .maybeSingle();
        cliente = cl;
      }
    }

    // Código IBGE pela cidade/UF da cotação (comparação sem acento/caixa, como no resto do sistema).
    async function codigoIbge(cidade: string | null, uf: string | null): Promise<string | null> {
      if (!cidade || !uf) return null;
      const { data } = await supabaseAdmin.from("municipios_ibge").select("cidade, codigo_ibge").eq("uf", uf);
      const alvo = normalizarCidade(cidade);
      return data?.find((m) => normalizarCidade(m.cidade) === alvo)?.codigo_ibge ?? null;
    }
    let municipioEmitente: string | null = null;
    if (pf?.endereco_codigo_municipio) {
      const { data: m } = await supabaseAdmin
        .from("municipios_ibge")
        .select("cidade")
        .eq("codigo_ibge", pf.endereco_codigo_municipio)
        .maybeSingle();
      municipioEmitente = m?.cidade ?? null;
    }

    const [{ data: nfesCliente }, { data: opTeste }] = await Promise.all([
      supabaseAdmin.from("operacao_nfes").select("chave_acesso, valor, peso_kg").eq("operacao_id", operacao_id).order("created_at"),
      supabaseAdmin.from("operacoes").select("eh_teste, documentos_outros").eq("id", operacao_id).maybeSingle(),
    ]);

    // Status do RNTRC lido do cadastro: NULL (nunca consultado) vira aviso; só status impeditivo da ANTT bloqueia.
    const [{ data: vRntrc }, { data: mRntrc }] = await Promise.all([
      op.veiculo_id ? supabaseAdmin.from("veiculos").select("rntrc_status").eq("id", op.veiculo_id).maybeSingle() : Promise.resolve({ data: null }),
      op.motorista_id ? supabaseAdmin.from("pessoas").select("rntrc_status").eq("id", op.motorista_id).maybeSingle() : Promise.resolve({ data: null }),
    ]);
    const { ambiente, bloqueios, avisos, regras, intramunicipal, payload } = montarCte({
      op: { ...op, veiculo_rntrc_status: vRntrc?.rntrc_status ?? null, motorista_rntrc_status: mRntrc?.rntrc_status ?? null },
      pf,
      cotacao,
      cliente,
      ibge: {
        inicio: await codigoIbge(op.cidade_origem, op.uf_origem),
        fim: await codigoIbge(op.cidade_destino, op.uf_destino),
      },
      municipioEmitente,
      agora: new Date(),
      nfesCliente: (nfesCliente ?? []).map((n) => ({
        chave_acesso: n.chave_acesso,
        valor: n.valor != null ? Number(n.valor) : null,
        peso_kg: n.peso_kg != null ? Number(n.peso_kg) : null,
      })),
      outrosDocumentos: Array.isArray(opTeste?.documentos_outros) ? opTeste.documentos_outros : [],
      ehTeste: opTeste?.eh_teste === true,
    });

    // Modo teste (cotacoes.eh_teste): trava invertida no banco — RBR remetente E destinatária, cliente = RBR,
    // valores até R$ 5. Fora do modo teste devolve teste=false e nada muda.
    const { data: trava, error: travaErr } = await supabaseAdmin.rpc("trava_teste_fiscal", { p_operacao_id: operacao_id, p_tipo: "cte" });
    if (travaErr) {
      return jsonResponse({ sucesso: false, erro: `Não consegui verificar o modo teste: ${travaErr.message}` }, 500);
    }
    if (trava?.teste === true && Array.isArray(trava.bloqueios)) bloqueios.push(...trava.bloqueios);
    if (trava?.teste === true && Array.isArray(trava.avisos)) avisos.push(...trava.avisos);

    const ref = `rbr-cte-${operacao_id}`;

    // Modo prévia (card de conferência): devolve o que SERIA enviado + o que falta, sem gravar nem chamar a Focus.
    if (previa === true) {
      return jsonResponse({
        sucesso: true,
        previa: true,
        ambiente,
        bloqueios,
        avisos,
        regras,
        payload,
      });
    }

    // Trava contra CT-e em dobro: já emitido nesta operação, não manda de novo.
    const { data: docAtual } = await supabaseAdmin
      .from("documentacao_operacao")
      .select("status, numero_documento")
      .eq("operacao_id", operacao_id)
      .eq("tipo", "cte")
      .maybeSingle();
    if (docAtual?.status === "emitido") {
      return jsonResponse({
        sucesso: false,
        erro: `Esta operação já tem CT-e autorizado${docAtual.numero_documento ? ` (nº ${docAtual.numero_documento})` : ""}. Para refazer, cancele ou use carta de correção.`,
      }, 409);
    }

    if (bloqueios.length > 0) {
      const mensagem = bloqueios.join(" ");
      await supabaseAdmin.from("documentacao_operacao").upsert(
        {
          operacao_id,
          tipo: "cte",
          status: "bloqueado",
          mensagem_erro: mensagem,
          ambiente,
          atualizado_em: new Date().toISOString(),
        },
        { onConflict: "operacao_id,tipo" },
      );
      return jsonResponse({
        sucesso: false,
        bloqueado: true,
        intramunicipal,
        motivos: bloqueios,
        avisos,
        regras,
        erro: mensagem,
      }, 422);
    }

    const { data: token, error: tokenError } = await supabaseAdmin.rpc("get_focus_nfe_token", {
      p_ambiente: ambiente,
    });
    if (tokenError || !token) {
      return jsonResponse({ sucesso: false, erro: "Token Focus NFe não encontrado no Vault." }, 503);
    }

    const baseUrl =
      ambiente === "producao"
        ? "https://api.focusnfe.com.br"
        : "https://homologacao.focusnfe.com.br";

    const focusResp = await fetch(`${baseUrl}/v2/cte?ref=${encodeURIComponent(ref)}`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${btoa(`${token}:`)}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const focusJson = await focusResp.json().catch(() => null);

    // A Focus recusa uma 2ª emissão com a mesma referência quando o CT-e já foi autorizado. Isso não é erro:
    // o CT-e existe. Volta para 'pendente' (sem mexer em chave/número já gravados) e o robô
    // sincronizar-documentos-fiscais busca status, PDF e XML na Focus em até 1 minuto.
    if (focusJson?.codigo === "cte_ja_autorizado") {
      await supabaseAdmin.from("documentacao_operacao").update({
        status: "pendente",
        referencia: ref,
        ambiente,
        mensagem_erro: null,
        atualizado_em: new Date().toISOString(),
      }).eq("operacao_id", operacao_id).eq("tipo", "cte");
      return jsonResponse({
        sucesso: true,
        status: "ja_autorizado",
        referencia: ref,
        aviso: "Este CT-e já estava autorizado. Não emiti outro: o sistema vai puxar o PDF e o XML em instantes.",
      });
    }

    if (focusResp.status !== 202 && !focusResp.ok) {
      const mensagemErro = focusJson?.mensagem
        ? `Focus NFe recusou: ${focusJson.mensagem}${focusJson.codigo ? ` (código ${focusJson.codigo})` : ""}`
        : `Focus NFe respondeu ${focusResp.status}.`;

      await supabaseAdmin.from("documentacao_operacao").upsert(
        {
          operacao_id,
          tipo: "cte",
          status: "erro",
          referencia: ref,
          ambiente,
          mensagem_erro: mensagemErro,
          payload_enviado: payload,
          payload_resposta: focusJson,
          atualizado_em: new Date().toISOString(),
        },
        { onConflict: "operacao_id,tipo" },
      );

      return jsonResponse({ sucesso: false, erro: mensagemErro, detalhe: focusJson }, 502);
    }

    await supabaseAdmin.from("documentacao_operacao").upsert(
      {
        operacao_id,
        tipo: "cte",
        status: "pendente",
        referencia: ref,
        ambiente,
        mensagem_erro: null,
        payload_enviado: payload,
        payload_resposta: focusJson,
        atualizado_em: new Date().toISOString(),
      },
      { onConflict: "operacao_id,tipo" },
    );

    return jsonResponse({
      sucesso: true,
      status: "processando_autorizacao",
      referencia: ref,
      aviso:
        ambiente === "homologacao"
          ? "Ambiente de homologação — este CT-e NÃO tem validade fiscal."
          : undefined,
      avisos,
      regras,
    });
  } catch (e) {
    return jsonResponse({ sucesso: false, erro: String(e) }, 500);
  }
});
