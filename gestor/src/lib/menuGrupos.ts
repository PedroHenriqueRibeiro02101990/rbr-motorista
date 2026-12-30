import { podeVerNoMenu } from './menuPorPapel.ts'

// Menu novo (decisões de 27/11): Início | Comercial | Operações | Fiscal | Financeiro | Cadastros.
// Saíram do menu e do sistema: Serviços (a margem foi para o Relatório comercial), Mais, Pré-cotação, Fila do dia, Jornada,
// Alterações e Metas (telas apagadas; os dados no banco continuam). Busca fica só na barra de cima e Avisos só no sino.
export type ItemMenu = { to: string; label: string; tambem?: string[] }
export type GrupoMenu = { id: string; label: string; itens: ItemMenu[] }

export type ExtrasMenu = {
  trabalho?: { visivel: boolean; emTeste: boolean; prospeccao?: boolean }
}

export function montarMenu(papel: string | null | undefined, extras: ExtrasMenu = {}): GrupoMenu[] {
  const { trabalho } = extras
  const grupos: GrupoMenu[] = [
    { id: 'inicio', label: 'Início', itens: [{ to: '/', label: 'Início' }] },
    {
      id: 'comercial',
      label: 'Comercial',
      itens: [
        // Decisão do Pedro (21/12): Comercial = Quadro, Cotações, Relatório (mais Prospecção e Conversas quando liberados).
        // Cliente não é mais item do menu: fica só em Cadastros e aparece na cotação e no Quadro.
        { to: '/quadros?q=comercial', label: 'Quadro', tambem: ['/cotacao'] },
        ...(trabalho?.visivel ? [...(trabalho.prospeccao !== false ? [{ to: '/prospeccao', label: 'Prospecção' }] : []), { to: '/conversas', label: 'Conversas' }] : []),
        { to: '/quadros?q=comercial&vista=lista', label: 'Cotações', tambem: ['/cotacao'] },
        { to: '/relatorio-comercial', label: 'Relatório' },
      ],
    },
    {
      id: 'operacoes',
      label: 'Operações',
      itens: [
        // Decisão do Pedro (22/12): Operações é uma tela só (Quadro ou Lista, alternador na tela) e Risco sai do menu (a rota continua).
        { to: '/operacoes', label: 'Operações' },
        { to: '/mapa', label: 'Mapa' },
      ],
    },
    {
      id: 'fiscal',
      label: 'Fiscal',
      itens: [
        // Decisão do Pedro (22/12): Saúde fiscal e parâmetros saem do menu e ficam em Configurações (engrenagem).
        { to: '/fiscal', label: 'Fiscal' },
      ],
    },
    {
      id: 'financeiro',
      label: 'Financeiro',
      itens: [
        { to: '/financeiro', label: 'Financeiro' },
        // Notas dos parceiros virou uma aba do Financeiro.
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
  // A Prospecção é decidida pelo banco (extras); Radar, Robôs e Para ligar agora ficam dentro dela, na aba Controle (só gestor).
  const decididoFora = new Set(['/prospeccao', '/conversas'])
  const pode = (i: ItemMenu) =>
    decididoFora.has(i.to) ||
    (podeVerNoMenu(papel, caminho(i.to)) && (i.tambem ?? []).every((t) => podeVerNoMenu(papel, t)))
  return grupos
    .map((g) => ({ ...g, itens: g.itens.filter((i) => pode(i)) }))
    .filter((g) => g.itens.length > 0)
}

export function caminho(to: string): string {
  return to.split('?')[0]
}

// Um item está ativo quando o endereço bate e, se o item tem filtro (?q=comercial), o filtro também bate.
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

// Qual item do grupo acende: o mais específico (com filtro) ganha do genérico (/quadros?q=comercial&vista=lista vs /quadros?q=comercial).
export function itemAtivoDoGrupo(g: GrupoMenu, pathname: string, search: string): ItemMenu | null {
  const ativos = g.itens.filter((i) => itemAtivo(i.to, pathname, search) || (i.tambem ?? []).some((t) => itemAtivo(t, pathname, search)))
  if (ativos.length === 0) return null
  return ativos.sort((a, b) => b.to.length - a.to.length)[0]
}
