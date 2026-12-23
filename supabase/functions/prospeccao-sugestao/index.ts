// Edge Function: prospeccao-sugestao (verify_jwt = true) - 22/12/2026.
// Ponte entre a ficha do Meu dia e a IA gratuita (FreeLLM no PC, pelo Agente RBR). Mesmo desenho da fila de fotos (extrair-documento/fila.ts):
// o vendedor pede pela RPC prospeccao_trab_pedir_sugestao; o Agente pega aqui, pergunta ao FreeLLM e devolve; aqui se valida e grava o RASCUNHO.
// Tipo "caixa" (Comercial · E-mails): cada e-mail que chega volta com resumo, classe, dados e rascunho; os exemplos vem de comercial_ia_aprendizado.
// Nao envia e-mail nem WhatsApp. Entram so o login do Agente do PC (agente_central, pega tudo) e o login da ponte do Muse (agente_muse, so primeiro_contato); ele nunca le tabela direto nem usa chave de servico.
//   agente_pegar     { max }                       -> { tarefas: [{ id, mensagens }] }
//   agente_resultado { id, campos?, provedor?, erro?, definitivo? }
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { provedorSeguro } from "../_shared/leituraFila.ts";
import { type Aprendizado, lerCaixaIa, lerSugestao, MAX_TENTATIVAS_SUGESTAO, mensagensParaPapel, papelAceito, montarMensagens, montarMensagensCaixa, SUGESTAO_EXPIRA_S, tipoPermitido, TIPOS_POR_PAPEL, type MsgContexto } from "../_shared/prospeccaoSugestao.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const resp = (c: unknown, status = 200) => new Response(JSON.stringify(c), { status, headers: { "Content-Type": "application/json" } });
const log = (o: Record<string, unknown>) => console.log(JSON.stringify({ fn: "prospeccao-sugestao", ...o })); // sem texto nem nome de cliente

