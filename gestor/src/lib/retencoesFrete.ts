// Retenções do frete pago a motorista autônomo (pessoa física): INSS, SEST, SENAT e IRRF. Regra única do TMS, sem Repom e sem React,
// para servir qualquer emissora de CIOT e vale (Repom, TNS...). Os números NÃO ficam no código: vêm de parametros_sistema
// ('retencoes_frete_regras'), com data de vigência. Faltou regra, faltou confirmação do contador ou faltou dado: não calcula e diz o que falta.
// Nada de zero presumido. node --test gestor/test/retencoesFrete.test.ts
export type FaixaIrrf = { ate: number | null; aliquota: number; deduzir: number }
export type VigenciaRetencao = {
  /** AAAA-MM-DD: vale para competências a partir daqui */
  inicio: string
  /** AAAA-MM-DD: última data coberta (ex.: 2026-12-31). Competência depois disso trava até alguém cadastrar e confirmar a vigência nova. */
  ate: string
  /** opcional: último dia em que esta vigência ainda pode ser usada DEPOIS do fim, enquanto a nova não sai (ex.: 2027-01-31). Só emite se o resultado não depender de nada em aberto e o mês estiver longe do teto. Vazio = trava no fim. */
  transicao_ate?: string | null
  /** margens da janela, escritas aqui para o contador conferir: fração do teto do INSS que o mês do CPF pode usar (ex. 0,5) e fração da faixa isenta do IRRF que o rendimento do mês pode usar (ex. 0,8). Sem as duas, a janela não vale. */
  transicao_margem_teto?: number | null
  transicao_margem_irrf?: number | null
  fonte: string
  /** data em que o contador (ou quem responde pela RBR) conferiu esta vigência; sem ela nada é calculado */
  confirmado_em: string | null
  /** teto_mensal: teto do salário de contribuição do mês (portaria); vazio trava */
  inss: { aliquota: number; base_frete: number; teto_mensal: number | null; fonte_teto: string }
  sest_senat: { sest: number; senat: number; base_frete: number }
  irrf: {
    base_frete: number
    /** o INSS retido no mês reduz a base do IRRF? true ou false, decidido por quem confirmou; nulo trava */
    deduz_inss: boolean | null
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
  /** outras cargas pagas ao mesmo motorista no mesmo mês: frete bruto, base de INSS e INSS retido de cada uma */
  outrasCargasNoMes: { frete: number; inssBase: number; inssRetido: number }[]
  /** INSS que o TMS já gravou para esta carga (retenção existente); null se ainda não calculou. Tem que bater com o cálculo daqui. */
  inssRetido: number | null
  inssBase: number | null
  /** false = parceiro dispensado de INSS na carga (recolhe direto): INSS zero vale e não se compara com a tabela */
  inssAplica: boolean
  /** relatório: usa o INSS calculado aqui em vez de exigir que bata com o gravado na carga (a carga pode ter sido dividida entre meses de pagamento) */
  naoConferirInssGravado?: boolean
}
export type LinhaConta = { rotulo: string; formula: string; valor: number }
export type ResultadoRetencao = { ok: boolean; faltas: string[]; valores?: { inss: number; sest: number; senat: number; irrf: number; liquido: number }; conta: LinhaConta[]; avisos: string[]; vigencia?: string; /** true = calculado com a regra de um ano anterior, na janela de transição: conferir quando a tabela nova sair */ valoresDeOutroAno?: boolean }

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100
const reais = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const pct = (n: number) => `${String(Math.round(n * 10000) / 100).replace('.', ',')}%`

export const vigenciaDe = (regras: RegrasRetencao | null | undefined, competencia: string): VigenciaRetencao | null =>
  [...(regras?.vigencias ?? [])].filter((v) => v.inicio.slice(0, 7) <= competencia && competencia <= v.ate.slice(0, 7)).sort((a, b) => b.inicio.localeCompare(a.inicio))[0] ?? null
/** Depois do fim da vigência, só se ela previu uma janela de transição (transicao_ate) que cobre a competência. */
export const vigenciaEmTransicao = (regras: RegrasRetencao | null | undefined, competencia: string): VigenciaRetencao | null =>
  [...(regras?.vigencias ?? [])].filter((v) => !!v.transicao_ate && v.ate.slice(0, 7) < competencia && competencia <= v.transicao_ate!.slice(0, 7)).sort((a, b) => b.inicio.localeCompare(a.inicio))[0] ?? null

/** IRRF da tabela progressiva sobre uma base mensal já definida (sem a redução). */
export function irrfDaTabela(base: number, faixas: FaixaIrrf[]): number {
  if (!(base > 0)) return 0
  const f = faixas.find((x) => x.ate == null || base <= x.ate)
  return f ? Math.max(0, r2(base * f.aliquota - f.deduzir)) : 0
}

function irrfDoMes(totalFrete: number, inssMes: number, v: VigenciaRetencao, ds: boolean, red: boolean): { base: number; bruto: number; reducao: number; devido: number } {
  const rendimento = r2(totalFrete * v.irrf.base_frete)
  const legal = v.irrf.deduz_inss ? inssMes : 0
  // O desconto simplificado é ALTERNATIVO às deduções legais (MAFON/Receita): vale o que abater mais.
  const abate = ds ? Math.max(legal, v.irrf.desconto_simplificado.valor) : legal
  const base = r2(Math.max(rendimento - abate, 0))
  const bruto = irrfDaTabela(base, v.irrf.faixas)
  const rd = v.irrf.reducao_lei_15270
  let reducao = 0
  if (red) {
    if (rendimento <= rd.ate_rendimento) reducao = Math.min(bruto, rd.reducao_maxima)
    else if (rendimento <= rd.faixa_ate) reducao = Math.min(bruto, Math.max(0, r2(rd.a - rd.b * rendimento)))
  }
  return { base, bruto, reducao: r2(reducao), devido: r2(Math.max(0, bruto - reducao)) }
}

export function calcularRetencoesFrete(e: EntradaRetencao, regras: RegrasRetencao | null | undefined): ResultadoRetencao {
  const faltas: string[] = []
  const avisos: string[] = ['A soma do mês só enxerga o que está no TMS (Repom e efrete). Pagamento feito fora dele ao mesmo CPF não entra: confira com a contabilidade se o motorista recebeu de outro lugar neste mês.']
  const normal = vigenciaDe(regras, e.competencia)
  const transicao = normal ? null : vigenciaEmTransicao(regras, e.competencia)
  const v = normal ?? transicao
  if (!v) return { ok: false, faltas: [`Não há regra de retenção (tabela e teto) cadastrada e vigente para ${e.competencia}. Cadastre a de ${e.competencia.slice(0, 4)} nos parâmetros do sistema (regras de retenção do frete) e peça a confirmação do contador.`], conta: [], avisos }
  if (!v.confirmado_em) faltas.push(`As regras de ${v.inicio.slice(0, 4)} ainda não foram confirmadas pelo contador (campo confirmado_em).`)
  if (v.inss.teto_mensal == null || !(v.inss.teto_mensal > 0)) faltas.push('Falta o teto do salário de contribuição do mês (portaria do INSS).')
  if (v.irrf.deduz_inss == null) faltas.push('Falta decidir se o INSS retido reduz a base do IRRF do frete (confirmar com o contador).')
  if (transicao && !(Number(v.transicao_margem_teto) > 0 && Number(v.transicao_margem_irrf) > 0)) faltas.push('A janela de transição não tem as margens de segurança escritas (transicao_margem_teto e transicao_margem_irrf).')
  if (e.inssRetido == null || e.inssBase == null) faltas.push('INSS da carga ainda não calculado: abra as condições de pagamento da operação e confirme a retenção.')
  if (!(e.freteDaCarga > 0)) faltas.push('Frete da carga sem valor.')
  if (faltas.length) return { ok: false, faltas, conta: [], avisos, vigencia: v.inicio }

  const conta: LinhaConta[] = []
  const baseSest = r2(e.freteDaCarga * v.sest_senat.base_frete)
  const sest = r2(baseSest * v.sest_senat.sest)
  const senat = r2(baseSest * v.sest_senat.senat)
  const baseOutras = r2(e.outrasCargasNoMes.reduce((x, c) => x + c.inssBase, 0))
  const sobra = Math.max(r2(v.inss.teto_mensal! - baseOutras), 0)
  const baseInss = Math.min(r2(e.freteDaCarga * v.inss.base_frete), sobra)
  const inss = e.inssAplica ? r2(baseInss * v.inss.aliquota) : 0
  if (e.inssAplica && !e.naoConferirInssGravado && Math.abs(inss - e.inssRetido!) > 0.01) return { ok: false, faltas: [`O INSS gravado na carga (${reais(e.inssRetido!)}) não bate com o cálculo com o teto de ${reais(v.inss.teto_mensal!)} (${reais(inss)}). Recalcule a retenção da carga: o teto do cálculo antigo está vazio ou desatualizado.`], conta: [], avisos, vigencia: v.inicio }
  conta.push({ rotulo: 'INSS', formula: `${pct(v.inss.aliquota)} de ${reais(baseInss)} (${pct(v.inss.base_frete)} do frete ${reais(e.freteDaCarga)}${baseInss < r2(e.freteDaCarga * v.inss.base_frete) ? `, limitado pelo teto de ${reais(v.inss.teto_mensal!)}: outras cargas do mês já usaram ${reais(baseOutras)}` : ''})`, valor: inss })
  conta.push({ rotulo: 'SEST', formula: `${pct(v.sest_senat.sest)} de ${reais(baseSest)} (${pct(v.sest_senat.base_frete)} do frete ${reais(e.freteDaCarga)}; sem teto)`, valor: sest })
  conta.push({ rotulo: 'SENAT', formula: `${pct(v.sest_senat.senat)} de ${reais(baseSest)}`, valor: senat })

  const antes = r2(e.outrasCargasNoMes.reduce((x, c) => x + c.frete, 0))
  const inssAntes = r2(e.outrasCargasNoMes.reduce((x, c) => x + c.inssRetido, 0))
  // Duas decisões ainda abertas (desconto simplificado, redução da Lei 15.270): calcula todas as leituras possíveis. Se dão o mesmo IRRF, emite; se não, trava.
  const opcoes = (x: boolean | null) => (x == null ? [false, true] : [x])
  const resultados: { ds: boolean; red: boolean; irrf: number; comEsta: ReturnType<typeof irrfDoMes>; semEsta: ReturnType<typeof irrfDoMes> }[] = []
  for (const ds of opcoes(v.irrf.desconto_simplificado.aplica)) for (const red of opcoes(v.irrf.reducao_lei_15270.aplica)) {
    const comEsta = irrfDoMes(r2(antes + e.freteDaCarga), r2(inssAntes + inss), v, ds, red)
    const semEsta = antes > 0 ? irrfDoMes(antes, inssAntes, v, ds, red) : { base: 0, bruto: 0, reducao: 0, devido: 0 }
    resultados.push({ ds, red, irrf: r2(Math.max(0, comEsta.devido - semEsta.devido)), comEsta, semEsta })
  }
  const valoresIrrf = resultados.map((x) => x.irrf)
  const rigido = resultados.find((x) => !x.ds && !x.red) ?? resultados[0]
  if (Math.max(...valoresIrrf) - Math.min(...valoresIrrf) > 0.004) {
    return { ok: false, faltas: [`O IRRF desta carga depende de decisões ainda em aberto (desconto simplificado e redução da Lei 15.270): vai de ${reais(Math.min(...valoresIrrf))} a ${reais(Math.max(...valoresIrrf))}. Confirme com o contador qual vale.`], conta: [], avisos, vigencia: v.inicio }
  }
  const irrf = rigido.irrf
  if (transicao) {
    const usado = r2(baseOutras + baseInss)
    const rendimentoMes = r2(r2(antes + e.freteDaCarga) * v.irrf.base_frete)
    const limiteTeto = r2(v.inss.teto_mensal! * v.transicao_margem_teto!)
    const limiteIrrf = r2(v.irrf.faixas[0].ate! * v.transicao_margem_irrf!)
    if (irrf !== 0 || usado > limiteTeto || rendimentoMes > limiteIrrf) return { ok: false, faltas: [`A regra de ${v.inicio.slice(0, 4)} acabou em ${v.ate} e a de ${e.competencia.slice(0, 4)} ainda não foi cadastrada. Nesta janela só emite carga pequena: o mês do CPF fica até ${reais(r2(limiteTeto / v.inss.base_frete))} de frete (margem de ${Math.round(v.transicao_margem_teto! * 100)}% do teto do INSS) e até ${reais(r2(limiteIrrf / v.irrf.base_frete))} (margem de ${Math.round(v.transicao_margem_irrf! * 100)}% da faixa isenta do IRRF). Esta carga passa disso: cadastre a regra de ${e.competencia.slice(0, 4)} e confirme.`], conta: [], avisos, vigencia: v.inicio }
    avisos.push(`CALCULADO COM VALORES DE ${v.inicio.slice(0, 4)}, na janela de transição até ${v.transicao_ate}: confira com a tabela e o teto novos assim que saírem.`)
  }
  const liquidoIrrf = rigido.comEsta
  const aberto = v.irrf.desconto_simplificado.aplica == null || v.irrf.reducao_lei_15270.aplica == null
  conta.push({ rotulo: 'IRRF', formula: `mês: frete ${reais(r2(antes + e.freteDaCarga))} × ${pct(v.irrf.base_frete)}${v.irrf.deduz_inss ? ' − INSS retido no mês' : ''} → tabela ${reais(liquidoIrrf.bruto)}; já devido pelas outras cargas do mês ${reais(rigido.semEsta.devido)}${aberto ? '; desconto simplificado e redução da Lei 15.270 não mudam este resultado' : ''}`, valor: irrf })
  const liquido = r2(e.freteDaCarga - inss - sest - senat - irrf)
  conta.push({ rotulo: 'Líquido do frete', formula: `frete ${reais(e.freteDaCarga)} − INSS − SEST − SENAT − IRRF (o vale-pedágio fica fora de todas as bases)`, valor: liquido })
  return { ok: true, faltas: [], valores: { inss, sest, senat, irrf, liquido }, conta, avisos, vigencia: v.inicio, valoresDeOutroAno: !!transicao }
}
