// Alocar o motorista em um passo só: quem pode ir, em que ordem aparece e qual carreta já vem marcada.
// Só informa e ordena; quem decide é a Operação. Funções puras (node --test gestor/test/alocacao.test.ts).
export interface VeiculoAloc {
  id: string; placa: string; tipo_veiculo?: string | null; titular_id?: string | null; e_reboque?: boolean | null; aprovacao_status?: string | null
  rntrc_status?: string | null; tara_kg?: number | null; capacidade_carga?: number | null; crlv_exercicio?: number | null; seguro_veiculo_vencimento?: string | null
  rastreador_tipo?: string | null; rastreador_ativo?: boolean | null; tipo_carroceria?: string | null
}
export interface PessoaAloc {
  id: string; nome: string; papel?: string | null; titular_id?: string | null; aprovacao_status?: string | null; rntrc_status?: string | null; cnh_validade?: string | null
  cpf?: string | null; data_nascimento?: string | null; pix?: string | null; status_online?: boolean | null; cidade?: string | null; uf?: string | null; celular?: string | null
}
export interface ViagemFeita { veiculo_id: string | null; pessoa_alocada_id: string | null; created_at: string; carretas: string[]; cidade_origem?: string | null; cidade_destino?: string | null }
export interface CargaAloc { peso?: number | null; cidadeOrigem?: string | null; ufOrigem?: string | null; cidadeDestino?: string | null; satelite?: boolean }
export interface Candidato<V extends VeiculoAloc = VeiculoAloc, P extends PessoaAloc = PessoaAloc> {
  chave: string; veiculo: V; pessoa: P; titular: P | null
  faltas: string[]
  viagens: number; ultima: string | null; mesmaRota: boolean; perto: boolean
  /** carretas que podem ir com o cavalo, a mais provável primeiro; vazio quando não é cavalo */
  carretas: V[]; carretaSugerida: string | null
}

