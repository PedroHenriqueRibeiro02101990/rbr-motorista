// Cadastro na Repom (contratado, motorista, veículo): a Repom exige os três ANTES do contrato (guia 3.0, seções 2 a 4 em docs/repom/ESPECIFICACAO-FRETE.md).
// Só monta os corpos e diz o que falta; criar, consultar, alterar e bloquear são feitos pela função repom-frete (ação "cadastro"), travada por REPOM_API_LIBERADA.
// Sem React e sem rede: node --test gestor/test/repomCadastro.test.ts
const dig = (v: unknown) => String(v ?? '').replace(/\D/g, '')

export type PessoaRepom = {
  nome?: string | null; cpf?: string | null; cnpj?: string | null; cnh_numero_registro?: string | null; data_nascimento?: string | null; genero?: string | null
  rg_numero?: string | null; rg_orgao_emissor?: string | null; rg_uf?: string | null; numero_dependentes?: number | null; celular?: string | null
  cep?: string | null; logradouro?: string | null; numero_endereco?: string | null; rntrc_numero?: string | null; optante_simples_nacional?: boolean | null; email?: string | null
}
export type VeiculoRepomCad = { placa?: string | null; quantidade_eixos?: number | null; tipo_veiculo?: string | null }
/** O que o cadastro do sistema ainda não guarda e a Repom pede: a pessoa digita na hora (não é gravado no cadastro). */
export type ExtrasRepom = { nit?: string; bairro?: string }
export type Montado = { corpo: Record<string, unknown> | null; chave: string; faltas: string[] }

const telefone = (c: string | null | undefined) => {
  const n = dig(c)
  return n.length >= 10 ? [{ AreaCode: Number(n.slice(0, 2)), Number: Number(n.slice(2)), Preferential: true, TypeId: 'Cell' }] : []
}
const generoRepom = (g: string | null | undefined) => (/^f/i.test(g ?? '') ? 'Female' : /^m/i.test(g ?? '') ? 'Male' : 'Uninformed')
const nascimento = (d: string | null | undefined) => (d && !Number.isNaN(new Date(d).getTime()) ? new Date(`${String(d).slice(0, 10)}T12:00:00Z`).toISOString() : null)
function endereco(p: PessoaRepom, x: ExtrasRepom) {
  return dig(p.cep).length === 8 && p.logradouro ? { Street: p.logradouro, Number: p.numero_endereco ?? 'S/N', Neighborhood: x.bairro?.trim() || undefined, ZipCode: Number(dig(p.cep)) } : undefined
}

export function montarContratadoRepom(p: PessoaRepom, x: ExtrasRepom = {}): Montado {
  const cnpj = dig(p.cnpj); const cpf = dig(p.cpf)
  const pj = cnpj.length === 14
  const doc = pj ? cnpj : cpf
  const f: string[] = []
  if (doc.length !== (pj ? 14 : 11)) f.push('CPF ou CNPJ do contratado.')
  if (!p.nome?.trim()) f.push('Nome do contratado.')
  if (dig(p.rntrc_numero).length < 8) f.push('RNTRC do contratado (8 dígitos, ativo na ANTT).')
  if (!telefone(p.celular).length) f.push('Telefone com DDD.')
  if (pj) {
    if (p.optante_simples_nacional == null) f.push('Se é optante pelo Simples Nacional.')
  } else {
    if (!nascimento(p.data_nascimento)) f.push('Data de nascimento.')
    if (p.numero_dependentes == null) f.push('Número de dependentes.')
    if (!dig(x.nit)) f.push('NIT/INSS do contratado (a Repom pede; o cadastro ainda não guarda).')
    if (!p.rg_numero) f.push('RG.')
  }
  if (f.length) return { corpo: null, chave: doc, faltas: f }
  return {
    chave: doc, faltas: [],
    corpo: {
      Country: 'Brazil', HiredType: pj ? 'Company' : 'Person', NationalId: Number(doc), ...(p.email ? { Email: p.email } : {}), Phones: telefone(p.celular),
      BrazilianSettings: { RNTRC: Number(dig(p.rntrc_numero)), ...(pj ? { HiredPessoaJuridica: { NomeFantasia: p.nome!.trim(), OptanteSimplesNacional: !!p.optante_simples_nacional } } : { HiredPessoaFisica: { INSS: Number(dig(x.nit)), RG: p.rg_numero } }) },
      ...(endereco(p, x) ? { Address: endereco(p, x) } : {}),
      ...(pj ? { CompanyInformation: { CompanyName: p.nome!.trim() } } : { HiredPersonalInformation: { Name: p.nome!.trim(), BirthDate: nascimento(p.data_nascimento), LegalDependents: p.numero_dependentes, Gender: generoRepom(p.genero) } }),
    },
  }
}

