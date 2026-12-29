// Explica em português simples por que uma emissão (CT-e, MDF-e, CIOT, vale-pedágio, averbação) travou, como resolver e quem resolve.
// Só leitura da mensagem que já vem gravada em documentacao_operacao.mensagem_erro: não muda nenhuma regra de emissão.
// A mensagem original continua disponível na tela ("Ver a mensagem original"). Catálogo montado com os erros reais do cofre
// (03 Fiscal e regulatório/Erros e lições). Testes: node --test gestor/test/erroFiscal.test.ts

export type QuemResolve = 'eduardo' | 'pedro' | 'contador'

export interface DestinoErro {
  rotulo: string
  /** Caminho dentro do Gestor (react-router). */
  para: string
}

export interface ExplicacaoErro {
  /** Identificador estável (para teste e para o manual). */
  id: string
  titulo: string
  aconteceu: string
  resolver: string[]
  quem: QuemResolve
  /** true = a emissão pode ser tentada de novo logo depois de corrigir; false = não adianta repetir sem corrigir antes. */
  podeTentarDeNovo: boolean
  destino?: DestinoErro
}

export const QUEM_ROTULO: Record<QuemResolve, string> = {
  eduardo: 'Quem resolve: a operação (Eduardo)',
  pedro: 'Quem resolve: o Pedro (avise ele)',
  contador: 'Quem resolve: o contador (Alan)',
}

type Ctx = { operacaoId?: string | null }
interface Regra {
  id: string
  teste: RegExp
  titulo: string
  aconteceu: string
  resolver: string[]
  quem: QuemResolve
  podeTentarDeNovo: boolean
  destino?: (c: Ctx) => DestinoErro | undefined
}

const fiscal = (rotulo: string) => (c: Ctx): DestinoErro | undefined => (c.operacaoId ? { rotulo, para: `/fiscal?op=${c.operacaoId}` } : undefined)
const operacao = (rotulo: string, aba: string) => (c: Ctx): DestinoErro | undefined => (c.operacaoId ? { rotulo, para: `/operacoes?op=${c.operacaoId}&aba=${aba}` } : undefined)
const cadastro = (rotulo: string, aba: string) => (): DestinoErro => ({ rotulo, para: `/cadastros?aba=${aba}` })

