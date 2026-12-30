// Assinatura dos e-mails com UM WhatsApp só, o da RBR (parâmetro RBR_WHATSAPP), com link clicável.
// Texto puro: "WhatsApp (11) 95397-7966 - https://wa.me/5511953977966". HTML: o mesmo número como link que abre a conversa com uma frase pronta.
// Sem encurtador, sem rastreio, sem imagem.
export interface WhatsappRbr { numero: string; exibir: string }
export const WHATSAPP_PADRAO: WhatsappRbr = { numero: "5511953977966", exibir: "(11) 95397-7966" };

export function lerWhatsapp(valor: unknown): WhatsappRbr {
  const v = (valor ?? {}) as Record<string, unknown>;
  const numero = String(v.numero ?? "").replace(/\D/g, ""), exibir = String(v.exibir ?? "").trim();
  return /^55\d{10,11}$/.test(numero) && exibir ? { numero, exibir } : WHATSAPP_PADRAO;
}
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const ehZap = (l: string) => /^\s*whatsapp\b/i.test(l);
/** Nome de quem assina: primeira linha, sem " | RBR Cargo". */
export function nomeDaAssinatura(assinatura: string): string {
  return (assinatura.split("\n")[0] ?? "").split("|")[0].replace(/[<>]/g, "").trim().slice(0, 60);
}
export function linkWhatsapp(w: WhatsappRbr, nome: string): string {
  const msg = nome ? `Olá! Recebi o e-mail do ${nome}, da RBR Cargo.` : "Olá! Recebi um e-mail da RBR Cargo.";
  return `https://wa.me/${w.numero}?text=${encodeURIComponent(msg)}`;
}
/** Monta as duas versões do e-mail. Qualquer outra linha de WhatsApp da assinatura é trocada pela da RBR. */
export function montarCorpo(corpo: string, assinatura: string, w: WhatsappRbr = WHATSAPP_PADRAO): { texto: string; html: string } {
  const linhas = assinatura.split("\n").map((l) => l.replace(/\s*\|?\s*whatsapp[^|\n]*/i, (m, i) => (i === 0 ? m : "")).trimEnd()).filter((l) => l.trim() && !ehZap(l));
  const nome = nomeDaAssinatura(assinatura);
  const pos = linhas.findIndex((l) => /^www\./i.test(l.trim()));
  const iZap = pos >= 0 ? pos : linhas.length;
  const rotulo = `WhatsApp ${w.exibir}`;
  const texto = `${corpo}\n\n--\n${[...linhas.slice(0, iZap), `${rotulo} - https://wa.me/${w.numero}`, ...linhas.slice(iZap)].join("\n")}`;
  const link = `<a href="${esc(linkWhatsapp(w, nome))}">${esc(rotulo)}</a>`;
  const sig = [...linhas.slice(0, iZap).map(esc), link, ...linhas.slice(iZap).map(esc)].join("<br>\n");
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#1f2430">${esc(corpo).replace(/\r?\n/g, "<br>\n")}<br><br>--<br>\n<div style="font-size:13px;color:#4b5563">${sig}</div></div>`;
  return { texto, html };
}

/** E-mail do robo (o corpo ja traz a assinatura): a linha "WhatsApp (11) 95397-7966" ganha o link no texto puro, e na versao HTML todo numero da RBR vira link que abre a conversa. */
export function corpoComLinkWhatsapp(corpo: string, w: WhatsappRbr = WHATSAPP_PADRAO, nome = ""): { texto: string; html: string } {
  const texto = corpo.split("\n").map((l) => (ehZap(l) && l.includes(w.exibir) && !/https?:/i.test(l) ? `${l.trimEnd()} - https://wa.me/${w.numero}` : l)).join("\n");
  const a = `<a href="${esc(linkWhatsapp(w, nome))}">${esc(w.exibir)}</a>`;
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#1f2430">${esc(corpo).split(esc(w.exibir)).join(a).replace(/\r?\n/g, "<br>\n")}</div>`;
  return { texto, html };
}
