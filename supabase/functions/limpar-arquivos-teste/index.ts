// Edge Function: limpar-arquivos-teste  (verify_jwt = false; quem chama é o banco, por testador_limpeza_arquivos_chamar()).
// Apaga do Storage SÓ os arquivos enviados por login testador. A lista vem do banco, nunca do corpo. Sem {"apagar":true} é só ensaio.
// Autenticação própria: cabeçalho x-sync-secret conferido no Vault (RPC validar_sync_secret, só service_role). Lógica em _shared/limparArquivosTeste.ts.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { tratar } from "../_shared/limparArquivosTeste.ts";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

Deno.serve((req: Request) => tratar(req, {
  segredoOk: async (s) => (await admin.rpc("validar_sync_secret", { p_secret: s })).data === true,
  listar: async () => { const { data, error } = await admin.rpc("testador_limpeza_arquivos"); return error ? null : (data ?? []); },
  remover: async (b, n) => !(await admin.storage.from(b).remove(n)).error,
}).catch(() => new Response(JSON.stringify({ ok: false, erro: "Falha inesperada." }), { status: 500 })));
