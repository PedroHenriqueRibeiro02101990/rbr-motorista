// Retenções do frete pago a motorista autônomo (pessoa física): INSS, SEST, SENAT e IRRF. Regra única do TMS, sem Repom e sem React,
// para servir qualquer emissora de CIOT e vale (Repom, TNS...). Os números NÃO ficam no código: vêm de parametros_sistema
// ('retencoes_frete_regras'), com data de vigência. Faltou regra, faltou confirmação do contador ou faltou dado: não calcula e diz o que falta.
// Nada de zero presumido. node --test gestor/test/retencoesFrete.test.ts
export type FaixaIrrf = { ate: number | null; aliquota: number; deduzir: number }
export type VigenciaRetencao = {
  /** AAAA-MM-DD: vale para competências a partir daqui */
  inicio: string
  fonte: string
  /** data em que o contador (ou quem responde pela RBR) conferiu esta vigência; sem ela nada é calculado */
  confirmado_em: string | null
  sest_senat: { sest: number; senat: number; base_frete: number }
  irrf: {
    base_frete: number
    faixas: FaixaIrrf[]
    /** true ou false, decidido por quem confirmou; nulo trava */
    desconto_simplificado: { aplica: boolean | null; valor: number }
    reducao_lei_15270: { aplica: boolean | null; ate_rendimento: number; reducao_maxima: number; faixa_ate: number; a: number; b: number }
  }
}
export type RegrasRetencao = { vigencias: VigenciaRetencao[] }
export type EntradaRetencao = {
  /** AAAA-MM: competência (mês da entrega) */
  competencia: string
  freteDaCarga: number
  /** fretes brutos pagos ao mesmo motorista no mesmo mês, em outras cargas */
  fretesOutrasCargasNoMes: number[]
  /** INSS que o TMS já calculou e gravou para esta carga (retenção existente); null se ainda não calculou */
  inssRetido: number | null
  inssBase: number | null
}
export type LinhaConta = { rotulo: string; formula: string; valor: number }
export type ResultadoRetencao = { ok: boolean; faltas: string[]; valores?: { inss: number; sest: number; senat: number; irrf: number }; conta: LinhaConta[]; vigencia?: string }

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100
const reais = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const pct = (n: number) => `${String(Math.round(n * 10000) / 100).replace('.', ',')}%`

export const vigenciaDe = (regras: RegrasRetencao | null | undefined, competencia: string): VigenciaRetencao | null =>
  [...(regras?.vigencias ?? [])].filter((v) => v.inicio.slice(0, 7) <= competencia).sort((a, b) => b.inicio.localeCompare(a.inicio))[0] ?? null

/** IRRF da tabela progressiva sobre uma base mensal já definida (sem a redução). */
export function irrfDaTabela(base: number, faixas: FaixaIrrf[]): number {
  if (!(base > 0)) return 0
  const f = faixas.find((x) => x.ate == null || base <= x.ate)
  return f ? Math.max(0, r2(base * f.aliquota - f.deduzir)) : 0
}

function irrfDoMes(totalFrete: number, v: VigenciaRetencao): { base: number; bruto: number; reducao: number; devido: number } {
  const rendimento = r2(totalFrete * v.irrf.base_frete)
  const ds = v.irrf.desconto_simplificado.aplica ? Math.min(v.irrf.desconto_simplificado.valor, rendimento) : 0
  const base = r2(rendimento - ds)
  const bruto = irrfDaTabela(base, v.irrf.faixas)
  const rd = v.irrf.reducao_lei_15270
  let reducao = 0
  if (rd.aplica) {
    if (rendimento <= rd.ate_rendimento) reducao = Math.min(bruto, rd.reducao_maxima)
    else if (rendimento <= rd.faixa_ate) reducao = Math.min(bruto, Math.max(0, r2(rd.a - rd.b * rendimento)))
  }
  return { base, bruto, reducao: r2(reducao), devido: r2(Math.max(0, bruto - reducao)) }
}

export function calcularRetencoesFrete(e: EntradaRetencao, regras: RegrasRetencao | null | undefined): ResultadoRetencao {
  const faltas: string[] = []
  const v = vigenciaDe(regras, e.competencia)
  if (!v) return { ok: false, faltas: [`Não há regra de retenção cadastrada para ${e.competencia} (parametros_sistema, chave retencoes_frete_regras).`], conta: [] }
  if (!v.confirmado_em) faltas.push(`As regras de ${v.inicio.slice(0, 4)} ainda não foram confirmadas pelo contador (campo confirmado_em).`)
  if (v.irrf.desconto_simplificado.aplica == null) faltas.push('Falta decidir se o desconto simplificado entra no IRRF do frete (confirmar com o contador).')
  if (v.irrf.reducao_lei_15270.aplica == null) faltas.push('Falta decidir se a redução da Lei 15.270 entra no IRRF do frete (confirmar com o contador).')
  if (e.inssRetido == null || e.inssBase == null) faltas.push('INSS da carga ainda não calculado: abra as condições de pagamento da operação e confirme a retenção.')
  if (!(e.freteDaCarga > 0)) faltas.push('Frete da carga sem valor.')
  if (faltas.length) return { ok: false, faltas, conta: [], vigencia: v.inicio }

  const conta: LinhaConta[] = []
  const baseSest = r2(e.freteDaCarga * v.sest_senat.base_frete)
  const sest = r2(baseSest * v.sest_senat.sest)
  const senat = r2(baseSest * v.sest_senat.senat)
  conta.push({ rotulo: 'INSS', formula: `retenção já calculada na carga (base ${reais(e.inssBase!)})`, valor: e.inssRetido! })
  conta.push({ rotulo: 'SEST', formula: `${pct(v.sest_senat.sest)} de ${reais(baseSest)} (${pct(v.sest_senat.base_frete)} do frete ${reais(e.freteDaCarga)})`, valor: sest })
  conta.push({ rotulo: 'SENAT', formula: `${pct(v.sest_senat.senat)} de ${reais(baseSest)}`, valor: senat })

  const antes = r2(e.fretesOutrasCargasNoMes.reduce((s, x) => s + x, 0))
  const comEsta = irrfDoMes(r2(antes + e.freteDaCarga), v)
  const semEsta = antes > 0 ? irrfDoMes(antes, v) : { base: 0, bruto: 0, reducao: 0, devido: 0 }
  const irrf = r2(Math.max(0, comEsta.devido - semEsta.devido))
  conta.push({ rotulo: 'IRRF', formula: `mês: frete ${reais(r2(antes + e.freteDaCarga))} × ${pct(v.irrf.base_frete)}${v.irrf.desconto_simplificado.aplica ? ' − desconto simplificado' : ''} → tabela ${reais(comEsta.bruto)}${comEsta.reducao ? ` − redução ${reais(comEsta.reducao)}` : ''} = ${reais(comEsta.devido)}; já devido pelas outras cargas do mês ${reais(semEsta.devido)}`, valor: irrf })
  return { ok: true, faltas: [], valores: { inss: e.inssRetido!, sest, senat, irrf }, conta, vigencia: v.inicio }
}
