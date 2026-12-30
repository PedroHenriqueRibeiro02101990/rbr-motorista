// Prospecção (trabalho do comercial): regras PURAS (sem rede, sem React). Testadas em gestor/test/prospeccaoTrab.test.ts.
// Quem decide acesso, reserva e horário é o banco (funções prospeccao_trab_*); aqui só montamos links e textos.

export type PapelTrab = 'gestor' | 'vendedor' | null
/** `prospeccao` false = usa Conversas, mas a Prospecção não é trabalho dela (tabela prospeccao_liberados). Ausente = banco antigo, vale como sim. */
export type Acesso = { papel: PapelTrab; em_teste: boolean; prospeccao?: boolean }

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
]
export const NAO_CONTATAR = 'Pediu para não ser mais contatado'
/** Por que não quis. "Não ser mais contatado" é o único que tira a empresa da fila para sempre (LGPD). */
export const MOTIVOS_SEM_INTERESSE = ['Já tem transportadora fixa', 'Quem contrata é o cliente dela', 'Só carga fracionada', 'Achou caro', 'Não tem carga agora', NAO_CONTATAR] as const
export const MAX_TENTATIVAS = 4

/** Contato da empresa: o da base, com o que o vendedor corrigiu por cima e sem os números marcados como errados. */
export type Contato = { nome: string | null; cargo: string | null; info: string | null; telefone: string | null; whatsapp: string | null; email: string | null; outros: string[]; errados: string[] }
export const comContato = (i: ItemTrab, c: Contato | null): ItemTrab => (c ? { ...i, telefone: c.telefone, whatsapp: c.whatsapp, email: c.email } : i)

export type EscolhaResultado = 'atendeu' | 'sem_resposta' | 'ligar_depois' | 'sem_interesse' | 'telefone_errado' | 'virou_lead'
/** O que falta para salvar o resultado; null = pode salvar. */
export function faltaNoResultado(r: EscolhaResultado | null, nota: string, motivo: string | null): string | null {
  if (!r) return 'Marque como foi para seguir.'
  if (r === 'atendeu' && nota.trim().length < 3) return 'Escreva em uma linha o que conversaram.'
  if (r === 'sem_interesse' && !motivo && nota.trim().length < 3) return 'Marque o motivo ou escreva.'
  return null
}
/** O que o sistema faz sozinho depois de cada resultado, em palavras de quem usa. */
export function oQueAcontece(r: EscolhaResultado, x: { tentativas: number; motivo: string | null; seguinte: string | null; temEmail: boolean }): string {
  const n = x.tentativas + 1
  switch (r) {
    case 'atendeu': return 'A empresa sai da Prospecção e passa para Conversas, com este histórico.'
    case 'sem_resposta': return n >= MAX_TENTATIVAS ? `Foi a ${n}ª tentativa. A empresa descansa 30 dias e depois volta para a fila.` : `Tentativa ${n} de ${MAX_TENTATIVAS}. O sistema já marca para ligar de novo em 2 dias: ela aparece no Início e no começo do seu dia.${x.temEmail ? ' Enquanto isso, vale mandar um e-mail.' : ''}`
    case 'ligar_depois': return 'No dia, a empresa aparece no Início e no começo do seu dia.'
    case 'sem_interesse': return x.motivo === NAO_CONTATAR ? 'A empresa e os contatos dela saem da fila para sempre (LGPD).' : 'Sai da sua lista e ninguém liga por 6 meses. Depois volta para a fila com o motivo anotado.'
    case 'telefone_errado': return x.seguinte ? `Este número não aparece mais. Você continua nesta empresa com ${x.seguinte}.` : 'Este número não aparece mais. A pesquisa automática procura outro e a empresa volta para a fila quando achar.'
    case 'virou_lead': return 'Abre a cotação já com o cadastro da Receita. Você só confere e completa.'
  }
}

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
export const linkEmail = (e: string | null | undefined, assunto?: string, corpo?: string) => {
  const v = (e ?? '').trim()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return null
  const q = [assunto && `subject=${encodeURIComponent(assunto)}`, corpo && `body=${encodeURIComponent(corpo)}`].filter(Boolean).join('&')
  return `mailto:${v}${q ? `?${q}` : ''}`
}

export function rotuloStatus(s: ItemTrab['status']): string {
  return { livre: 'Livre', reservada: 'Reservada', atendeu: 'Conversou', ligar_depois: 'Ligar depois' }[s]
}

/** Retorno marcado que já venceu (o vendedor deve ver primeiro). */
export const retornoVencido = (i: ItemTrab, agora: Date) => i.status === 'ligar_depois' && !!i.retornar_em && new Date(i.retornar_em).getTime() <= agora.getTime()

