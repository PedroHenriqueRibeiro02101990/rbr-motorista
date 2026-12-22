// O que falta para a carga andar, do motorista alocado até a baixa: sempre UMA ação, tirada da posição real.
// Existe porque a carga parava depois do último documento: ninguém liberava, mandava o link nem cobrava o canhoto. Regras puras.
import type { PosicaoOperacao } from './quadros.ts'

export type AcaoContinuar = 'datas' | 'link' | 'liberar' | 'liberar_e_link' | 'esperar' | 'sem_link' | 'canhoto' | 'baixa'
export interface Continuar { acao: AcaoContinuar; titulo: string; texto: string; botao: string | null; /** para a lista de pendências do Início */ resumo: string }

export interface LinkContinuar { ultima_abertura_em?: string | null; cheguei_em?: string | null; enviado_em?: string | null; dispensado_em?: string | null }

/** O que mostrar sobre o link: enviado (e se o motorista abriu), dispensado pela equipe, ou nada ainda. */
export function situacaoLink(link: LinkContinuar | null): 'aberto' | 'nao_abriu' | 'dispensado' | null {
  if (!link) return null
  if (link.dispensado_em) return 'dispensado'
  return link.ultima_abertura_em || link.cheguei_em ? 'aberto' : 'nao_abriu'
}

export function continuarCarga(pos: PosicaoOperacao | null, link: LinkContinuar | null): Continuar | null {
  if (!pos) return null
  const c = pos.coluna, sit = situacaoLink(link), enviado = sit === 'aberto' || sit === 'nao_abriu'
  if (c === 'aguardando_canhoto') return { acao: 'canhoto', titulo: 'Entregue. Falta a foto do canhoto', texto: 'Cobre o motorista no WhatsApp. Se ele mandou a foto por lá, coloque aqui.', botao: 'Cobrar o canhoto', resumo: 'cobrar o canhoto' }
  if (c === 'trava_baixa') return { acao: 'baixa', titulo: 'Canhoto recebido. Falta finalizar a viagem', texto: 'Encerra o MDF-e e o CIOT, e a carga sai da fila.', botao: null, resumo: 'finalizar a viagem' }
  // As datas vêm antes do link e da liberação: depois que o motorista sai, ninguém volta para preencher.
  if (pos.semDatas && (pos.retomar || c === 'alocado' || c === 'trava_saida')) return { acao: 'datas', titulo: 'Quando coleta e quando entrega?', texto: 'Preencha para poder mandar o link e liberar o motorista. O CIOT usa essas datas.', botao: null, resumo: 'preencher a coleta e a entrega' }
  if (pos.retomar && sit === 'dispensado') return { acao: 'liberar', titulo: 'Documentos prontos. Falta liberar a carga', texto: 'Esta viagem está sem o link: avise o motorista que ele pode seguir.', botao: 'Liberar a carga', resumo: 'documentos prontos, falta liberar' }
  if (pos.retomar) return enviado
    ? { acao: 'liberar', titulo: 'Documentos prontos. Falta liberar a carga', texto: 'O motorista já tem o link: ao liberar, a página dele avisa que pode seguir.', botao: 'Liberar a carga', resumo: 'documentos prontos, falta liberar' }
    : { acao: 'liberar_e_link', titulo: 'Documentos prontos. Falta liberar e avisar o motorista', texto: 'Um toque libera a carga e abre o WhatsApp dele com o link da viagem.', botao: 'Liberar e mandar o link', resumo: 'documentos prontos, falta liberar e mandar o link' }
  if (!['alocado', 'trava_saida', 'liberado', 'carregando', 'transito'].includes(c)) return null
  // O pedido do link só vale antes de carregar. Com a viagem andando, ou se a equipe dispensou, ele vira opcional e ninguém é cobrado.
  if (!enviado && (sit === 'dispensado' || c === 'carregando' || c === 'transito')) return { acao: 'sem_link', titulo: c === 'transito' ? 'Em viagem, sem o link do motorista' : c === 'carregando' ? 'Carregando, sem o link do motorista' : 'Esta viagem segue sem o link do motorista', texto: 'O link é opcional. Sem ele, a equipe marca os passos por aqui.', botao: null, resumo: '' }
  if (!enviado) return { acao: 'link', titulo: 'Mande o link da viagem ao motorista', texto: 'Mande antes de ele carregar. É por ali que ele avisa que chegou, manda as fotos e o status anda sozinho.', botao: 'Mandar o link no WhatsApp', resumo: 'mandar o link ao motorista' }
  return { acao: 'esperar', titulo: pos.toque ?? (sit === 'aberto' ? 'O motorista já abriu o link' : 'Esperando o motorista abrir o link'), texto: 'O status muda sozinho a cada toque dele.', botao: null, resumo: '' }
}

/** Se o motorista ficou sem internet, a equipe marca o próximo passo por ele. */
export function marcarPorEle(status: string): { status: 'carregando' | 'em_transito' | 'entregue'; rotulo: string } | null {
  if (status === 'liberada_coleta') return { status: 'carregando', rotulo: 'Chegou para carregar' }
  if (status === 'carregando') return { status: 'em_transito', rotulo: 'Saiu carregado' }
  if (status === 'em_transito' || status === 'em_viagem') return { status: 'entregue', rotulo: 'Entregou' }
  return null
}
