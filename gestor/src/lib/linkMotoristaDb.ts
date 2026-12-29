// Link do motorista: gerar e abrir o WhatsApp dele com a mensagem pronta. Usado na Operação e no Fiscal.
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '@rbr/shared/supabaseClient'
import { avisarMudanca } from './aoVivo'
import { linkWhatsApp, montarMensagemLink, primeiroNome } from './linkMotorista'

const db = supabase as unknown as SupabaseClient // obter_link_motorista ainda não está nos tipos gerados

const PREVIA = import.meta.env.VITE_DEMO === 'true'

export const urlDoLink = (codigo: string) => `${window.location.origin}/v/${codigo}`

export async function obterCodigo(operacaoId: string): Promise<string> {
  const { data, error } = await db.rpc('obter_link_motorista', { p_operacao_id: operacaoId })
  if (error || !data) throw new Error(error?.message ?? 'Não consegui gerar o link agora.')
  avisarMudanca()
  return String(data)
}

/** Chamar dentro do clique: a janela abre já, senão o navegador bloqueia; o endereço vem depois. `antes` roda antes de mandar (ex.: liberar). */
export async function abrirWhatsAppDoMotorista(operacaoId: string, tipo: 'link' | 'canhoto', antes?: () => Promise<void>): Promise<{ semCelular: boolean }> {
  const janela = PREVIA ? null : window.open('', '_blank')
  try {
    await antes?.()
    const codigo = await obterCodigo(operacaoId)
    const { data: o, error } = await supabase.from('operacoes').select('peso_bruto, coleta_prevista, cotacao_id, veiculo_id, pessoa_alocada_id').eq('id', operacaoId).single()
    if (error) throw new Error(error.message)
    const [c, v, p] = await Promise.all([
      o.cotacao_id ? supabase.from('cotacoes').select('cidade_origem, uf_origem, cidade_destino, uf_destino, tipo_carga, nf_produto_predominante, peso_bruto_kg').eq('id', o.cotacao_id).maybeSingle() : null,
      o.veiculo_id ? supabase.from('veiculos').select('placa').eq('id', o.veiculo_id).maybeSingle() : null,
      o.pessoa_alocada_id ? supabase.from('pessoas').select('nome, celular').eq('id', o.pessoa_alocada_id).maybeSingle() : null,
    ])
    const cot = c?.data, link = urlDoLink(codigo), nome = p?.data?.nome ?? null
    const texto = tipo === 'canhoto'
      ? `Oi${nome ? `, ${primeiroNome(nome)}` : ''}! Falta só a foto do canhoto para fechar a viagem e seguir com o seu saldo. É só abrir aqui e tocar no botão: ${link}`
      : montarMensagemLink({
          nome, carga: cot?.nf_produto_predominante || cot?.tipo_carga || null, pesoKg: o.peso_bruto ?? cot?.peso_bruto_kg ?? null,
          coletaCidade: cot?.cidade_origem ?? null, coletaUf: cot?.uf_origem ?? null, coletaPrevista: o.coleta_prevista,
          entregaCidade: cot?.cidade_destino ?? null, entregaUf: cot?.uf_destino ?? null, placa: v?.data?.placa ?? null, link,
        })
    const url = linkWhatsApp(p?.data?.celular, texto)
    if (PREVIA) return { semCelular: false }
    if (janela) janela.location.href = url
    else window.location.href = url
    return { semCelular: !p?.data?.celular }
  } catch (e) {
    janela?.close()
    throw e
  }
}