export function montarMotoristaRepom(p: PessoaRepom, x: ExtrasRepom = {}): Montado {
  const cpf = dig(p.cpf)
  const f: string[] = []
  if (cpf.length !== 11) f.push('CPF do motorista.')
  if (!p.nome?.trim()) f.push('Nome do motorista.')
  if (!dig(p.cnh_numero_registro)) f.push('Número da CNH.')
  if (!nascimento(p.data_nascimento)) f.push('Data de nascimento.')
  if (!p.genero) f.push('Gênero (M ou F).')
  if (!telefone(p.celular).length) f.push('Telefone com DDD.')
  if (f.length) return { corpo: null, chave: cpf, faltas: f }
  return {
    chave: cpf, faltas: [],
    corpo: {
      Country: 'Brazil', NationalId: Number(cpf), DriverLicenseNumber: Number(dig(p.cnh_numero_registro)), Phones: telefone(p.celular),
      DriverPersonalInformation: { BirthDate: nascimento(p.data_nascimento), Name: p.nome!.trim(), Gender: generoRepom(p.genero) },
      ...(endereco(p, x) ? { Address: endereco(p, x) } : {}),
    },
  }
}

export function montarVeiculoRepom(v: VeiculoRepomCad, titular: PessoaRepom | null, implemento: boolean): Montado {
  const placa = String(v.placa ?? '').replace(/\W/g, '').toUpperCase()
  const doc = dig(titular?.cnpj) || dig(titular?.cpf)
  const f: string[] = []
  if (placa.length !== 7) f.push('Placa.')
  if (!v.quantidade_eixos || v.quantidade_eixos < 1 || v.quantidade_eixos > 10) f.push('Quantidade de eixos (de 1 a 10): ela define o valor do vale-pedágio.')
  if (![11, 14].includes(doc.length) || !titular?.nome?.trim()) f.push('Nome e documento do dono do veículo.')
  if (dig(titular?.rntrc_numero).length < 8) f.push('RNTRC do dono do veículo.')
  if (f.length) return { corpo: null, chave: placa, faltas: f }
  const pj = doc.length === 14
  return {
    chave: placa, faltas: [],
    corpo: {
      Country: 'Brazil', LicensePlate: placa, VehicleClassification: implemento ? 'Implement' : 'Traction',
      VehicleCategory: 3 /* comercial pesado: o guia só dá o número (1 passeio, 2 leve, 3 pesado) */, VehicleAxles: `Axle${String(v.quantidade_eixos).padStart(2, '0')}`,
      VehicleOwner: { Country: 'Brazil', NationalId: Number(doc), Type: pj ? 'Company' : 'Person', BrazilianSettings: { RNTRC: Number(dig(titular!.rntrc_numero)), ...(pj ? { VehiclePessoaJuridica: { NomeFantasia: titular!.nome!.trim() } } : {}) }, ...(pj ? {} : { VehiclePersonalInformation: { Name: titular!.nome!.trim() } }) },
    },
  }
}

export type SituacaoCadastro = 'nao_conferido' | 'conferindo' | 'cadastrado' | 'nao_cadastrado' | 'bloqueado' | 'erro'
/** Lê a resposta da consulta (GET /Hired, /Driver, /Vehicle): existe? bloqueado? A Repom devolve `Result` ou 404. */
export function situacaoDaConsulta(r: { ok?: boolean; status?: number | null; dados?: unknown; erro?: string } | null): { situacao: SituacaoCadastro; motivo: string | null } {
  if (!r) return { situacao: 'nao_conferido', motivo: null }
  if (r.status === 404) return { situacao: 'nao_cadastrado', motivo: null }
  if (!r.ok) return { situacao: 'erro', motivo: r.erro ?? 'A Repom não respondeu.' }
  const x = (((r.dados ?? {}) as { Result?: unknown }).Result ?? r.dados ?? {}) as Record<string, unknown>
  if (!x || (typeof x === 'object' && !Object.keys(x).length)) return { situacao: 'nao_cadastrado', motivo: null }
  return x.Locked === true ? { situacao: 'bloqueado', motivo: typeof x.LockedReason === 'string' ? x.LockedReason : null } : { situacao: 'cadastrado', motivo: null }
}
