// Comercial · Conversas: regras PURAS da caixa (sem banco nem rede). Testes em gestor/test/comercialCaixa.test.ts.
export type Pasta = 'entrada' | 'saida' | 'enviados' | 'rascunhos' | 'arquivados' | 'promocoes' | 'spam' | 'lixeira'
export const PASTAS: { id: Pasta; nome: string; vazio: string }[] = [
  { id: 'entrada', nome: 'Entrada', vazio: 'Nenhum e-mail por aqui. As respostas dos clientes chegam sozinhas.' },
  { id: 'rascunhos', nome: 'Rascunhos', vazio: 'O que você começar a escrever e não enviar fica guardado aqui.' },
  { id: 'saida', nome: 'Saída', vazio: 'Nada parado. Aqui fica só o e-mail que ainda não saiu ou deu erro.' },
  { id: 'enviados', nome: 'Enviados', vazio: 'Os e-mails enviados pelo sistema aparecem aqui.' },
  { id: 'arquivados', nome: 'Arquivados', vazio: 'Nada arquivado.' },
  { id: 'promocoes', nome: 'Promoções', vazio: 'Nenhuma propaganda. O sistema tira da Entrada sozinho.' },
  { id: 'spam', nome: 'Spam', vazio: 'Nenhum spam.' },
  { id: 'lixeira', nome: 'Excluídos', vazio: 'Nada excluído.' },
]
export type Classe = 'cotacao' | 'preco' | 'duvida' | 'indicacao' | 'agora_nao' | 'sair' | 'reclamacao' | 'devolucao' | 'promocao' | 'outro'
type Tom = 'destaque' | 'alerta' | 'neutro'
export const CLASSES: Record<Classe, { nome: string; tom: Tom }> = {
  cotacao: { nome: 'Pediu cotação', tom: 'destaque' }, preco: { nome: 'Perguntou preço', tom: 'destaque' }, duvida: { nome: 'Dúvida', tom: 'neutro' }, indicacao: { nome: 'Indicou outra pessoa', tom: 'neutro' },
  agora_nao: { nome: 'Agora não', tom: 'neutro' }, sair: { nome: 'Pediu para sair', tom: 'alerta' }, reclamacao: { nome: 'Reclamação', tom: 'alerta' }, devolucao: { nome: 'E-mail voltou', tom: 'alerta' }, promocao: { nome: 'Propaganda', tom: 'neutro' }, outro: { nome: 'Outro assunto', tom: 'neutro' },
}
/** As que a pessoa pode escolher ao corrigir a IA (devolução quem diz é o servidor de e-mail). */
export const CLASSES_ESCOLHA = (Object.keys(CLASSES) as Classe[]).filter((c) => c !== 'devolucao')

export type ItemCaixa = {
  id: string; caixa: string; pasta: string; direcao: 'entrada' | 'saida'; de: string; para: string; assunto: string; trecho: string; recebido_em: string; lida: boolean
  anexos: number; classe: Classe | null; resumo: string | null; respondida_em: string | null; envio_erro: string | null; cnpj: string | null; empresa: string | null
}
/** `caminho` só existe nos que a pessoa anexou aqui; os que chegaram mostram só o nome. */
export type AnexoCaixa = { nome: string; tamanho?: number; tipo?: string; caminho?: string }
export type Fala = { id: string; direcao: 'entrada' | 'saida'; de: string; para: string; quando: string; texto: string; anexos: AnexoCaixa[] }
export type Dados = Partial<Record<'origem' | 'destino' | 'tipo_carga' | 'peso' | 'veiculo' | 'valor_mercadoria' | 'cnpj' | 'whatsapp' | 'indicado', string>>
export type MsgAberta = {
  id: string; caixa: string; pasta: string; direcao: 'entrada' | 'saida'; de: string; para: string; cc: string | null; assunto: string; corpo: string | null; recebido_em: string; anexos: AnexoCaixa[]
  cnpj: string | null; empresa: string | null; contato: string | null; responder_a: string | null; respondida_em: string | null; envio_erro: string | null
  classe: Classe | null; resumo: string | null; dados: Dados; sugestao: string | null; sugestao_motivo: string | null; ia: 'pendente' | 'lendo' | 'ok' | 'erro' | 'dispensada' | null; fio: Fala[]; com_voce: boolean
  rascunho?: { id: string; para: string; cc: string | null; assunto: string; corpo: string | null; anexos?: AnexoCaixa[] } | null // resposta já começada
}
export type Lista = { itens: ItemCaixa[]; contagem: Partial<Record<'entrada' | 'saida' | 'rascunhos' | 'spam', number>> }
export type ResumoIa = { respostas: number; sem_mudar: number; correcoes: number; pode_esquecer: boolean; exemplos: { id: string; tipo: 'resposta' | 'classe'; classe: Classe; classe_ia: Classe | null; pergunta: string; enviado: string | null; mudou: boolean; criado_em: string }[] }

