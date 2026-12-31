// Texto de emissor (Focus) em português claro: tira "post focus" e "HTTP 202" da tela. O original fica no title.
export function textoLegivel(t: string): string {
  return t
    .replace(/resposta post focus/gi, 'resposta do emissor')
    .replace(/\bfocus respondeu http (2\d\d)\b\.?/gi, 'O emissor recebeu o pedido e está processando.')
    .replace(/\bfocus respondeu http ([45]\d\d)\b\.?/gi, 'O emissor não aceitou o pedido (código $1).')
    .replace(/\bfocus\b/gi, 'emissor')
}