export const ehCavalo = (v: { tipo_veiculo?: string | null } | null | undefined) => /cavalo/i.test(v?.tipo_veiculo ?? '')
const norm = (s: string | null | undefined) => (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()

export function faltasDoCadastro(v: VeiculoAloc, p: PessoaAloc, titular: PessoaAloc | null, precisaSatelite: boolean, hoje = new Date().toLocaleDateString('sv-SE')): string[] {
  const f: string[] = []
  if (p.aprovacao_status !== 'aprovado') f.push('cadastro do motorista não aprovado')
  if (v.aprovacao_status !== 'aprovado') f.push('veículo não aprovado')
  if ((v.rntrc_status ?? '').toLowerCase() !== 'ativo') f.push('RNTRC do veículo')
  if (titular && (titular.rntrc_status ?? '').toLowerCase() !== 'ativo') f.push('RNTRC do transportador')
  if (!p.cnh_validade || p.cnh_validade < hoje) f.push('CNH vencida ou sem data')
  if (!p.cpf) f.push('CPF do motorista')
  if (!p.data_nascimento) f.push('data de nascimento')
  if (!p.pix) f.push('PIX do motorista')
  if (v.tara_kg == null || v.capacidade_carga == null) f.push('tara e capacidade do veículo')
  if (!v.crlv_exercicio || v.crlv_exercicio < Number(hoje.slice(0, 4)) - 1) f.push('CRLV do exercício')
  if (v.seguro_veiculo_vencimento && v.seguro_veiculo_vencimento < hoje) f.push('seguro do veículo vencido')
  if (precisaSatelite && !(v.rastreador_tipo === 'wialon' && v.rastreador_ativo)) f.push('rastreador por satélite')
  return f
}

/** Sem pendência primeiro; depois quem já fez a rota, quem está na cidade ou no estado da coleta, quem mais carregou com a RBR e quem está online. */
export function montarCandidatos<V extends VeiculoAloc, P extends PessoaAloc>(e: { veiculos: V[]; pessoas: P[]; ocupados: Set<string>; viagens: ViagemFeita[]; carga: CargaAloc; hoje?: string }): Candidato<V, P>[] {
  const porId = new Map(e.pessoas.map((p) => [p.id, p]))
  const reboques = e.veiculos.filter((v) => v.e_reboque)
  const saida: (Candidato<V, P> & { pontos: number })[] = []
  for (const v of e.veiculos.filter((x) => !x.e_reboque)) {
    const titular = porId.get(v.titular_id ?? '') ?? null
    for (const p of e.pessoas.filter((x) => x.id === v.titular_id || (x.papel === 'condutor' && x.titular_id === v.titular_id))) {
      const faltas = faltasDoCadastro(v, p, titular, !!e.carga.satelite, e.hoje)
      if (e.ocupados.has(v.id) || e.ocupados.has(p.id)) faltas.push('em outra carga')
      if (!ehCavalo(v) && v.capacidade_carga && e.carga.peso && e.carga.peso > v.capacidade_carga) faltas.push('carga acima da capacidade')
      const feitas = e.viagens.filter((x) => x.pessoa_alocada_id === p.id).sort((a, b) => b.created_at.localeCompare(a.created_at))
      const mesmaRota = !!e.carga.cidadeOrigem && feitas.some((x) => norm(x.cidade_origem) === norm(e.carga.cidadeOrigem) && norm(x.cidade_destino) === norm(e.carga.cidadeDestino))
      const noEstado = !!p.uf && norm(p.uf) === norm(e.carga.ufOrigem)
      const perto = noEstado && !!p.cidade && norm(p.cidade) === norm(e.carga.cidadeOrigem)
      let carretas: V[] = [], carretaSugerida: string | null = null
      if (ehCavalo(v)) {
        // A última carreta que andou com este cavalo; sem histórico, a do próprio dono quando ele só tem uma.
        const usadas = e.viagens.filter((x) => x.veiculo_id === v.id && x.carretas.length).sort((a, b) => b.created_at.localeCompare(a.created_at))[0]?.carretas ?? []
        const livre = (r: V) => !e.ocupados.has(r.id)
        const doDono = reboques.filter((r) => r.titular_id === v.titular_id)
        const ordem = (r: V) => (usadas.includes(r.id) ? 0 : doDono.includes(r) ? 1 : 2)
        carretas = [...reboques].sort((a, b) => ordem(a) - ordem(b) || a.placa.localeCompare(b.placa))
        const livresDoDono = doDono.filter(livre)
        carretaSugerida = (carretas.find((r) => usadas.includes(r.id) && livre(r)) ?? (livresDoDono.length === 1 ? livresDoDono[0] : undefined))?.id ?? null
      }
      const pontos = -faltas.length * 100 + (mesmaRota ? 30 : 0) + (perto ? 20 : noEstado ? 10 : 0) + Math.min(feitas.length, 10) + (p.status_online ? 5 : 0)
      saida.push({ chave: `${v.id}:${p.id}`, veiculo: v, pessoa: p, titular, faltas, viagens: feitas.length, ultima: feitas[0]?.created_at ?? null, mesmaRota, perto, carretas, carretaSugerida, pontos })
    }
  }
  return saida.sort((a, b) => b.pontos - a.pontos || a.pessoa.nome.localeCompare(b.pessoa.nome))
}

/** Busca por nome, placa (do cavalo ou da carreta), cidade ou tipo do veículo. */
export function buscarCandidatos<V extends VeiculoAloc, P extends PessoaAloc>(lista: Candidato<V, P>[], termo: string): Candidato<V, P>[] {
  const t = norm(termo)
  if (!t) return lista
  const alfa = t.replace(/[^a-z0-9]/g, '')
  return lista.filter((c) => {
    if (norm(`${c.pessoa.nome} ${c.titular?.nome ?? ''} ${c.pessoa.cidade ?? ''} ${c.veiculo.tipo_veiculo ?? ''}`).includes(t)) return true
    const placas = [c.veiculo.placa, c.carretas.find((r) => r.id === c.carretaSugerida)?.placa]
    return alfa.length >= 2 && placas.some((x) => norm(x).replace(/[^a-z0-9]/g, '').includes(alfa))
  })
}
