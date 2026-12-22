// O que falta para a carga andar, do motorista alocado até a baixa: sempre UMA ação, tirada da posição real.
// Existe porque a carga parava depois do último documento: ninguém liberava, mandava o link nem cobrava o canhoto. Regras puras.
import type { PosicaoOperacao } from './quadros.ts'

export type AcaoContinuar = 'datas' | 'link' | 'liberar' | 'liberar_e_link' | 'esperar' | 'canhoto' | 'baixa'
export interface Continuar { acao: AcaoContinuar; titulo: string; texto: string; botao: string | null; /** para a lista de pendências do Início */ resumo: string }

export interface LinkContinuar { ultima_abertura_em?: string | null; cheguei_em?: string | null }

export function continuarCarga(pos: PosicaoOperacao | null, link: LinkContinuar | null): Continuar | null {
  if (!pos) return null
  const c = pos.coluna
  if (c === 'aguardando_canhoto') return { acao: 'canhoto', titulo: 'Entregue. Falta a foto do canhoto', texto: 'Cobre o motorista no WhatsApp. Se ele mandou a foto por lá, coloque aqui.', botao: 'Cobrar o canhoto', resumo: 'cobrar o canhoto' }
  if (c === 'trava_baixa') return { acao: 'baixa', titulo: 'Canhoto recebido. Falta finalizar a viagem', texto: 'Encerra o MDF-e e o CIOT, e a carga sai da fila.', botao: null, resumo: 'finalizar a viagem' }
  // As datas vêm antes do link e da liberação: depois que o motorista sai, ninguém volta para preencher.
  if (pos.semDatas && (pos.retomar || c === 'alocado' || c === 'trava_saida')) return { acao: 'datas', titulo: 'Quando coleta e quando entrega?', texto: 'Preencha para poder mandar o link e liberar o motorista. O CIOT usa essas datas.', botao: null, resumo: 'preencher a coleta e a entrega' }
  if (pos.retomar) return link
    ? { acao: 'liberar', titulo: 'Documentos prontos. Falta liberar a carga', texto: 'O motorista já tem o link: ao liberar, a página dele avisa que pode seguir.', botao: 'Liberar a carga', resumo: 'documentos prontos, falta liberar' }
    : { acao: 'liberar_e_link', titulo: 'Documentos prontos. Falta liberar e avisar o motorista', texto: 'Um toque libera a carga e abre o WhatsApp dele com o link da viagem.', botao: 'Liberar e mandar o link', resumo: 'documentos prontos, falta liberar e mandar o link' }
  if (!['alocado', 'trava_saida', 'liberado', 'carregando', 'transito'].includes(c)) return null
  if (!link) return { acao: 'link', titulo: 'Mande o link da viagem ao motorista', texto: 'Mande antes de ele carregar. É por ali que ele avisa que chegou, manda as fotos e o status anda sozinho.', botao: 'Mandar o link no WhatsApp', resumo: 'mandar o link ao motorista' }
  return { acao: 'esperar', titulo: pos.toque ?? (link.ultima_abertura_em ? 'O motorista já abriu o link' : 'Link enviado. O motorista ainda não abriu'), texto: 'O status muda sozinho a cada toque dele.', botao: null, resumo: '' }
}

/** Se o motorista ficou sem internet, a equipe marca o próximo passo por ele. */
export function marcarPorEle(status: string): { status: 'carregando' | 'em_transito' | 'entregue'; rotulo: string } | null {
  if (status === 'liberada_coleta') return { status: 'carregando', rotulo: 'Chegou para carregar' }
  if (status === 'carregando') return { status: 'em_transito', rotulo: 'Saiu carregado' }
  if (status === 'em_transito' || status === 'em_viagem') return { status: 'entregue', rotulo: 'Entregou' }
  return null
}