export const nomeDe = (s: string) => s.replace(/<[^>]*>/g, '').replace(/"/g, '').trim() || s.replace(/[<>]/g, '').trim()
/** Quem é a outra ponta, do jeito que a lista mostra. */
export const quemE = (m: Pick<ItemCaixa, 'direcao' | 'de' | 'para'>) => (m.direcao === 'saida' ? (m.para ? `Para ${nomeDe(m.para)}` : 'Sem destinatário') : nomeDe(m.de))

const ORDEM_PRIMEIRO: Classe[] = ['reclamacao', 'cotacao', 'preco', 'duvida', 'indicacao']
/** Entrada em dois blocos: o que pede resposta (na ordem de importância; mais antigo primeiro, porque espera há mais tempo) e o resto. */
export function separarEntrada(itens: ItemCaixa[]): { primeiro: ItemCaixa[]; resto: ItemCaixa[] } {
  const p = (m: ItemCaixa) => (m.direcao === 'entrada' && !m.respondida_em && m.classe ? ORDEM_PRIMEIRO.indexOf(m.classe) : -1)
  const primeiro = itens.filter((m) => p(m) >= 0).sort((a, b) => p(a) - p(b) || Date.parse(a.recebido_em) - Date.parse(b.recebido_em))
  return { primeiro, resto: itens.filter((m) => p(m) < 0) }
}
export function quandoLista(iso: string, agora: Date): string {
  const d = new Date(iso), dia = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const n = Math.round((dia(agora) - dia(d)) / 86_400_000)
  if (n <= 0) return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  return n === 1 ? 'ontem' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}

const CAMPOS_COTACAO: [keyof Dados, string][] = [['origem', 'Origem'], ['destino', 'Destino'], ['tipo_carga', 'Carga'], ['peso', 'Peso'], ['veiculo', 'Veículo'], ['valor_mercadoria', 'Valor da mercadoria']]
export function dadosDaCarga(d: Dados | null | undefined): { tem: { nome: string; valor: string }[]; falta: string[] } {
  const v = (k: keyof Dados) => (d?.[k] ?? '').trim()
  return { tem: CAMPOS_COTACAO.filter(([k]) => v(k)).map(([k, nome]) => ({ nome, valor: v(k) })), falta: CAMPOS_COTACAO.filter(([k]) => !v(k)).map(([, nome]) => nome.toLowerCase()) }
}
export type Acao = 'cotacao' | 'nao_contatar' | 'arquivar'
/** Para onde a IA direciona: uma frase e, se houver, um botão que leva até onde se resolve. */
export function passoSugerido(m: Pick<MsgAberta, 'classe' | 'dados' | 'respondida_em' | 'cnpj' | 'com_voce'>): { texto: string; acao?: Acao; rotulo?: string } {
  const { falta } = dadosDaCarga(m.dados)
  switch (m.classe) {
    case 'cotacao': case 'preco':
      if (falta.length === 0) return { texto: 'Já tem tudo para cotar.', acao: 'cotacao', rotulo: 'Fazer a cotação' }
      return { texto: m.respondida_em ? `Esperando o cliente dizer: ${falta.join(', ')}.` : `Responda pedindo: ${falta.join(', ')}.`, acao: 'cotacao', rotulo: 'Já fazer a cotação' }
    case 'duvida': return { texto: 'Responda a dúvida e puxe para a carga.' }
    case 'indicacao': return { texto: 'Escreva para a pessoa indicada.' }
    case 'agora_nao': return { texto: 'Agradeça e arquive.', acao: 'arquivar', rotulo: 'Arquivar' }
    case 'sair': return m.cnpj && m.com_voce ? { texto: 'Tire a empresa da lista. Ninguém mais liga nem escreve para ela.', acao: 'nao_contatar', rotulo: 'Não contatar mais' } : { texto: 'Não responda. O sistema já para de escrever para este e-mail.', acao: 'arquivar', rotulo: 'Arquivar' }
    case 'reclamacao': return { texto: 'Leia com calma e responda você mesmo. A IA não escreve reclamação.' }
    case 'devolucao': return { texto: 'O endereço não recebe e-mail. Tente por telefone.', acao: 'arquivar', rotulo: 'Arquivar' }
    case 'promocao': return { texto: 'É propaganda. O sistema já tirou da Entrada.' }
    case 'outro': return { texto: 'Não parece ser frete.', acao: 'arquivar', rotulo: 'Arquivar' }
    default: return { texto: '' }
  }
}
export type Cadastro = { id: string; nome: string } | null
/** Abre a cotação já com o cliente (ou com o cadastro novo preenchido) e com o caminho de volta para esta conversa. */
export function linkCotacao(m: Pick<MsgAberta, 'id' | 'empresa' | 'cnpj' | 'de' | 'contato' | 'dados' | 'resumo'>, cadastro: Cadastro | undefined): string {
  const p = new URLSearchParams({ nova: '1', obs: obsCotacao(m), volta: 'conversas', msg: m.id })
  if (cadastro) p.set('cliente', cadastro.id)
  else if (cadastro === null) {
    p.set('novo_cliente', '1')
    if (m.cnpj) p.set('cnpj', m.cnpj)
    if (m.empresa) p.set('empresa', m.empresa)
    p.set('contato', nomeDe(m.de))
    if (m.contato) p.set('email', m.contato)
  }
  return `/cotacao?${p}`
}
/** Vai para as observações da cotação nova. */
export function obsCotacao(m: Pick<MsgAberta, 'empresa' | 'cnpj' | 'de' | 'contato' | 'dados' | 'resumo'>): string {
  const { tem } = dadosDaCarga(m.dados)
  return [`Pedido por e-mail: ${m.empresa ?? nomeDe(m.de)}${m.cnpj ? ` (CNPJ ${m.cnpj})` : ''}`, `Contato: ${[nomeDe(m.de), m.contato].filter(Boolean).join(', ')}`, ...tem.map((t) => `${t.nome}: ${t.valor}`), m.resumo].filter(Boolean).join('. ').slice(0, 1000)
}

export type Escrita = { responder_a: string | null; rascunho: string | null; para: string; cc: string; assunto: string; corpo: string; anexos: AnexoCaixa[] }
export const VAZIA: Escrita = { responder_a: null, rascunho: null, para: '', cc: '', assunto: '', corpo: '', anexos: [] }
const semPrefixo = (s: string) => s.replace(/^((re|res|enc|fwd?):\s*)+/i, '').trim()
export function responder(m: MsgAberta): Escrita {
  if (m.rascunho) return { responder_a: m.id, rascunho: m.rascunho.id, para: m.rascunho.para, cc: m.rascunho.cc ?? '', assunto: m.rascunho.assunto, corpo: m.rascunho.corpo ?? '', anexos: m.rascunho.anexos ?? [] }
  return { responder_a: m.id, rascunho: null, para: m.contato ?? '', cc: '', assunto: `Re: ${semPrefixo(m.assunto)}`, corpo: m.sugestao ?? '', anexos: [] }
}
export function encaminhar(m: MsgAberta): Escrita {
  return { ...VAZIA, assunto: `Enc: ${semPrefixo(m.assunto)}`, corpo: `\n\n---- Mensagem encaminhada ----\nDe: ${m.de}\nAssunto: ${m.assunto}\n\n${m.corpo ?? ''}`.slice(0, 7900) }
}
/** Retomar um rascunho ou tentar de novo um e-mail que não saiu. */
export const retomar = (m: MsgAberta): Escrita => ({ responder_a: m.responder_a, rascunho: m.pasta === 'rascunhos' ? m.id : null, para: m.para, cc: m.cc ?? '', assunto: m.assunto, corpo: m.corpo ?? '', anexos: m.anexos.filter((a) => a.caminho) })
export const listaEmails = (s: string) => s.split(/[,;\s]+/).filter(Boolean)
export function travaEscrita(e: Pick<Escrita, 'para' | 'cc' | 'assunto' | 'corpo'>): string | null {
  const para = listaEmails(e.para), todos = [...para, ...listaEmails(e.cc)]
  if (!para.length) return 'Preencha para quem vai.'
  const ruim = todos.find((x) => !/^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$/.test(x))
  if (ruim) return `Confira o e-mail ${ruim}.`
  if (todos.length > 5) return 'No máximo 5 destinatários por e-mail.'
  if (e.assunto.trim().length < 3) return 'Escreva o assunto.'
  if (e.corpo.trim().length < 10) return 'Escreva o texto.'
  return null
}
export const MAX_ANEXOS = 10, MAX_ANEXOS_BYTES = 15 * 1024 * 1024
/** Confere os arquivos escolhidos antes de subir (o banco confere de novo no envio). */
export function travaAnexos(ja: Pick<AnexoCaixa, 'tamanho'>[], novos: { name: string; size: number }[]): string | null {
  if (ja.length + novos.length > MAX_ANEXOS) return `No máximo ${MAX_ANEXOS} anexos por e-mail.`
  const perigoso = novos.find((f) => /\.(exe|bat|cmd|com|scr|js|vbs|msi|jar|ps1)$/i.test(f.name))
  if (perigoso) return `O arquivo ${perigoso.name} seria barrado pelo e-mail do cliente.`
  if (novos.some((f) => f.size === 0)) return 'Esse arquivo está vazio.'
  if ([...ja.map((a) => a.tamanho ?? 0), ...novos.map((f) => f.size)].reduce((a, b) => a + b, 0) > MAX_ANEXOS_BYTES) return 'Os anexos passam de 15 MB. Tire algum ou mande um link.'
  return null
}
export const tamanhoLegivel = (b?: number) => (!b ? '' : b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1).replace('.', ',')} MB`)
export function fraseAprendizado(r: ResumoIa): string {
  if (!r.respostas && !r.correcoes) return 'A IA ainda não aprendeu nada aqui. Ela começa com a primeira resposta que você mandar.'
  const pct = r.respostas ? Math.round((r.sem_mudar / r.respostas) * 100) : 0
  return [r.respostas && `Aprendeu com ${r.respostas} ${r.respostas === 1 ? 'resposta' : 'respostas'} em 90 dias. ${pct}% saíram do jeito que ela escreveu.`, r.correcoes && `Você corrigiu ${r.correcoes} ${r.correcoes === 1 ? 'classificação' : 'classificações'}.`].filter(Boolean).join(' ')
}
