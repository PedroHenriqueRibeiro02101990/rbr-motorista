// Plano B da Calculadora: roda a MESMA função de cálculo da cotação (calcularCotacaoRota, de supabase/functions/_shared)
// aqui no celular, com o login da pessoa, quando a função do servidor responde "desligado" (trava da Repom desligada).
// Sai km (OSRM), piso ANTT (tabela do banco) e a referência de venda pela mesma precificação; o pedágio NÃO é consultado
// (fica para digitar). Nada é gravado. Quando a Repom for ligada, a função do servidor volta a responder e isto não roda.
import type { SupabaseClient } from '@supabase/supabase-js'
import { calcularCotacaoRota, type CidadeResolvida, type DepsCotacaoRota, type PontoCidade } from '../../../supabase/functions/_shared/cotacaoRota.ts'
import type { Entrada, Resposta } from './modelo.ts'
import { TABELA_CALCULADORA } from './modelo.ts'

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase()
function amostrar(c: [number, number][], max = 60): [number, number][] {
  if (c.length <= max) return c
  const passo = (c.length - 1) / (max - 1)
  return Array.from({ length: max }, (_, i) => c[Math.round(i * passo)])
}

export function depsNoCelular(sb: SupabaseClient, f: typeof fetch = fetch): Omit<DepsCotacaoRota, 'parametros'> {
  return {
    hoje: new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10),
    ambiente: 'prd', // não há pedágio de teste aqui: o pedágio é digitado
    async resolverCidade(c: PontoCidade): Promise<CidadeResolvida | null> {
      let q = sb.from('municipios_coordenadas').select('codigo_ibge, lat, lng').eq('uf', c.uf.toUpperCase())
      q = c.ibge ? q.eq('codigo_ibge', c.ibge) : q.eq('nome_norm', semAcento(c.cidade))
      const { data } = await q.limit(1).maybeSingle()
      const d = data as { codigo_ibge: string; lat: number; lng: number } | null
      return d ? { ibge: String(d.codigo_ibge), lat: Number(d.lat), lon: Number(d.lng) } : null
    },
    async osrm(o, d) {
      const r = await f(`https://router.project-osrm.org/route/v1/driving/${o.lon},${o.lat};${d.lon},${d.lat}?overview=simplified&geometries=geojson`, { signal: AbortSignal.timeout(20_000) })
      if (!r.ok) return null
      const rota = (await r.json())?.routes?.[0]
      if (!rota) return null
      const coords = (rota.geometry?.coordinates ?? []) as [number, number][]
      return { km: rota.distance / 1000, horas: rota.duration / 3600, geometria: coords.length ? amostrar(coords) : undefined }
    },
    async coeficiente(tabela, tipo, eixos, data) {
      const { data: c } = await sb.from('piso_antt_coeficientes').select('ccd_por_km, cc_fixo, data_vigencia, fonte, a_confirmar')
        .eq('tabela', tabela).eq('tipo_carga', tipo).eq('eixos', eixos).lte('data_vigencia', data).order('data_vigencia', { ascending: false }).limit(1).maybeSingle()
      const x = c as { ccd_por_km: number; cc_fixo: number; data_vigencia: string; fonte: string | null; a_confirmar: boolean | null } | null
      return x ? { ccd: Number(x.ccd_por_km), cc: Number(x.cc_fixo), vigencia: x.data_vigencia, fonte: x.fonte, aConfirmar: x.a_confirmar === true } : null
    },
    async pedagio() { return { ok: false, erro: 'Pedágio automático desligado. Digite o valor.' } },
  }
}

export async function calcularNoCelular(e: Entrada, sb: SupabaseClient): Promise<Resposta> {
  const { data: params } = await sb.from('parametros_sistema').select('chave, valor').in('chave', ['aliquota_imposto_cotacao_padrao', 'margem_cotacao_min', 'piso_antt_retorno_vazio_fator'])
  const par = (k: string) => { const v = (params as { chave: string; valor: string | null }[] | null)?.find((x) => x.chave === k)?.valor; return v == null || v === '' ? null : Number(v) }
  const parametros = { aliquota: par('aliquota_imposto_cotacao_padrao') ?? 0.06, margemMin: par('margem_cotacao_min') ?? 0.26, fatorRetornoVazio: par('piso_antt_retorno_vazio_fator') }
  const r = await calcularCotacaoRota({ origem: e.origem, destino: e.destino, tipoCarga: e.tipoCarga, eixos: e.eixos, tabela: TABELA_CALCULADORA, incluirVolta: e.incluirVolta }, { ...depsNoCelular(sb), parametros })
  r.pedagioErro = 'Pedágio automático ainda desligado. Digite o valor abaixo.'
  return { ...r, emTeste: false, parametrosReferencia: { aliquota: parametros.aliquota, margemMin: parametros.margemMin } }
}
