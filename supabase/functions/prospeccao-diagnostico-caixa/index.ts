// Edge Function: prospeccao-diagnostico-caixa  (verify_jwt = true; so o usuario do Pedro chama, pelo botao "Testar caixa" do painel)
// PRIMEIRO PASSO DE QUALQUER LIGACAO: descobre, na pratica, o que a Hostinger NAO publicou:
//  - se ela aceita conexao de servidor em NUVEM (este teste roda a partir do Supabase, que e nuvem: se falhar aqui, falharia nos robos);
//  - SMTP (465/587) e IMAP funcionando, IDLE, pastas (LIST), APPEND, flags e mover em pastas de teste (apagadas no fim);
//  - se Message-ID, In-Reply-To, References, List-Unsubscribe e List-Unsubscribe-Post sobrevivem a um envio de teste para a PROPRIA caixa (relido por IMAP);
//  - se o servidor ja guarda sozinho a copia em Enviados (entao o robo nao duplica).
// Sem credencial cadastrada: devolve "credencial nao cadastrada" e NAO tenta nada. A senha nunca sai daqui (nem em resposta, nem em log, nem no resultado gravado).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6.9.16";
import { abrirImap, admin, auditar, enviarEmail, lerCaixas, logar, senhaDaCaixa, type Smtp } from "../_shared/prospeccaoEdge.ts";
import { cabecalhosCaixa, descobrirPastas, interpretarDiagnostico, type Diagnostico } from "../_shared/prospeccaoCaixa.ts";
import { classificarFalha } from "../_shared/prospeccaoConexao.ts";
import { ErroImap } from "../_shared/prospeccaoImap.ts";
import { novoMessageId } from "../_shared/prospeccaoRegras.ts";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const resp = (c: unknown, status = 200) => new Response(JSON.stringify(c), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
const com = <T>(p: Promise<T>, ms: number, rotulo: string): Promise<T> => Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error(`tempo esgotado: ${rotulo}`)), ms))]);

