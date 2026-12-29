import { supabase } from '@rbr/shared/supabaseClient'
import type { RegraFiscal } from '../components/operacao/RegrasFiscais'
import { mensagemClara } from './mensagemClara'

// Chamadas de emissão usadas pela tela Fiscal e pela Operação: as mesmas funções do servidor, que conferem tudo e decidem.
export type TipoEmissao = 'cte' | 'mdfe' | 'nfse'
export const NOME_DOC: Record<TipoEmissao, string> = { cte: 'CT-e', mdfe: 'MDF-e', nfse: 'NFS-e' }
const FUNCAO: Record<TipoEmissao, string> = { cte: 'emitir-cte', mdfe: 'emitir-mdfe', nfse: 'emitir-nfse-intramunicipal' }

/** Resposta das funções emitir-cte / emitir-mdfe / emitir-nfse-intramunicipal. */
export type RespostaEmissao = {
  sucesso: boolean
  bloqueado?: boolean
  motivos?: string[]
  avisos?: string[]
  regras?: RegraFiscal[]
  erro?: string
  referencia?: string
  status?: string
  aviso?: string
}
export type DetalheErro = { erro?: string; motivos?: string[]; avisos?: string[]; regras?: RegraFiscal[] }

// supabase-js, quando a Edge Function responde 4xx/5xx, devolve { data: null, error: FunctionsHttpError }. O corpo JSON que a
// função devolveu (com `erro`/`motivos`) está em `error.context`, o Response cru da chamada. Formato inesperado cai na mensagem
// clara, sem nunca derrubar a tela.
export async function extrairDetalheErroInvoke(error: unknown): Promise<DetalheErro> {
  try {
    const context = (error as { context?: unknown } | null | undefined)?.context
    const corpo = context && typeof (context as Response).json === 'function' ? await (context as Response).json() : context
    if (corpo && typeof corpo === 'object') {
      const b = corpo as DetalheErro
      if (b.erro || (b.motivos && b.motivos.length > 0)) return { erro: b.erro, motivos: b.motivos, avisos: b.avisos, regras: b.regras }
    }
  } catch {
    // Corpo não veio como JSON válido (ou já tinha sido lido): cai na mensagem abaixo.
  }
  return { erro: mensagemClara(error, 'Não consegui falar com o servidor. Tente de novo em instantes.') }
}

/** Emite um documento. `erro` quando não saiu; `avisos` são as regras da RBR em aberto de uma emissão que deu certo. Nunca lança. */
export async function emitirDocumentoFiscal(operacaoId: string, tipo: TipoEmissao): Promise<{ erro: DetalheErro | null; avisos: RegraFiscal[] }> {
  try {
    const { data, error } = await supabase.functions.invoke<RespostaEmissao>(FUNCAO[tipo], { body: { operacao_id: operacaoId } })
    if (error) return { erro: await extrairDetalheErroInvoke(error), avisos: [] }
    if (!data || data.sucesso === false) return { erro: { erro: data?.erro, motivos: data?.motivos, avisos: data?.avisos, regras: data?.regras }, avisos: [] }
    return { erro: null, avisos: (data.regras ?? []).filter((r) => r.tipo === 'aviso' && r.origem === 'rbr') }
  } catch (e) {
    return { erro: { erro: mensagemClara(e, 'Não consegui emitir o documento agora. Tente de novo.') }, avisos: [] }
  }
}

/** Averbação do seguro (RCTR-C): envia o XML do CT-e autorizado à NS Tech/Averba. Nunca lança. */
export async function averbarCteDaOperacao(operacaoId: string): Promise<{ erro: DetalheErro | null; texto: string }> {
  try {
    const { data, error } = await supabase.functions.invoke<{ sucesso: boolean; erro?: string; motivos?: string[]; numero_averbacao?: string | null }>('enviar-averbacao', { body: { operacao_id: operacaoId } })
    if (error) return { erro: await extrairDetalheErroInvoke(error), texto: '' }
    if (data && data.sucesso === false) return { erro: { erro: data.erro, motivos: data.motivos }, texto: '' }
    return { erro: null, texto: data?.sucesso && !data.numero_averbacao ? 'Averbação enviada. A Averba não devolveu o número: confira a resposta e digite o número na conferência do MDF-e.' : 'CT-e averbado.' }
  } catch (e) {
    return { erro: { erro: mensagemClara(e, 'Não consegui enviar a averbação agora. Tente de novo.') }, texto: '' }
  }
}

export async function respostaDaAverba(operacaoId: string): Promise<string> {
  const { data } = await supabase.from('documentacao_operacao').select('payload_resposta').eq('operacao_id', operacaoId).eq('tipo', 'atm').maybeSingle()
  return JSON.stringify(data?.payload_resposta ?? null, null, 2)
}
