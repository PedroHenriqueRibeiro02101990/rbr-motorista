// Lógica da Edge Function limpar-arquivos-teste, separada para poder testar a recusa sem credencial.
// Regras: só POST; exige segredo interno (Vault); a lista vem SEMPRE do banco (só arquivos de login testador); sem {"apagar":true} é só ensaio.
export type Arquivo = { bucket: string; nome: string };
export type Deps = {
  segredoOk: (segredo: string) => Promise<boolean>;
  listar: () => Promise<Arquivo[] | null>;
  remover: (bucket: string, nomes: string[]) => Promise<boolean>;
};
const json = (c: unknown, status = 200) => new Response(JSON.stringify(c), { status, headers: { "Content-Type": "application/json" } });

export async function tratar(req: Request, d: Deps): Promise<Response> {
  if (req.method !== "POST") return json({ ok: false, erro: "Use POST." }, 405);
  const segredo = req.headers.get("x-sync-secret") ?? "";
  if (!segredo || !(await d.segredoOk(segredo))) return json({ ok: false, erro: "Nao autorizado." }, 401);
  let apagar = false;
  try { apagar = (await req.json())?.apagar === true; } catch { /* corpo vazio = ensaio */ }
  const lista = await d.listar();
  if (!lista) return json({ ok: false, erro: "Nao consegui listar os arquivos de teste." }, 500);
  const porBucket = new Map<string, string[]>();
  for (const a of lista) porBucket.set(a.bucket, [...(porBucket.get(a.bucket) ?? []), a.nome]);
  const contagem: Record<string, number> = {};
  for (const [b, n] of porBucket) contagem[b] = n.length;
  if (!apagar) return json({ ok: true, ensaio: true, seriam_apagados: contagem });
  for (const [bucket, nomes] of porBucket) {
    for (let i = 0; i < nomes.length; i += 100) {
      if (!(await d.remover(bucket, nomes.slice(i, i + 100)))) return json({ ok: false, erro: `Storage recusou em ${bucket}.` }, 500);
    }
  }
  return json({ ok: true, apagados: contagem });
}
