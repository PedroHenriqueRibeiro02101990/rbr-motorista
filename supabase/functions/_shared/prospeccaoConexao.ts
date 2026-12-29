// Por que a caixa nao conectou? Regras PURAS que separam "senha recusada" de "conexao fechada" (e outras), sem nunca guardar a senha.
// O caminho da conversa (sem usuario nem senha) vem do cliente em prospeccaoImap.ts.
// Testes em prospeccaoConexao.test.ts. As frases de tela estao em FRASE_LEITURA (o Gestor tem a mesma tabela em gestor/src/lib/prospeccaoCaixa.ts).

export type Falha = "senha" | "fechada" | "desligada" | "programa" | "tempo" | "certificado" | "outro";

export const FRASE_LEITURA: Record<Falha, string> = {
  senha: "O servidor recusou a senha na leitura: confira a senha da caixa.",
  fechada: "O servidor fechou a conexão de leitura sem recusar a senha. Trocar a senha não deve resolver; veja os detalhes técnicos.",
  desligada: "O servidor respondeu que a leitura por IMAP não está liberada. Confira na Hostinger se o IMAP está ativo nesta caixa.",
  programa: "O servidor aceita a senha e a leitura; a falha é na forma como o nosso sistema conecta. Não precisa mexer na caixa.",
  tempo: "O servidor demorou demais para responder na leitura. Tente de novo em alguns minutos.",
  certificado: "A conexão segura com o servidor de leitura falhou (certificado). Não é a senha.",
  outro: "Não foi possível ler a caixa. Veja os detalhes técnicos.",
};
export const FRASE_ENVIO: Record<Falha, string> = {
  senha: "O servidor recusou a senha no envio: confira a senha da caixa.",
  fechada: "O servidor fechou a conexão de envio sem recusar a senha. Veja os detalhes técnicos.",
  desligada: "O servidor respondeu que o envio não está liberado para esta caixa.",
  programa: "Não foi possível enviar. Veja os detalhes técnicos.",
  tempo: "O servidor demorou demais para responder no envio. Tente de novo em alguns minutos.",
  certificado: "A conexão segura com o servidor de envio falhou (certificado). Não é a senha.",
  outro: "Não foi possível enviar. Veja os detalhes técnicos.",
};

/** Classifica pelo que o servidor disse. So diz "senha" quando houve recusa de verdade. */
export function classificarFalha(erro: unknown, caminho: readonly string[] = []): Falha {
  const e = (erro ?? {}) as { message?: string; code?: string; responseCode?: number; authenticationFailed?: boolean; response?: unknown };
  const t = [e.message ?? String(erro ?? ""), e.code ?? "", typeof e.response === "string" ? e.response : "", ...caminho].join("\n");
  if (/LOGINDISABLED|(imap|smtp|access|service|account|mailbox)[^\n]{0,40}\b(disabled|not enabled|not allowed|not permitted)/i.test(t)) return "desligada";
  if (/AUTHENTICATIONFAILED|authentication failed|invalid (credentials|login)|login failed|\b535\b/i.test(t) || e.responseCode === 535) return "senha";
  if (/certificate|CERT_|self.signed|UnknownIssuer/i.test(t)) return "certificado";
  if (/tempo esgotado|timed? ?out|ETIMEDOUT|_TIMEOUT/i.test(t)) return "tempo";
  if (/unexpected close|connection closed|closed connection|ClosedAfterConnect|close_notify|ECONNRESET|connection reset|broken pipe|unexpected.eof|fechou a conexao|NoConnection|\* BYE/i.test(t)) return "fechada";
  return "outro";
}