// Ordem importa: a primeira regra que bate vence. Mais específicas antes das genéricas.
const REGRAS: Regra[] = [
  {
    id: 'nfe-inexistente-cancelada',
    teste: /\b661\b|nf-?e.{0,40}(cancelad|inexistente|n[aã]o (autorizad|encontrad))|chave.{0,40}n[aã]o (existe|encontrad)/i,
    titulo: 'A nota fiscal do cliente (NF-e) não vale na SEFAZ',
    aconteceu: 'A SEFAZ conferiu a chave da NF-e usada no CT-e e não achou uma nota autorizada: ela foi cancelada, a chave está errada ou é de teste.',
    resolver: [
      'Peça ao cliente a NF-e correta e confirme que ela está autorizada (a chave tem 44 números).',
      'Na operação, troque o XML ou a chave da NF-e pela nota certa.',
      'Volte ao Fiscal e emita o CT-e de novo.',
    ],
    quem: 'eduardo',
    podeTentarDeNovo: false,
    destino: operacao('Abrir a nota e documentos da operação', 'fiscal'),
  },
  {
    id: 'mdfe-aberto',
    teste: /\b611\b|mdf-?e.{0,60}(aberto|n[aã]o encerrad|em aberto)|j[aá] existe.{0,40}mdf-?e/i,
    titulo: 'Já existe um MDF-e aberto para este caminhão',
    aconteceu: 'A SEFAZ só deixa um MDF-e aberto por placa, tipo de emitente e estado de descarga. O de uma viagem anterior ainda não foi encerrado.',
    resolver: [
      'Veja na tela Fiscal qual MDF-e antigo está aberto para essa placa.',
      'Se aquela viagem já terminou, encerre o MDF-e antigo (botão Finalizar viagem).',
      'Volte ao Fiscal, nesta mesma carga, e emita o MDF-e de novo.',
    ],
    quem: 'eduardo',
    podeTentarDeNovo: false,
    destino: fiscal('Abrir o Fiscal desta operação'),
  },
  {
    id: 'cte-valor-vtotdfe',
    teste: /\b531\b|vtotdfe|valor a receber deve ser menor/i,
    titulo: 'O valor a receber do CT-e não bateu com o valor da prestação',
    aconteceu: 'A SEFAZ passou a comparar os dois valores com a regra nova da Reforma Tributária. É um ajuste do sistema, não é erro seu.',
    resolver: [
      'Confira se o valor do frete na cotação é o mesmo que aparece como valor total do serviço.',
      'Se estiver igual, não adianta tentar de novo: chame o Pedro com a operação aberta.',
    ],
    quem: 'pedro',
    podeTentarDeNovo: false,
    destino: fiscal('Abrir o Fiscal desta operação'),
  },
  {
    id: 'cte-ibs-cbs',
    teste: /gtribsn|\bibs\b|\bcbs\b|expected cst|ibscbs|nt 2026/i,
    titulo: 'Erro nos campos novos de imposto (IBS/CBS) do CT-e',
    aconteceu: 'A Reforma Tributária criou campos novos no CT-e para empresas do Simples. Esta rejeição é do desenho desses campos, não de um dado que você digitou.',
    resolver: ['Não tente de novo: repetir gera a mesma rejeição.', 'Chame o Pedro e diga a operação e a hora da tentativa. Ele confere com o contador e o suporte da Focus.'],
    quem: 'pedro',
    podeTentarDeNovo: false,
  },
  {
    id: 'ie-nao-cadastrada',
    teste: /\b230\b|ie do emitente|inscri[cç][aã]o estadual.{0,40}(n[aã]o cadastrad|ainda n[aã]o)/i,
    titulo: 'A Inscrição Estadual da RBR não foi aceita',
    aconteceu: 'A SEFAZ não reconheceu a Inscrição Estadual da RBR para emitir este documento. Costuma ser cadastro no sistema ou na SEFAZ, não da operação.',
    resolver: ['Chame o Pedro: o dado fica nos parâmetros fiscais da RBR e a conferência é com a SEFAZ/contador.'],
    quem: 'pedro',
    podeTentarDeNovo: false,
  },
  {
    id: 'ciot-obrigatorio',
    teste: /\b684\b|\bciot\b.{0,60}(obrigat|exig|n[aã]o informad|faltando|ausente)|exige o ciot/i,
    titulo: 'Falta o CIOT para emitir o MDF-e',
    aconteceu: 'Para motorista autônomo, o MDF-e precisa levar o número do CIOT (contrato de frete). O CIOT ainda não foi emitido ou não está preenchido na operação.',
    resolver: ['No Fiscal, nesta mesma carga, emita o CIOT pela Repom (ou confira se está em “refazer”).', 'Quando o CIOT aparecer como emitido, emita o MDF-e de novo, também no Fiscal.'],
    quem: 'eduardo',
    podeTentarDeNovo: false,
    destino: fiscal('Abrir o CIOT no Fiscal'),
  },
  {
    id: 'vale-pedagio',
    teste: /\b731\b|vale.?ped[aá]gio|\bvpo\b|categcombveic|categoria de combina[cç][aã]o/i,
    titulo: 'Problema com o vale-pedágio (VPO) ou a categoria do veículo',
    aconteceu: 'A SEFAZ pede o vale-pedágio da viagem com a categoria certa para o conjunto (cavalo + carreta). Ele não foi comprado, está sem valor/número ou a categoria não bate com os eixos.',
    resolver: [
      'Confira se o vale-pedágio foi comprado e se o número (IDVPO), o valor e a fornecedora estão preenchidos.',
      'Confira se a carreta está vinculada à operação: cavalo sem reboque também gera esse erro.',
      'Corrija e emita de novo pelo Fiscal. Se continuar, chame o Pedro.',
    ],
    quem: 'eduardo',
    podeTentarDeNovo: false,
    destino: fiscal('Abrir o vale-pedágio no Fiscal'),
  },
  {
    id: 'valor-contrato',
    teste: /\b738\b|valor do contrato|parcelas.{0,40}adiantamento/i,
    titulo: 'O valor do contrato não bate com as parcelas',
    aconteceu: 'A soma do adiantamento e do saldo precisa ser igual ao valor do CIOT na Repom. Hoje a condição de pagamento da operação está com outro valor.',
    resolver: ['Abra a condição de pagamento da operação e ajuste para os valores do contrato do CIOT.', 'Volte ao Fiscal e emita o MDF-e de novo.'],
    quem: 'eduardo',
    podeTentarDeNovo: false,
    destino: operacao('Abrir o financeiro da operação', 'financeiro'),
  },
  {
    id: 'averbacao',
    teste: /\b699\b|averba[cç][aã]o|ap[oó]lice|seguro/i,
    titulo: 'Falta a averbação do seguro',
    aconteceu: 'O CT-e e o MDF-e precisam do número da averbação (seguro da carga). Ele ainda não existe ou a apólice não foi aceita.',
    resolver: ['No Fiscal, confira se o CT-e foi averbado.', 'Se a averbação deu erro, use “Tentar averbar de novo”. Se repetir, chame o Pedro.'],
    quem: 'eduardo',
    podeTentarDeNovo: true,
    destino: fiscal('Abrir o Fiscal desta operação'),
  },
  {
    id: 'pagamento-lotacao',
    teste: /informa[cç][oõ]es de pagamento|destino (do )?pagamento|infbanc/i,
    titulo: 'Falta o destino do pagamento do frete',
    aconteceu: 'Em carga lotação, a SEFAZ exige saber para onde vai o pagamento (Pix, banco ou instituição de pagamento).',
    resolver: ['Preencha o destino do pagamento e a condição de pagamento na operação.', 'Se o frete é pago pela Repom, confira se o CIOT está emitido.'],
    quem: 'eduardo',
    podeTentarDeNovo: false,
    destino: operacao('Abrir o financeiro da operação', 'financeiro'),
  },
  {
    id: 'proprietario-741',
    teste: /\b741\b|contratante/i,
    titulo: 'Contratante do transporte incorreto',
    aconteceu: 'Com veículo de terceiro, a SEFAZ espera a RBR como contratante. O sistema normalmente cuida disso sozinho.',
    resolver: ['Não tente de novo. Chame o Pedro com a operação aberta.'],
    quem: 'pedro',
    podeTentarDeNovo: false,
  },
  {
    id: 'veiculo',
    teste: /\btara\b|rodado|carroceria|reboque|semirreboque|ve[ií]culo|placa|\brntrc\b/i,
    titulo: 'Dado do veículo ou da carreta com problema',
    aconteceu: 'Algum dado do caminhão ou da carreta (tara, capacidade, tipo, placa, RNTRC ou vínculo da carreta) está faltando ou não foi aceito.',
    resolver: [
      'Abra o veículo no cadastro e compare tara e capacidade com o CRLV (tara e capacidade em quilos, não em toneladas).',
      'Se tem carreta, confirme que ela está marcada como reboque e vinculada à operação.',
      'Corrija e emita de novo pelo Fiscal.',
    ],
    quem: 'eduardo',
    podeTentarDeNovo: false,
    destino: cadastro('Abrir os motoristas e veículos', 'motoristas'),
  },
  {
    id: 'motorista-nao-alocado',
    teste: /nenhum (motorista|ve[ií]culo) alocado|motorista sem|sem motorista/i,
    titulo: 'A operação ainda não tem motorista ou veículo',
    aconteceu: 'Sem motorista e veículo definidos não dá para montar o CT-e ou o MDF-e.',
    resolver: ['Aloque o motorista e o veículo na operação.', 'Volte ao Fiscal e emita de novo.'],
    quem: 'eduardo',
    podeTentarDeNovo: false,
    destino: operacao('Abrir motorista e veículo da operação', 'motorista'),
  },
  {
    id: 'nfe-chave-ausente',
    teste: /nf-?e do cliente|sem nf-?e|chave de acesso.{0,40}(inv[aá]lid|44)|grupo documentos transportados/i,
    titulo: 'Falta a NF-e do cliente ou a chave está inválida',
    aconteceu: 'O CT-e precisa citar a NF-e do cliente, com a chave de 44 números correta.',
    resolver: ['Suba o XML da NF-e (ou digite a chave) no bloco de notas da operação.', 'Confira os 44 números e emita de novo pelo Fiscal.'],
    quem: 'eduardo',
    podeTentarDeNovo: false,
    destino: operacao('Abrir a nota e documentos da operação', 'fiscal'),
  },
  {
    id: 'cadastro-rbr-incompleto',
    teste: /parametros_fiscais|respons[aá]vel t[eé]cnico|endere[cç]o do emitente|munic[ií]pio da rbr/i,
    titulo: 'Cadastro fiscal da RBR incompleto',
    aconteceu: 'Falta algum dado fixo da empresa nos parâmetros fiscais (endereço, telefone, IE, RNTRC ou responsável técnico). Isso não é da operação.',
    resolver: ['Chame o Pedro: ele ajusta os parâmetros fiscais uma vez e vale para todas as operações.'],
    quem: 'pedro',
    podeTentarDeNovo: false,
  },
  {
    id: 'cnpj-cep-cadastro',
    teste: /\bcnpj\b.{0,40}(inv[aá]lid|d[ií]gito)|\bcep\b/i,
    titulo: 'CNPJ ou CEP com problema',
    aconteceu: 'Um CNPJ está com dígito verificador errado, ou o CEP do local de carga/descarga não confere com o da nota.',
    resolver: ['Confira o CNPJ e o CEP na cotação e no cadastro do cliente, comparando com a NF-e.', 'Corrija e emita de novo pelo Fiscal.'],
    quem: 'eduardo',
    podeTentarDeNovo: false,
    destino: operacao('Abrir a nota e documentos da operação', 'fiscal'),
  },
  {
    id: 'piso-antt',
    teste: /piso (m[ií]nimo )?antt|abaixo do piso/i,
    titulo: 'O frete do motorista está abaixo do piso mínimo da ANTT',
    aconteceu: 'Por lei, o motorista não pode receber menos que o piso. O CIOT é recusado nesse caso.',
    resolver: ['Ajuste o frete do motorista para pelo menos o piso. Se o valor combinado for esse mesmo, chame o Pedro.'],
    quem: 'pedro',
    podeTentarDeNovo: false,
  },
  {
    id: 'sem-conexao',
    teste: /focus nfe respondeu (50\d|429|408)|timeout|timed out|indispon[ií]vel|sem conex[aã]o|tente novamente em alguns minutos|erro interno/i,
    titulo: 'O serviço de emissão não respondeu',
    aconteceu: 'O erro foi do lado do serviço (Focus, Repom ou internet), não dos seus dados. Nada foi emitido.',
    resolver: ['Espere uns 5 minutos e tente de novo. O sistema confere antes, então não emite em duplicidade.', 'Se falhar 3 vezes seguidas, chame o Pedro.'],
    quem: 'eduardo',
    podeTentarDeNovo: true,
  },
]

