// O botão "?" já sabe em que tela a pessoa está: as ideias são da tela e o nome dela vai junto da pergunta.
type Tela = { nome: string; sugestoes: string[] }
const TELAS: [string, Tela][] = [
  ['/prospeccao', { nome: 'Prospecção', sugestoes: ['Como pego empresas no Radar?', 'O que acontece quando marco "Ligar depois"?', 'Quando a empresa sai daqui e vai para Conversas?'] }],
  ['/conversas', { nome: 'Conversas', sugestoes: ['Como faço a cotação a partir de um e-mail?', 'Como corrijo o tipo que a IA escolheu?', 'A IA envia alguma coisa sozinha?'] }],
  ['/cotacao', { nome: 'Cotações', sugestoes: ['Como preencho pelo XML da nota?', 'Como mando a cotação para o cliente?', 'O que acontece quando marco como ganha?'] }],
  ['/quadros', { nome: 'Quadro do Comercial', sugestoes: ['Como mando a carga para a Operação?', 'Por que um cartão muda de coluna sozinho?', 'Como marco uma cotação como perdida?'] }],
  ['/operacoes', { nome: 'Operações', sugestoes: ['Como coloco o motorista na carga?', 'Quando a carga vai para o Fiscal?', 'Como mando o link da viagem ao motorista?'] }],
  ['/fiscal', { nome: 'Fiscal', sugestoes: ['O que falta para emitir o CT-e?', 'Em que ordem saem os documentos?', 'Como encerro o MDF-e?'] }],
  ['/financeiro', { nome: 'Financeiro', sugestoes: ['O que é o caixa projetado?', 'Como crio uma fatura?', 'Como confiro o extrato do banco?'] }],
  ['/cadastros', { nome: 'Cadastros', sugestoes: ['Como cadastro um motorista novo?', 'O que falta para um cadastro ficar aprovado?', 'Como cadastro um cliente pelo CNPJ?'] }],
  ['/configuracoes', { nome: 'Configurações', sugestoes: ['Onde mudo a apólice do seguro?', 'Para que servem os parâmetros fiscais?', 'Como mudo o preço padrão da diária?'] }],
]
export const ajudaDaTela = (pathname: string): Tela => TELAS.find(([r]) => pathname.startsWith(r))?.[1] ?? { nome: 'Início', sugestoes: ['Por onde começo o dia?', 'Como acompanho as viagens?', 'Quando devo liberar um bloqueio fiscal?'] }