async function tcp(host: string, porta: number): Promise<boolean> {
  try { const c = await com(Deno.connect({ hostname: host, port: porta }), 8_000, "conexao"); c.close(); return true; } catch { return false; }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return resp({ ok: false, erro: "Use POST." }, 405);
  // so o usuario do Pedro (verify_jwt so garante que o JWT e valido, inclusive o da chave anonima)
  const auth = req.headers.get("Authorization") ?? "";
  const usuario = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const { data: ehPedro } = await usuario.rpc("prospeccao_eh_pedro");
  if (ehPedro !== true) return resp({ ok: false, erro: "So o usuario do Pedro roda o diagnostico." }, 403);

  const corpo = await req.json().catch(() => ({}));
  const caixas = await lerCaixas();
  const caixa = caixas.find((c) => c.id === (corpo as { caixa_id?: string }).caixa_id);
  if (!caixa) return resp({ ok: false, erro: "Caixa nao encontrada." }, 404);
  const senha = await senhaDaCaixa(caixa).catch(() => null);
  if (!senha) return resp({ ok: false, erro: "credencial nao cadastrada", resumo: "vermelho", achados: [{ item: "Credencial", cor: "vermelho", explicacao: "A senha desta caixa ainda não foi cadastrada. Cadastre pelo painel (Vault) e rode o teste de novo." }] });
  const limpar = (s: string) => s.split(senha).join("***").slice(0, 200);

  const obs: string[] = ["Este teste roda em servidor de nuvem (Supabase). Não há como saber de antemão se a Hostinger aceita conexões de nuvem; o resultado abaixo é a prova."];
  const d: Diagnostico = { conexao_nuvem_ok: null, smtp_ok: null, imap_ok: null, idle_suportado: null, append_ok: null, flags_ok: null, mover_ok: null, cabecalhos_preservados: null, servidor_guarda_enviados: null, pastas: null, smtp_falha: null, imap_falha: null };
  let portaSmtp: number | null = null;

  try {
    // 1) nuvem: TCP ate o SMTP. O do IMAP sai da propria leitura (passo 3): abrir e largar uma conexao ali logo antes do login podia atrapalhar o teste
    const tcpSmtp = await tcp(caixa.smtp_host, caixa.smtp_porta);

    // 2) SMTP (465 primeiro; 587 so se a 465 falhar)
    for (const porta of caixa.smtp_porta === 465 ? [465, 587] : [caixa.smtp_porta]) {
      try {
        const t = nodemailer.createTransport({ host: caixa.smtp_host, port: porta, secure: porta === 465, requireTLS: porta !== 465, auth: { user: caixa.endereco, pass: senha }, forceAuth: true, connectionTimeout: 15_000, socketTimeout: 20_000 });
        await t.verify(); t.close();
        d.smtp_ok = true; d.smtp_falha = null; portaSmtp = porta; break;
      } catch (e) { d.smtp_ok = false; d.smtp_falha = classificarFalha(e); obs.push(`SMTP [${d.smtp_falha}] porta ${porta}: ${limpar(e instanceof Error ? e.message : String(e))}`); }
    }

    // 3) IMAP, pelo mesmo cliente que a leitura e a copia em Enviados usam
    const imap = abrirImap({ host: caixa.imap_host, porta: caixa.imap_porta, usuario: caixa.endereco, senha });
    const msgErro = (e: unknown) => limpar(e instanceof Error ? e.message : String(e));
    try {
      await imap.conectar();
      d.imap_ok = true;
      d.idle_suportado = imap.tem("IDLE");
      if (imap.caminho.some((l) => l.startsWith("caiu"))) obs.push("IMAP: a primeira tentativa caiu e a segunda entrou.");
      d.pastas = descobrirPastas(await imap.listar());
      await imap.abrirPasta(caixa.pasta_entrada); // somente leitura: prova que a entrada abre, sem ler nenhuma mensagem

      // 3a) APPEND, leitura de volta, flags e mover em pastas de teste (criadas e apagadas aqui)
      const tag = crypto.randomUUID().slice(0, 8);
      const nomeA = `RBR-Diag-${tag}-A`, nomeB = `RBR-Diag-${tag}-B`;
      const criadas: string[] = [];
      try {
        const criar = async (nome: string) => { let erro: unknown; for (const p of [nome, `INBOX.${nome}`]) { try { await imap.criarPasta(p); criadas.push(p); return p; } catch (e) { erro = e; } } throw new Error(`nao consegui criar pasta de teste (${msgErro(erro)})`); };
        const pa = await criar(nomeA), pb = await criar(nomeB);
        // 1,2 MB com acento: passa do tamanho de um pedaco (1 MB) e obriga a leitura a juntar as partes
        const linha = "Olá, cotação de frete: São Paulo até Goiânia, 12 pallets, não refrigerado.\r\n";
        const msg = new TextEncoder().encode(`From: ${caixa.endereco}\r\nTo: ${caixa.endereco}\r\nSubject: diagnostico\r\nMessage-ID: <diag-${tag}@rbrcargo.com.br>\r\nDate: ${new Date().toUTCString()}\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: 8bit\r\n\r\n${linha.repeat(15_000)}`);
        try { await imap.anexar(pa, msg); d.append_ok = true; } catch (e) { d.append_ok = false; obs.push(`APPEND: ${msgErro(e)}`); }
        if (d.append_ok) {
          await imap.abrirPasta(pa, false);
          const uid = (await imap.todas())[0] ?? 0;
          if (!uid) obs.push("A mensagem gravada na pasta de teste não apareceu.");
          else {
            try {
              const { bytes } = await imap.baixar(uid, 5_000_000);
              const igual = bytes.length === msg.length && bytes.every((x, i) => x === msg[i]);
              if (!igual) throw new Error(`voltou diferente (${bytes.length} de ${msg.length} bytes)`);
              obs.push(`Leitura completa: mensagem de ${Math.round(msg.length / 1024)} KB com acentos voltou idêntica.`);
            } catch (e) { d.imap_ok = false; d.imap_falha = "programa"; obs.push(`IMAP [programa]: leitura completa: ${msgErro(e)}`); }
            try { await imap.marcar(uid, "\\Seen"); d.flags_ok = (await imap.flags(uid)).includes("\\Seen"); } catch (e) { d.flags_ok = false; obs.push(`Flags: ${msgErro(e)}`); }
            try { await imap.mover(uid, pb); await imap.abrirPasta(pb); d.mover_ok = (await imap.todas()).length === 1; } catch (e) { d.mover_ok = false; obs.push(`Mover: ${msgErro(e)}`); }
          }
        }
      } catch (e) { obs.push(`Pastas de teste: ${msgErro(e)}`); }
      finally { for (const p of criadas) { try { await imap.apagarPasta(p); } catch (e) { obs.push(`Não apaguei a pasta de teste ${p}: ${msgErro(e)}. Pode apagar no webmail.`); } } }

      // 3b) cabecalhos: envia para a PROPRIA caixa e le de volta
      if (d.smtp_ok) {
        const messageId = novoMessageId(`diag-${crypto.randomUUID()}`);
        const raiz = novoMessageId(`diag-raiz-${crypto.randomUUID()}`);
        const cab = cabecalhosCaixa({ messageId, linkDescadastro: "https://gestor.rbrcargo.com.br/descadastro-teste", emResposta: { messageId: raiz, referencias: raiz } });
        const smtp: Smtp = { host: caixa.smtp_host, porta: portaSmtp ?? caixa.smtp_porta, usuario: caixa.endereco, senha, nome: caixa.nome_exibicao, caixaId: caixa.id }; // sem copia manual: queremos ver se o servidor guarda sozinho
        try {
          await enviarEmail(smtp, { para: [caixa.endereco], assunto: "[DIAGNOSTICO] teste de cabecalhos (pode apagar)", texto: "Mensagem de teste do painel de prospeccao. Pode apagar.", messageId, inReplyTo: cab.inReplyTo, references: cab.references, headers: cab.headers }, false);
          const sem = (h: string, n: string) => new RegExp(`^${n}:`, "im").test(h);
          const id = messageId.replace(/[<>]/g, "");
          let achouUid = 0, cabecalhos = "";
          for (let i = 0; i < 9 && !achouUid; i++) {
            await espera(5_000);
            await imap.abrirPasta(caixa.pasta_entrada);
            const r = await imap.procurarMessageId(id);
            if (r.length) {
              achouUid = r[0];
              cabecalhos = new TextDecoder().decode((await imap.cabecalhos(String(achouUid)))[0]?.cabecalhos ?? new Uint8Array()).replace(/\r?\n[ \t]+/g, " ");
              await imap.abrirPasta(caixa.pasta_entrada, false);
              await imap.apagar(achouUid); // limpa o teste (so esta mensagem)
            }
          }
          if (achouUid) {
            d.cabecalhos_preservados = {
              message_id: cabecalhos.toLowerCase().includes(id.toLowerCase()), in_reply_to: sem(cabecalhos, "In-Reply-To"), references: sem(cabecalhos, "References"),
              list_unsubscribe: sem(cabecalhos, "List-Unsubscribe"), list_unsubscribe_post: sem(cabecalhos, "List-Unsubscribe-Post"),
            };
            // o servidor ja guarda a copia em Enviados sozinho?
            const enviados = caixa.pasta_enviados ?? d.pastas.enviados;
            if (enviados) {
              await imap.abrirPasta(enviados);
              const r = await imap.procurarMessageId(id);
              d.servidor_guarda_enviados = r.length > 0;
              if (r.length) { await imap.abrirPasta(enviados, false); await imap.apagar(r[0]); }
            } else obs.push("Pasta Enviados não encontrada: não deu para saber se o servidor guarda a cópia sozinho.");
          } else obs.push("A mensagem de teste não chegou em 45 segundos: não deu para provar os cabeçalhos.");
        } catch (e) { obs.push(`Teste de cabeçalhos: ${msgErro(e)}`); }
      }
    } catch (e) {
      // entrou e falhou depois = nosso programa; nao entrou = o que o servidor disse
      d.imap_falha = d.imap_ok ? "programa" : e instanceof ErroImap ? e.falha : classificarFalha(e);
      d.imap_ok = false;
      obs.push(`IMAP [${d.imap_falha}]: ${msgErro(e)}`);
    } finally { await imap.sair(); }
    d.conexao_nuvem_ok = tcpSmtp && imap.conectou;
    if (!d.conexao_nuvem_ok) obs.push(`Conexão: SMTP ${tcpSmtp ? "ok" : "FALHOU"}, IMAP ${imap.conectou ? "ok" : "FALHOU"}.`);
    if (!d.imap_ok) obs.push(`Caminho: ${imap.caminho.map(limpar).join(" > ") || "nem conectou"}`);
  } catch (e) { obs.push(`Erro inesperado: ${limpar(e instanceof Error ? e.message : String(e))}`); }

  const { resumo, achados } = interpretarDiagnostico(d);
  await admin.from("prospeccao_caixa_diagnostico").insert({
    caixa_id: caixa.id, resumo, conexao_nuvem_ok: d.conexao_nuvem_ok, smtp_ok: d.smtp_ok, smtp_porta_usada: portaSmtp, imap_ok: d.imap_ok, idle_suportado: d.idle_suportado,
    pastas_descobertas: d.pastas, append_ok: d.append_ok, flags_ok: d.flags_ok, mover_ok: d.mover_ok, cabecalhos_preservados: d.cabecalhos_preservados,
    servidor_guarda_enviados: d.servidor_guarda_enviados, observacoes: obs.join("\n").slice(0, 2000),
  });
  const atualiza: Record<string, unknown> = { ultimo_diagnostico_em: new Date().toISOString(), ultimo_diagnostico_resumo: resumo, atualizado_em: new Date().toISOString() };
  if (d.idle_suportado !== null) atualiza.idle_suportado = d.idle_suportado;
  if (d.pastas) { if (!caixa.pasta_enviados && d.pastas.enviados) atualiza.pasta_enviados = d.pastas.enviados; if (!caixa.pasta_spam && d.pastas.spam) atualiza.pasta_spam = d.pastas.spam; if (!caixa.pasta_lixo && d.pastas.lixo) atualiza.pasta_lixo = d.pastas.lixo; }
  if (d.servidor_guarda_enviados !== null) atualiza.guardar_copia_enviados = !d.servidor_guarda_enviados; // ja guarda sozinho = nao duplicar
  if (d.smtp_ok && d.imap_ok) { atualiza.parada_motivo = null; atualiza.parada_em = null; atualiza.recuo_nivel = 0; }
  await admin.from("prospeccao_caixas").update(atualiza).eq("id", caixa.id);
  await auditar("prospeccao_diagnostico_caixa", { caixa: caixa.endereco, resumo });
  await logar("sistema", "diagnostico_caixa", { caixa_id: caixa.id, resultado: resumo });
  return resp({ ok: true, resumo, achados, observacoes: obs });
});