const GENERICA: Omit<ExplicacaoErro, 'destino'> = {
  id: 'desconhecido',
  titulo: 'A emissão foi recusada',
  aconteceu: 'O órgão ou o sistema recusou o documento por um motivo que ainda não está no nosso guia.',
  resolver: ['Leia a mensagem original abaixo e confira os dados citados nela.', 'Se não ficar claro, mande para o Pedro o número da operação e esta mensagem (um print da tela basta).'],
  quem: 'pedro',
  podeTentarDeNovo: false,
}

/** Devolve a explicação para a mensagem gravada no documento, ou null se não houver mensagem. */
export function explicarErroFiscal(mensagem: string | null | undefined, ctx: Ctx = {}): ExplicacaoErro | null {
  const texto = (mensagem ?? '').trim()
  if (!texto) return null
  for (const r of REGRAS) {
    if (r.teste.test(texto)) {
      return { id: r.id, titulo: r.titulo, aconteceu: r.aconteceu, resolver: r.resolver, quem: r.quem, podeTentarDeNovo: r.podeTentarDeNovo, destino: r.destino?.(ctx) }
    }
  }
  return { ...GENERICA, destino: ctx.operacaoId ? { rotulo: 'Abrir o Fiscal desta operação', para: `/fiscal?op=${ctx.operacaoId}` } : undefined }
}
