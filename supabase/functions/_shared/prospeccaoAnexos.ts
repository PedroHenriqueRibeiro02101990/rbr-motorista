// Anexos que chegam nos e-mails lidos pelo robô: onde ficam guardados e o que não se guarda. Regras puras.
// Testes: node --test supabase/functions/_shared/prospeccaoAnexos.test.ts
export const MAX_ANEXOS_RECEBIDOS = 20;
export const MAX_ANEXO_RECEBIDO_BYTES = 15 * 1024 * 1024;
/** Tamanho da mensagem inteira no servidor de e-mail (o anexo em base64 ocupa cerca de um terço a mais). */
export const MAX_MENSAGEM_BYTES = 25_000_000;

const PERIGOSO = /\.(exe|bat|cmd|com|scr|js|jse|vbs|vbe|wsf|hta|msi|jar|ps1|lnk|iso|img|html?|svg)$/i;

/** Arquivo que pode ser programa disfarçado, vazio ou grande demais: aparece só o nome, sem abrir. */
export function guardaAnexo(nome: string, tamanho: number): boolean {
  return !PERIGOSO.test(nome.trim()) && tamanho > 0 && tamanho <= MAX_ANEXO_RECEBIDO_BYTES;
}

/** Caminho fixo por mensagem e posição: ler a mesma mensagem de novo grava por cima, sem duplicar. */
export function caminhoRecebido(caixaId: string, chaveMsg: string, posicao: number, nome: string): string {
  const limpo = (s: string, max: number) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^[._]+/, "").slice(-max);
  return `entrada/${caixaId}/${limpo(chaveMsg, 100) || "sem-id"}/${posicao}-${limpo(nome, 80) || "arquivo"}`;
}

/** Só tipos que o navegador abre sem risco mantêm o próprio tipo; o resto é baixado. */
export function tipoParaAbrir(tipo: string): string {
  return /^(application\/pdf|image\/(png|jpe?g|gif|webp)|text\/plain)$/i.test(tipo) ? tipo.toLowerCase() : "application/octet-stream";
}
