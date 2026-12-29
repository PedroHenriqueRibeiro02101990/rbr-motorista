// Edge Function: limpar-arquivos-teste  (verify_jwt = false; quem chama é o banco, pela função testador_limpeza_arquivos_chamar()).
// Apaga do Storage SÓ os arquivos que o login testador (Muse) enviou (storage.objects.owner = auth_user_id de um testador).
// A lista vem do banco (testador_limpeza_arquivos), nunca do corpo da chamada: ninguém escolhe o que apagar.
// Segurança: exige o cabeçalho x-sync-secret igual ao segredo 'sync_documentos_secret' do Vault (RPC validar_sync_secret, só service_role).
// Não precisa de chave de serviço no GitHub: a chave de serviço só existe aqui dentro, nas variáveis da função.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const json = (c: unknown, status = 200) => new Response(JSON.stringify(c), { status, headers: { "Content-Type": "application/json" } });
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ ok: false, erro: "Use POST." }, 405);
  try {
    const { data: ok } = await admin.rpc("validar_sync_secret", { p_secret: req.headers.get("x-sync-secret") ?? "" });
    if (ok !== true) return json({ ok: false, erro: "Nao autorizado." }, 401);
    const { data, error } = await admin.rpc("testador_limpeza_arquivos");
    if (error) return json({ ok: false, erro: "Nao consegui listar os arquivos de teste." }, 500);
    const porBucket = new Map<string, string[]>();
    for (const a of (data ?? []) as { bucket: string; nome: string }[]) porBucket.set(a.bucket, [...(porBucket.get(a.bucket) ?? []), a.nome]);
    const apagados: Record<string, number> = {};
    for (const [bucket, nomes] of porBucket) {
      for (let i = 0; i < nomes.length; i += 100) {
        const { error: e } = await admin.storage.from(bucket).remove(nomes.slice(i, i + 100));
        if (e) return json({ ok: false, erro: `Storage recusou em ${bucket}.`, apagados }, 500);
        apagados[bucket] = (apagados[bucket] ?? 0) + nomes.slice(i, i + 100).length;
      }
    }
    return json({ ok: true, apagados });
  } catch {
    return json({ ok: false, erro: "Falha inesperada." }, 500);
  }
});
