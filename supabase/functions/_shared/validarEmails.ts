// Validacao de e-mails na nuvem (substitui a etapa E6 do garimpo do PC). Logica pura, sem rede e sem Deno:
// quem chama (Edge Function validar-emails) entrega as funcoes que falam com QEV, Verifalia e banco.
// Teste: node --test supabase/functions/_shared/validarEmails.test.ts   (usa fornecedores falsos; nao gasta cota real)
//
// Regras copiadas do garimpo do PC (garimpar_sites.py, e6_verificar): primeiro QuickEmailVerification (95/dia),
// depois Verifalia (24/dia); 3 falhas seguidas deixam o fornecedor de lado ate amanha; timeout nao conta como falha;
// a cota e reservada ANTES da chamada e devolvida se a chamada falhar.

export type Resultado = 'valido' | 'catch_all' | 'invalido' | 'desconhecido'
export type Fornecedor = 'qev' | 'verifalia'
export const FORNECEDORES: readonly Fornecedor[] = ['qev', 'verifalia']
export const MAX_FALHAS = 3
export const LIMITES_PADRAO: Record<Fornecedor, number> = { qev: 95, verifalia: 24 }
/** Quantos e-mails no maximo por chamada da funcao (a cota do dia e dividida em varias rodadas). */
export const MAX_POR_RODADA = 15
/** Tempo maximo de uma rodada (a Edge Function do plano Pro aguenta 400 s; deixa folga). */
export const ORCAMENTO_MS = 150_000

const RE_EMAIL = /^[a-z0-9._%+\-]+@[a-z0-9\-]+(\.[a-z0-9\-]+)+$/

/** E-mail em minuscula e sem espacos; null se nao parece um e-mail (nao gasta cota com lixo). */
export function normalizarEmail(e: unknown): string | null {
  if (typeof e !== 'string') return null
  const v = e.trim().toLowerCase()
  return v.length <= 254 && RE_EMAIL.test(v) ? v : null
}

/** Data (AAAA-MM-DD) no fuso de Sao Paulo: e o "dia" da cota, igual ao do PC. */
export function diaBrasil(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
}

export function urlQev(email: string, chave: string): string {
  return 'https://api.quickemailverification.com/v1/verify?' + new URLSearchParams({ email, apikey: chave }).toString()
}

/** Resposta do QEV -> resultado. Joga erro se o QEV recusou (chave errada, cota do dia, etc.). */
export function lerQev(j: Record<string, unknown>): Resultado {
  if (String(j.success) === 'false') throw new Error('QEV recusou: ' + String(j.message ?? 'sem mensagem').slice(0, 160))
  if (j.result === 'valid') return String(j.accept_all) === 'true' ? 'catch_all' : 'valido'
  return j.result === 'invalid' ? 'invalido' : 'desconhecido'
}

/** Resposta da Verifalia -> resultado. Joga erro se nao veio classificacao. */
export function lerVerifalia(j: Record<string, unknown>): Resultado {
  const bruto = j.entries
  const lista = Array.isArray(bruto) ? bruto : bruto && typeof bruto === 'object' && Array.isArray((bruto as { data?: unknown }).data) ? (bruto as { data: unknown[] }).data : []
  const e0 = (lista[0] ?? {}) as Record<string, unknown>
  const cl = String(e0.classification ?? '').toLowerCase()
  const st = String(e0.status ?? '').toLowerCase()
  if (!cl) throw new Error('Verifalia sem classificacao.')
  if (cl === 'deliverable') return st.replace(/-/g, '').includes('catchall') ? 'catch_all' : 'valido'
  if (cl === 'undeliverable') return 'invalido'
  if (cl === 'risky') return 'catch_all'
  return 'desconhecido'
}