/** Como o retorno marcado aparece na tela: "Ligar hoje às 14:30", "Ligar amanhã às 09:00", "Era para ligar 20/12 às 09:00". Nulo = sem retorno. */
export function textoRetorno(i: { status: string; retornar_em?: string | null }, agora: Date): { texto: string; tom: 'vencido' | 'hoje' | 'futuro' } | null {
  if (i.status !== 'ligar_depois' || !i.retornar_em) return null
  const d = new Date(i.retornar_em)
  if (Number.isNaN(d.getTime())) return null
  const dia = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const dias = Math.round((dia(d) - dia(agora)) / 86_400_000)
  const quando = dias === 0 ? 'hoje' : dias === 1 ? 'amanhã' : dias === -1 ? 'ontem' : `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
  const hora = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  if (d.getTime() <= agora.getTime()) return { texto: `Era para ligar ${quando} às ${hora}`, tom: 'vencido' }
  return { texto: `Ligar ${quando} às ${hora}`, tom: dias === 0 ? 'hoje' : 'futuro' }
}

/** Um passo do trabalho em sequência: a empresa e por que ela veio agora. */
export type PassoDia = { item: ItemTrab; minha: boolean; motivo: string; tipo: 'pendente' | 'retorno' | 'reservada' | 'nova' }

/**
 * A ordem em que o sistema entrega os leads: 1) retorno marcado que chegou a hora (o mais atrasado primeiro);
 * 2) empresa já reservada para a pessoa e ainda sem contato; 3) a melhor nota livre da fila. `pulados` são os que a pessoa pulou nesta rodada.
 * Já contatadas sem retorno marcado não voltam aqui: ficam no Quadro, em "Em conversa".
 */
export function ordemDoDia(f: Pick<FilaTrab, 'minhas' | 'livres'>, pulados: ReadonlySet<string>, agora: Date, pendente?: string | null): PassoDia[] {
  const nota = (a: ItemTrab, b: ItemTrab) => (b.nota ?? -1) - (a.nota ?? -1)
  const nv = (i: ItemTrab) => (i.nota == null ? '' : ` (nota ${(i.nota / 10).toFixed(1).replace('.', ',')})`)
  const minhas = f.minhas.filter((i) => !pulados.has(i.cnpj))
  const deMinhas = new Set(f.minhas.map((i) => i.cnpj))
  // ligou ou mandou mensagem e não disse como foi: esta vem antes de qualquer outra
  const falta = f.minhas.find((i) => i.cnpj === pendente)
  if (falta) return [{ item: falta, minha: true, tipo: 'pendente', motivo: 'Falta dizer como foi o contato' }, ...ordemDoDia({ ...f, minhas: f.minhas.filter((i) => i !== falta) }, pulados, agora)]
  return [
    ...minhas.filter((i) => retornoVencido(i, agora)).sort((a, b) => Date.parse(a.retornar_em!) - Date.parse(b.retornar_em!))
      .map((item): PassoDia => ({ item, minha: true, tipo: 'retorno', motivo: textoRetorno(item, agora)!.texto })),
    ...minhas.filter((i) => i.status === 'reservada' && !i.tentativas).sort(nota)
      .map((item): PassoDia => ({ item, minha: true, tipo: 'reservada', motivo: `Reservada para você${nv(item)}` })),
    ...f.livres.filter((i) => !pulados.has(i.cnpj) && !deMinhas.has(i.cnpj)).sort(nota)
      .map((item): PassoDia => ({ item, minha: false, tipo: 'nova', motivo: `Melhor nota livre da fila${nv(item)}` })),
  ]
}

/** O caminho sugerido agora: ligar no horário; fora dele (ou sem telefone), WhatsApp e depois e-mail. */
export function canalSugerido(i: ItemTrab, horarioOk: boolean): 'ligacao' | 'whatsapp' | 'email' {
  if (horarioOk && telefoneNacional(i.telefone ?? i.whatsapp)) return 'ligacao'
  if (telefoneNacional(i.whatsapp)) return 'whatsapp'
  return i.email ? 'email' : 'ligacao'
}

/** Data no formato do campo datetime-local, na hora de quem usa. */
export function paraCampo(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

/** Atalhos do "Ligar depois". Fim de semana pula para segunda. */
export function atalhosRetorno(agora: Date): { rotulo: string; quando: Date }[] {
  const em = (dias: number) => {
    const d = new Date(agora); d.setDate(d.getDate() + dias); d.setHours(9, 0, 0, 0)
    if (d.getDay() === 6) d.setDate(d.getDate() + 2)
    if (d.getDay() === 0) d.setDate(d.getDate() + 1)
    return d
  }
  return [
    { rotulo: 'Daqui a 2 horas', quando: new Date(agora.getTime() + 2 * 3_600_000) },
    { rotulo: 'Próximo dia útil', quando: em(1) },
    { rotulo: 'Em 3 dias', quando: em(3) },
    { rotulo: 'Em 1 semana', quando: em(7) },
  ]
}

/** Menu: o banco devolve o papel (gestor/vendedor) ou nulo. Em teste só o Pedro recebe papel. */
export const visibilidadeTrabalho = (a: Acesso | null) => ({ visivel: !!a?.papel, emTeste: !!a?.papel && a.em_teste, prospeccao: !!a?.papel && a.prospeccao !== false })

/** Data/hora padrão para "ligar depois": amanhã às 9h (hora local de quem usa). */
export function amanhaNove(agora: Date): Date {
  const d = new Date(agora); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); return d
}

/** Conversa da empresa (toques registrados + e-mails da caixa), mais nova primeiro, e a sugestão de texto mais recente. */
export type MsgConversa = { quando: string; direcao: 'nos' | 'eles'; canal: string; de: string | null; texto: string }
export type SugestaoIA = { id: string; status: 'pendente' | 'lendo' | 'ok' | 'erro'; texto: string | null; motivo: string | null; criado_em: string }
export type Conversa = { mensagens: MsgConversa[]; sugestao: SugestaoIA | null }

export type EstadoEnvio = { ligado: boolean; teste: boolean; de: string | null; tem_senha: boolean; /** alguém atende a fila da IA, por tipo de pedido; ausente = banco antigo, a tela só descobre esperando */ ia_ligada?: Record<'caixa' | 'resposta' | 'primeiro_contato', boolean> }

export const ESPERA_IA_MS = 60_000
/** esperando = dentro do minuto; sem_resposta = venceu; desligada = ninguém atende a fila; livre = nada na fila. */
export type SituacaoIa = 'livre' | 'esperando' | 'sem_resposta' | 'desligada'
export const situacaoIa = (naFila: boolean, venceu: boolean, ligada: boolean | undefined): SituacaoIa =>
  ligada === false ? 'desligada' : !naFila ? 'livre' : venceu ? 'sem_resposta' : 'esperando'
export const AVISO_IA: Record<'sem_resposta' | 'desligada', string> = { sem_resposta: 'A IA não respondeu. Pode escrever.', desligada: 'A IA ainda não está ligada.' }
/** Por que o botão "Enviar e-mail" está apagado; null = pode enviar. */
export function travaEnvio(e: EstadoEnvio | null, para: string, assunto: string, corpo: string): string | null {
  if (!e) return 'Conferindo a caixa de e-mail…'
  if (!e.ligado) return 'O envio pelo sistema ainda está desligado.'
  if (!e.tem_senha) return 'Falta cadastrar a senha da caixa de e-mail (Radar, Ajustes).'
  if (!/^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$/.test(para.trim())) return 'Preencha o e-mail do cliente.'
  if (assunto.trim().length < 3) return 'Escreva o assunto.'
  if (corpo.trim().length < 10) return 'Escreva o texto.'
  return null
}

export const MODELOS_TEXTO = {
  primeiro: { assunto: 'Carga fechada saindo de SP', corpo: 'Oi, tudo bem?\n\nSou da RBR Cargo. Atendemos indústria da região com caminhoneiros parceiros credenciados e homologados.\n\nSe fizer sentido, queria entrar na lista de cotação de vocês.' },
  cotacao: { assunto: 'Dados para a cotação', corpo: 'Fechou!\n\nPara cotar certinho, me passa: origem, destino, tipo de carga e peso, veículo, valor da mercadoria e CNPJ.\n\nSe preferir, me chama no WhatsApp.' },
  agradecer: { assunto: 'Obrigado pelo retorno', corpo: 'Combinado, obrigado pelo retorno! Fico à disposição.' },
} as const

const PEDE_COTACAO = /cota[cç][aã]o|cotar|or[cç]amento|frete|pre[cç]o|valor|quanto/i

/**
 * Rascunho de modelo (SEM IA) para a ficha nunca ficar vazia: sem resposta do cliente é o primeiro contato;
 * se a última mensagem for do cliente e falar de cotação/preço, pede os dados; senão agradece. Quem escreve de verdade é a IA, quando ligada.
 */
export function rascunhoModelo(msgs: MsgConversa[]): { assunto: string; corpo: string; motivo: string } {
  const ultima = msgs[0]
  if (!msgs.some((m) => m.direcao === 'eles')) return { ...MODELOS_TEXTO.primeiro, motivo: 'Primeiro contato: ainda não houve resposta deles.' }
  if (ultima?.direcao === 'eles' && PEDE_COTACAO.test(ultima.texto)) return { ...MODELOS_TEXTO.cotacao, motivo: 'Pediram cotação: peça só o que falta, no máximo 2 perguntas.' }
  if (ultima?.direcao === 'eles') return { ...MODELOS_TEXTO.agradecer, motivo: 'Responderam: agradeça e deixe a porta aberta.' }
  return { ...MODELOS_TEXTO.primeiro, motivo: 'Nós falamos por último: retome o contato.' }
}

/** Texto da conversa para a observação da cotação: só o que eles disseram por último, curto. */
export function resumoConversa(msgs: MsgConversa[], max = 400): string {
  const eles = msgs.filter((m) => m.direcao === 'eles').slice(0, 2).map((m) => m.texto.replace(/\s+/g, ' ').trim()).filter(Boolean)
  return eles.join(' | ').slice(0, max)
}