Deno.serve(async (req) => {
  if (req.method !== "POST") return resp({ sucesso: false, erro: "Metodo invalido." }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const comoUsuario = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
    const { data: u } = await comoUsuario.auth.getUser();
    if (!u?.user) return resp({ sucesso: false, erro: "Nao autenticado." }, 401);
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const { data: ator } = await admin.from("pessoas").select("papel").eq("auth_user_id", u.user.id).maybeSingle();
    const papel = String(ator?.papel ?? "");
    if (!papelAceito(papel)) return resp({ sucesso: false, erro: "Sem permissao." }, 403);
    const restrito = TIPOS_POR_PAPEL[papel] !== "todos"; // agente_muse: so os tipos da lista

    const body = await req.json().catch(() => ({})) as Record<string, unknown>;
    const agora = new Date().toISOString();
    const fila = () => admin.from("prospeccao_ia_pedidos");
    // deno-lint-ignore no-explicit-any
    const soMeus = <T>(q: T): T => (restrito ? (q as any).in("tipo", TIPOS_POR_PAPEL[papel] as readonly string[]) : q);
    // conversa com o mesmo contato (as 8 ultimas ate a mensagem) + o que a IA ja aprendeu
    const tarefaCaixa = async (id: string, instrucao: string | null, empresa: Parameters<typeof montarMensagensCaixa>[0]["empresa"]) => {
      const { data: m } = await admin.from("prospeccao_caixa_mensagens").select("caixa, contato, assunto, classe, recebido_em").eq("id", id).maybeSingle();
      if (!m) return null;
      const [{ data: fio }, { data: resp }, { data: corr }] = await Promise.all([
        admin.from("prospeccao_caixa_mensagens").select("direcao, corpo_texto").eq("caixa", m.caixa).eq("contato", m.contato ?? "").in("pasta", ["entrada", "quentes", "enviados", "arquivados"]).lte("recebido_em", m.recebido_em).order("recebido_em", { ascending: false }).limit(8),
        admin.from("comercial_ia_aprendizado").select("tipo, classe, pergunta, enviado, mudou").eq("tipo", "resposta").eq("ativo", true).order("criado_em", { ascending: false }).limit(40),
        admin.from("comercial_ia_aprendizado").select("tipo, classe, classe_ia, pergunta").eq("tipo", "classe").eq("ativo", true).order("criado_em", { ascending: false }).limit(6),
      ]);
      return montarMensagensCaixa({ assunto: m.assunto, instrucao, classeAtual: m.classe, empresa, mensagens: (fio ?? []).map((f) => ({ direcao: f.direcao === "entrada" ? "eles" : "nos", texto: f.corpo_texto ?? "" })), aprendizado: [...(resp ?? []), ...(corr ?? [])] as Aprendizado[] });
    };

    if (body.modo === "agente_pegar") {
      const max = Math.min(Math.max(Number(body.max) || 1, 1), 3);
      const corte = new Date(Date.now() - SUGESTAO_EXPIRA_S * 1000).toISOString();
      await soMeus(fila().update({ status: "erro", erro: "sem_resposta", atualizado_em: agora }).eq("status", "lendo").lt("atualizado_em", corte).gte("tentativas", MAX_TENTATIVAS_SUGESTAO));
      await soMeus(fila().update({ status: "pendente", atualizado_em: agora }).eq("status", "lendo").lt("atualizado_em", corte).lt("tentativas", MAX_TENTATIVAS_SUGESTAO));
      const { data: lista, error } = await soMeus(fila().select("id, cnpj, tipo, instrucao, contexto, tentativas, mensagem_id").eq("status", "pendente").order("criado_em").limit(max));
      if (error) throw new Error("fila_indisponivel");
      const tarefas: unknown[] = [];
      for (const l of lista ?? []) {
        const { data: meu } = await fila().update({ status: "lendo", tentativas: l.tentativas + 1, atualizado_em: agora }).eq("id", l.id).eq("status", "pendente").select("id").maybeSingle();
        if (!meu) continue; // outra chamada pegou
        if (!tipoPermitido(papel, l.tipo)) { await fila().update({ status: "pendente", tentativas: l.tentativas, atualizado_em: agora }).eq("id", l.id); continue; } // cinto e suspensorio: o filtro acima ja barra
        const { data: empresa } = l.cnpj ? await admin.from("prospeccao_base").select("razao_social, nome_fantasia, municipio, uf, cnae_descricao").eq("cnpj", l.cnpj).maybeSingle() : { data: null };
        if (l.tipo === "caixa") {
          const mensagens = await tarefaCaixa(l.mensagem_id, l.instrucao, empresa);
          if (mensagens) tarefas.push({ id: l.id, mensagens });
          else await fila().update({ status: "erro", erro: "mensagem_sumiu", atualizado_em: agora }).eq("id", l.id);
          continue;
        }
        const msgs = (l.contexto as { mensagens?: MsgContexto[] } | null)?.mensagens;
        tarefas.push({ id: l.id, mensagens: montarMensagens({ tipo: l.tipo, instrucao: l.instrucao, mensagens: mensagensParaPapel(papel, Array.isArray(msgs) ? msgs : []), empresa }) });
      }
      if (tarefas.length) log({ etapa: "agente_pegar", tarefas: tarefas.length });
      return resp({ sucesso: true, tarefas });
    }

    if (body.modo === "agente_resultado") {
      const id = String(body.id ?? "");
      if (!UUID.test(id)) return resp({ sucesso: false, erro: "id invalido" }, 400);
      const { data: l } = await fila().select("status, tentativas, tipo, mensagem_id").eq("id", id).maybeSingle();
      // dispensada pelo vendedor enquanto a IA escrevia: o resultado e jogado fora
      if (!l || l.status !== "lendo") return resp({ sucesso: false, erro: "pedido nao esta em leitura" }, 409);
      if (!tipoPermitido(papel, l.tipo)) return resp({ sucesso: false, erro: "Sem permissao." }, 403);
      const caixa = !body.erro && l.tipo === "caixa" ? lerCaixaIa(body.campos) : null;
      const lida = caixa ? (caixa.ok ? { ok: true as const, texto: caixa.r.texto ?? "", motivo: caixa.r.motivo } : caixa) : body.erro
        ? { ok: false as const, erro: String(body.erro).replace(/[^A-Za-z0-9_ .:-]/g, "").slice(0, 120) || "erro" }
        : lerSugestao(body.campos);
      const provedor = provedorSeguro(body.provedor);
      if (!lida.ok) {
        const definitivo = body.definitivo === true || l.tentativas >= MAX_TENTATIVAS_SUGESTAO;
        await fila().update({ status: definitivo ? "erro" : "pendente", erro: lida.erro, provedor, atualizado_em: agora }).eq("id", id).eq("status", "lendo");
        log({ etapa: "agente_resultado", ok: false, definitivo, motivo: lida.erro });
        return resp({ sucesso: true, estado: definitivo ? "erro" : "pendente" });
      }
      if (caixa?.ok) {
        // a classe corrigida por uma pessoa vale mais que a da IA
        const { data: corrigida } = await admin.from("comercial_ia_aprendizado").select("id").eq("tipo", "classe").eq("mensagem_id", l.mensagem_id).eq("ativo", true).maybeSingle();
        const { error: eMsg } = await admin.from("prospeccao_caixa_mensagens").update({ ...(corrigida ? {} : { classe: caixa.r.classe }), resumo: caixa.r.resumo || null, dados: caixa.r.dados, sugestao: caixa.r.texto, sugestao_motivo: caixa.r.motivo || null }).eq("id", l.mensagem_id);
        if (eMsg) throw new Error("gravacao_falhou");
      }
      const { error } = await fila().update({ status: "ok", texto: lida.texto, motivo: lida.motivo || null, provedor, erro: null, atualizado_em: agora }).eq("id", id).eq("status", "lendo");
      if (error) throw new Error("gravacao_falhou");
      log({ etapa: "agente_resultado", ok: true, provedor });
      return resp({ sucesso: true, estado: "ok" });
    }
    return resp({ sucesso: false, erro: "modo invalido" }, 400);
  } catch (e) {
    log({ ok: false, erro: e instanceof Error ? e.message.slice(0, 80) : "erro" });
    return resp({ sucesso: false, erro: "Falha na fila de sugestoes." }, 500);
  }
});
