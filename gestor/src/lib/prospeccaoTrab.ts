// Prospecção (trabalho do comercial): regras PURAS (sem rede, sem React). Testadas em gestor/test/prospeccaoTrab.test.ts.
// Quem decide acesso, reserva e horário é o banco (funções prospeccao_trab_*); aqui só montamos links e textos.

export type PapelTrab = 'gestor' | 'vendedor' | null
export type Acesso = { papel: PapelTrab; em_teste: boolean }

export type ItemTrab = {
  cnpj: string; empresa: string; razao_social: string; municipio: string | null; uf: string | null; segmento: string | null; porte: string | null
  nota: number | null; classe: string | null; telefone: string | null; whatsapp: string | null; email: string | null; site: string | null; veiculo: string | null
  status: 'livre' | 'reservada' | 'atendeu' | 'ligar_depois'
  retornar_em?: string | null; tentativas?: number; responsavel_id?: string; responsavel_nome?: string | null; ultima_anotacao?: string | null
}
export type FilaTrab = { minhas: ItemTrab[]; livres: ItemTrab[]; reservas_abertas: number; reservas_max: number; horario_ok: boolean }

export type Canal = 'ligacao' | 'whatsapp' | 'email' | 'nota'
export type Resultado = 'atendeu' | 'sem_resposta' | 'ligar_depois' | 'sem_interesse' | 'telefone_errado' | 'nao_contatar' | 'enviado' | 'anotacao'

export const RESULTADOS_LIGACAO: readonly { valor: Resultado; rotulo: string }[] = [
  { valor: 'atendeu', rotulo: 'Atendeu e conversou' },
  { valor: 'sem_resposta', rotulo: 'Não atendeu' },
  { valor: 'ligar_depois', rotulo: 'Ligar depois' },
  { valor: 'sem_interesse', rotulo: 'Sem interesse' },
  { valor: 'telefone_errado', rotulo: 'Telefone errado' },
  { valor: 'nao_contatar', rotulo: 'Pediu para não ser contatado' },
]

export const soDigitos = (s: string | null | undefined) => (s ?? '').replace(/\D/g, '')

/** Telefone brasileiro só com dígitos, sem o 55 na frente. Vazio se não parecer telefone (10 ou 11 dígitos). */
export function telefoneNacional(s: string | null | undefined): string {
  let d = soDigitos(s)
  if (d.startsWith('55') && d.length >= 12) d = d.slice(2)
  return d.length === 10 || d.length === 11 ? d : ''
}

export function formatarTelefone(s: string | null | undefined): string {
  const d = telefoneNacional(s)
  if (!d) return (s ?? '').trim()
  return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
}

export const linkLigar = (s: string | null | undefined) => { const d = telefoneNacional(s); return d ? `tel:+55${d}` : null }
export const linkWhatsapp = (s: string | null | undefined, texto?: string) => {
  const d = telefoneNacional(s)
  return d ? `https://wa.me/55${d}${texto ? `?text=${encodeURIComponent(texto)}` : ''}` : null
}
export const linkEmail = (e: string | null | undefined, assunto?: string) => {
  const v = (e ?? '').trim()
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? `mailto:${v}${assunto ? `?subject=${encodeURIComponent(assunto)}` : ''}` : null
}

export function rotuloStatus(s: ItemTrab['status']): string {
  return { livre: 'Livre', reservada: 'Reservada', atendeu: 'Conversou', ligar_depois: 'Ligar depois' }[s]
}

/** Retorno marcado que já venceu (o vendedor deve ver primeiro). */
export const retornoVencido = (i: ItemTrab, agora: Date) => i.status === 'ligar_depois' && !!i.retornar_em && new Date(i.retornar_em).getTime() <= agora.getTime()

/** Menu: o banco devolve o papel (gestor/vendedor) ou nulo. Em teste só o Pedro recebe papel. */
export const visibilidadeTrabalho = (a: Acesso | null) => ({ visivel: !!a?.papel, emTeste: !!a?.papel && a.em_teste })

/** Data/hora padrão para "ligar depois": amanhã às 9h (hora local de quem usa). */
export function amanhaNove(agora: Date): Date {
  const d = new Date(agora); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); return d
}