/** Mensagem de erro sem chave, senha ou e-mail completo (vai para log e para a tela). */
export function erroSeguro(e: unknown, segredos: readonly string[] = []): string {
  let t = e instanceof Error ? e.message : String(e)
  for (const s of segredos) if (s && s.length >= 4) t = t.split(s).join('***')
  t = t.replace(/apikey=[^&\s]+/gi, 'apikey=***').replace(/[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+/g, '<e-mail>')
  return t.slice(0, 200)
}

export function eTimeout(e: unknown): boolean {
  const m = e instanceof Error ? `${e.name} ${e.message}`.toLowerCase() : String(e).toLowerCase()
  return m.includes('timeout') || m.includes('timed out') || m.includes('abort')
}

export interface Candidato { cnpj?: string; email: string }
export interface Dependencias {
  /** Fornecedores com credencial disponivel. */
  disponiveis: readonly Fornecedor[]
  /** Reserva 1 unidade da cota de hoje; false = sem cota (nao chamou ninguem). */
  reservarCota(f: Fornecedor): Promise<boolean>
  devolverCota(f: Fornecedor): Promise<void>
  consultar(f: Fornecedor, email: string): Promise<Resultado>
  /** Grava o resultado (cache + base). */
  gravar(email: string, r: Resultado, f: Fornecedor): Promise<void>
  agora(): number
  log?(m: string): void
}
export interface RelatorioRodada {
  verificados: number
  porResultado: Record<Resultado, number>
  porFornecedor: Record<Fornecedor, number>
  semCota: boolean            // parou porque nenhum fornecedor tinha cota/estava disponivel
  falhasPorFornecedor: Record<Fornecedor, number>
  erros: string[]             // ate 5, sem segredo
  parouPorTempo: boolean
}

/**
 * Uma rodada: percorre os candidatos, escolhe o fornecedor (QEV, depois Verifalia), grava cada resposta.
 * Parar por falta de cota NAO e erro. Devolve o relatorio; nunca joga excecao por causa de um fornecedor.
 */
export async function executarRodada(candidatos: readonly Candidato[], d: Dependencias, orcamentoMs = ORCAMENTO_MS, segredos: readonly string[] = []): Promise<RelatorioRodada> {
  const rel: RelatorioRodada = {
    verificados: 0, porResultado: { valido: 0, catch_all: 0, invalido: 0, desconhecido: 0 }, porFornecedor: { qev: 0, verifalia: 0 },
    semCota: false, falhasPorFornecedor: { qev: 0, verifalia: 0 }, erros: [], parouPorTempo: false,
  }
  const falhas: Record<Fornecedor, number> = { qev: 0, verifalia: 0 }
  const inicio = d.agora()
  const vistos = new Set<string>()
  for (const c of candidatos.slice(0, MAX_POR_RODADA * 4)) {
    if (rel.verificados >= MAX_POR_RODADA) break
    if (d.agora() - inicio > orcamentoMs) { rel.parouPorTempo = true; break }
    const email = normalizarEmail(c.email)
    if (!email || vistos.has(email)) continue
    vistos.add(email)
    let feito = false
    let tentou = false
    for (const f of FORNECEDORES) {
      if (!d.disponiveis.includes(f) || falhas[f] >= MAX_FALHAS) continue
      if (!(await d.reservarCota(f))) continue
      tentou = true
      try {
        const r = await d.consultar(f, email)
        falhas[f] = 0
        await d.gravar(email, r, f)
        rel.verificados++; rel.porResultado[r]++; rel.porFornecedor[f]++
        feito = true
        break
      } catch (e) {
        await d.devolverCota(f)
        if (!eTimeout(e)) falhas[f]++
        rel.falhasPorFornecedor[f]++
        if (rel.erros.length < 5) rel.erros.push(`${f}: ${erroSeguro(e, segredos)}`)
        d.log?.(`falha ${f} (${falhas[f]}/${MAX_FALHAS})`)
      }
    }
    if (!feito && !tentou) { rel.semCota = true; break }   // nenhum fornecedor disponivel hoje: encerra sem erro
  }
  return rel
}

/** Texto curto para central_robos.ultimo_resultado (a Mesa mostra; comecar com "erro" acende o aviso). */
export function resumoDaRodada(r: RelatorioRodada, travaOcupada = false): string {
  if (travaOcupada) return 'pulou: outra rodada ainda em andamento'
  const total = `${r.verificados} verificados (${r.porResultado.valido} validos, ${r.porResultado.catch_all} catch-all, ${r.porResultado.invalido} invalidos, ${r.porResultado.desconhecido} desconhecidos)`
  if (r.verificados === 0 && r.erros.length > 0) return `erro: nenhum e-mail verificado. ${r.erros[0]}`
  const extra = [r.semCota ? 'sem fornecedor disponivel agora (cota do dia acabou ou fornecedor falhando)' : '', r.parouPorTempo ? 'parou por tempo' : '', r.erros.length ? `${r.erros.length} falha(s)` : ''].filter(Boolean).join(', ')
  return extra ? `${total}; ${extra}` : total
}
