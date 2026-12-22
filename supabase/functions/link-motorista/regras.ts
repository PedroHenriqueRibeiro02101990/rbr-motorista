// Link do motorista · regras puras (sem rede, sem banco). Testes: node --test supabase/functions/link-motorista/regras.test.ts

// 12 caracteres do alfabeto sem letras que confundem (gerado no banco por gerar_codigo_link_motorista).
export function codigoValido(codigo: unknown): codigo is string {
  return typeof codigo === 'string' && /^[a-z0-9]{12}$/.test(codigo)
}

export function ipDaRequisicao(xff: string | null): string {
  const ip = (xff ?? '').split(',')[0]?.trim()
  return ip && ip.length <= 64 ? ip : 'desconhecido'
}

// O link morre quando a carga acaba: operação finalizada/fechada/cancelada/apagada, MDF-e encerrado ou link revogado.
const STATUS_ENCERRADOS = new Set(['finalizada', 'fechada', 'cancelada'])
export function linkEncerrado(x: { revogado_em: string | null; status: string | null; deleted_at: string | null; mdfe_encerrado_em: string | null }): boolean {
  if (x.revogado_em || x.deleted_at) return true
  if (x.status && STATUS_ENCERRADOS.has(x.status)) return true
  if (x.mdfe_encerrado_em) return true
  return false
}

export type Passos = {
  cheguei_em: string | null
  carregado_em?: string | null
  estou_aqui_em: string | null
  chegou_cliente_em?: string | null
  descarregado_em?: string | null
  canhoto_em: string | null
}
export type PassoAtual = 'cheguei' | 'carregado' | 'esperar' | 'estrada' | 'vazio' | 'canhoto' | 'pronto'
// Um botão grande por vez, na ordem da viagem. "esperar" = já carregou, mas os documentos ainda não saíram: não pode rodar.
// O último passo feito vale pelos anteriores (quem esqueceu um toque não fica preso).
export function passoAtual(p: Passos, liberado = true): PassoAtual {
  if (p.canhoto_em) return 'pronto'
  if (p.descarregado_em) return 'canhoto'
  if (p.chegou_cliente_em) return 'vazio'
  if (p.carregado_em || p.estou_aqui_em) return liberado ? 'estrada' : 'esperar'
  return p.cheguei_em ? 'carregado' : 'cheguei'
}

// Cada toque leva o status da viagem junto. Nunca volta para trás e nunca passa por cima da liberação para a coleta.
const ORDEM = ['liberada_coleta', 'ordem_liberada', 'carregando', 'em_transito', 'em_viagem', 'entregue']
export function statusPelosToques(p: Passos, atual: string | null, liberada: boolean): 'carregando' | 'em_transito' | 'entregue' | null {
  if (!liberada || !ORDEM.includes(String(atual))) return null
  const alvo = p.canhoto_em || p.descarregado_em ? 'entregue' : p.chegou_cliente_em || p.estou_aqui_em || p.carregado_em ? 'em_transito' : p.cheguei_em ? 'carregando' : null
  return alvo && ORDEM.indexOf(alvo) > ORDEM.indexOf(String(atual)) ? alvo : null
}

// Localização vinda do navegador: só aceita números plausíveis.
export function localizacaoValida(lat: unknown, lng: unknown, precisao: unknown): { lat: number; lng: number; precisao: number | null } | null {
  const la = Number(lat), ln = Number(lng)
  if (lat === null || lat === undefined || lng === null || lng === undefined) return null
  if (!Number.isFinite(la) || !Number.isFinite(ln)) return null
  if (la < -90 || la > 90 || ln < -180 || ln > 180) return null
  if (la === 0 && ln === 0) return null
  const pr = Number(precisao)
  return { lat: la, lng: ln, precisao: Number.isFinite(pr) && pr >= 0 && pr < 1e6 ? Math.round(pr) : null }
}

export const MOTIVOS_PROBLEMA: Record<string, string> = {
  atraso: 'Vou atrasar',
  carga_nao_liberada: 'A carga não foi liberada',
  veiculo: 'Problema no veículo',
  outro: 'Outro problema',
}

export function validarProblema(motivo: unknown, texto: unknown): { ok: true; motivo: string; texto: string } | { ok: false; erro: string } {
  const m = String(motivo ?? '')
  if (!MOTIVOS_PROBLEMA[m]) return { ok: false, erro: 'Escolha o que aconteceu.' }
  const t = String(texto ?? '').replace(/\s+/g, ' ').trim().slice(0, 500)
  if (m === 'outro' && t.length < 3) return { ok: false, erro: 'Conte rapidinho o que aconteceu.' }
  return { ok: true, motivo: m, texto: t }
}

// Foto do canhoto chega como data URL/base64 JPEG (a página já reduz antes de mandar). Limite de 6 MB.
export const FOTO_MAX_BYTES = 6 * 1024 * 1024
export function decodificarFoto(b64: unknown): { ok: true; bytes: Uint8Array; tipo: string; ext: string } | { ok: false; erro: string } {
  if (typeof b64 !== 'string' || b64.length < 100) return { ok: false, erro: 'Foto não chegou. Tente de novo.' }
  const m = b64.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/s)
  const tipo = m ? m[1] : 'image/jpeg'
  const corpo = (m ? m[2] : b64).replace(/\s/g, '')
  if (corpo.length > Math.ceil((FOTO_MAX_BYTES * 4) / 3) + 4) return { ok: false, erro: 'Foto muito grande. Tente de novo.' }
  let bin: string
  try {
    bin = atob(corpo)
  } catch {
    return { ok: false, erro: 'Foto com defeito. Tire de novo.' }
  }
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  const ehJpeg = bytes[0] === 0xff && bytes[1] === 0xd8
  const ehPng = bytes[0] === 0x89 && bytes[1] === 0x50
  const ehWebp = bytes[8] === 0x57 && bytes[9] === 0x45
  if (!ehJpeg && !ehPng && !ehWebp) return { ok: false, erro: 'Isso não parece uma foto. Tire de novo.' }
  const real = ehJpeg ? 'image/jpeg' : ehPng ? 'image/png' : 'image/webp'
  return { ok: true, bytes, tipo: real || tipo, ext: real === 'image/png' ? 'png' : real === 'image/webp' ? 'webp' : 'jpg' }
}

export function primeiroNome(nome: string | null | undefined): string {
  const n = String(nome ?? '').trim().split(/\s+/)[0] ?? ''
  return n ? n.charAt(0).toUpperCase() + n.slice(1).toLowerCase() : ''
}
