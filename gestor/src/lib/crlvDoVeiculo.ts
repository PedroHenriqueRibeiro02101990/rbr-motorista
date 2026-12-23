// CRLV solto no "+ Adicionar veículo" de um motorista já cadastrado: o que foi lido vira os campos do formulário.
// Mesma leitura e mesmas regras do cadastro por documentos (tara nunca é inventada). Testes: node --test gestor/test/crlvDoVeiculo.test.ts
import { montarPayload } from './cadastroPorDocumentos.ts'
import type { Normalizado } from '../../../supabase/functions/_shared/extracao-documentos.ts'

export type CamposCrlv = Partial<Record<'placa' | 'renavam' | 'chassi' | 'marca_modelo' | 'ano' | 'tipo_veiculo' | 'tipo_carroceria' | 'capacidade_carga' | 'tara_kg' | 'quantidade_eixos' | 'uf_licenciamento' | 'crlv_exercicio', string>>
export type VeiculoLido = { campos: CamposCrlv; eReboque: boolean; arquivo: string; donoNome: string | null; donoDocumento: string | null }

const CAMPOS = ['placa', 'renavam', 'chassi', 'marca_modelo', 'ano', 'tipo_veiculo', 'tipo_carroceria', 'capacidade_carga', 'tara_kg', 'quantidade_eixos', 'uf_licenciamento', 'crlv_exercicio'] as const

export function veiculoDoCrlvLido(path: string, normalizado: Normalizado): VeiculoLido | null {
  const p = montarPayload([{ path, tipo: 'crlv', normalizado }])
  const v = p.carreta ?? p.cavalo
  if (!v) return null
  const campos: CamposCrlv = {}
  for (const c of CAMPOS) if (v[c] !== null && v[c] !== undefined && v[c] !== '') campos[c] = String(v[c])
  return {
    campos, eReboque: !!p.carreta, arquivo: String(v.crlv_foto_url),
    donoNome: (v.proprietario_nome as string | null) ?? null, donoDocumento: (v.proprietario_documento as string | null) ?? null,
  }
}

/** Dono do CRLV diferente do motorista: avisa, porque o veículo entra no nome dele. Sem CPF dos dois lados, não acusa. */
export function avisoDeDono(v: VeiculoLido, cpfMotorista: string | null | undefined): string | null {
  const meu = (cpfMotorista ?? '').replace(/\D/g, ''), dono = (v.donoDocumento ?? '').replace(/\W/g, '')
  if (!meu || !dono || meu === dono) return null
  return `No CRLV, o dono é ${v.donoNome ?? 'outra pessoa'}. Se o veículo não for deste motorista, confira o titular antes de salvar.`
}
