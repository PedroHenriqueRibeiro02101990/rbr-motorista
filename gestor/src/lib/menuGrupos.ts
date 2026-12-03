import { podeVerNoMenu } from './menuPorPapel.ts'

// Menu novo (decisões de 27/11): Início | Comercial | Operações | Fiscal | Financeiro | Cadastros.
// Sai do menu: Serviços (vira "Funil e margem" dentro do Comercial, só gestor, até as peças boas irem para o lugar certo),
// Mais, Pré-cotação, Fila do dia, Jornada, Alterações, Busca (fica só a barra de cima), Avisos (fica só o sino) e Metas.
// As telas continuam existindo pelo endereço: nada some, só sai do menu.
export type ItemMenu = { to: string; label: string }
export type GrupoMenu = { id: string; label: string; itens: ItemMenu[] }

export type ExtrasMenu = {
  radar?: { visivel: boolean; emTeste: boolean }
  central?: { visivel: boolean; emTeste: boolean; fila: boolean }
}

const emTeste = (rotulo: string, teste: boolean) => (teste ? `${rotulo} (em teste)` : rotulo)

export function montarMenu(papel: string | null | undefined, extras: ExtrasMenu = {}): GrupoMenu[] {
  const gestor = papel === 'gestor_rbr'
  const { radar, central } = extras
  const grupos: GrupoMenu[] = [
    { id: 'inicio', label: 'Início', itens: [{ to: '/', label: 'Início' }] },
    {
      id: 'comercial',
      label: 'Comercial',
      itens: [
        { to: '/cotacao', label: 'Cotações' },
        { to: '/quadros?q=comercial', label: 'Quadro' },
        { to: '/meus-clientes', label: 'Clientes' },
        ...(gestor ? [{ to: '/servicos', label: 'Funil e margem' }] : []),
        { to: '/relatorio-comercial', label: 'Relatório' },
        ...(radar?.visivel ? [{ to: '/radar', label: emTeste('Prospecção', radar.emTeste) }] : []),
        ...(central?.visivel ? [{ to: '/central', label: emTeste('Robôs', central.emTeste) }] : []),
        ...(central?.fila ? [{ to: '/fila-sdr', label: emTeste('Para ligar', central.emTeste) }] : []),
      ],
    },
    {
      id: 'operacoes',
      label: 'Operações',
      itens: [
        { to: '/operacoes', label: 'Operações' },
        { to: '/quadros?q=operacao', label: 'Quadro' },
        { to: '/mapa', label: 'Mapa' },
        { to: '/risco', label: 'Risco' },
      ],
    },
    {
      id: 'fiscal',
      label: 'Fiscal',
      itens: [
        { to: '/fiscal', label: 'Emitir' },
        { to: '/saude-fiscal', label: 'Saúde fiscal' },
        { to: '/fiscal?parametros=1', label: 'Parâmetros' },
      ],
    },
    {
      id: 'financeiro',
      label: 'Financeiro',
      itens: [
        { to: '/financeiro', label: 'Financeiro' },
        { to: '/notas-parceiros', label: 'Notas parceiros' },
      ],
    },
    {
      id: 'cadastros',
      label: 'Cadastros',
      itens: [
        { to: '/cadastros', label: 'Cadastros' },
        { to: '/conformidade', label: 'Conformidade' },
      ],
    },
  ]
  // Radar, Central e Fila do SDR já são decididos pelo banco (extras); o resto segue o menu por papel.
  const decididoFora = new Set(['/radar', '/central', '/fila-sdr'])
  // O Quadro de cada grupo só aparece para quem usa a tela principal do grupo (comercial não ganha o Quadro da Operação).
  const pode = (g: GrupoMenu, i: ItemMenu) =>
    decididoFora.has(i.to) || (podeVerNoMenu(papel, caminho(i.to)) && (caminho(i.to) !== '/quadros' || podeVerNoMenu(papel, caminho(g.itens[0].to))))
  return grupos
    .map((g) => ({ ...g, itens: g.itens.filter((i) => pode(g, i)) }))
    .filter((g) => g.itens.length > 0)
}

export function caminho(to: string): string {
  return to.split('?')[0]
}

// Um item está ativo quando o endereço bate e, se o item tem filtro (?q=operacao), o filtro também bate.
// Sem isso, "Quadro" do Comercial e "Quadro" da Operação acenderiam juntos.
export function itemAtivo(to: string, pathname: string, search: string): boolean {
  const [rota, filtro] = to.split('?')
  const bateRota = rota === '/' ? pathname === '/' : pathname === rota || pathname.startsWith(rota + '/')
  if (!bateRota) return false
  const atual = new URLSearchParams(search)
  if (filtro) {
    for (const [k, v] of new URLSearchParams(filtro)) if (atual.get(k) !== v) return false
    return true
  }
  return true
}

// Qual item do grupo acende: o mais específico (com filtro) ganha do genérico (/fiscal vs /fiscal?parametros=1).
export function itemAtivoDoGrupo(g: GrupoMenu, pathname: string, search: string): ItemMenu | null {
  const ativos = g.itens.filter((i) => itemAtivo(i.to, pathname, search))
  if (ativos.length === 0) return null
  return ativos.sort((a, b) => b.to.length - a.to.length)[0]
}
