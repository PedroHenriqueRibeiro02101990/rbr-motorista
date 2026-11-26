// Chamadas do gestor à função repom-saldo (só ela fala com a Repom; aqui não há credencial nem segredo).
import { supabase } from '@rbr/shared/supabaseClient'

export type ContaRepom = '9520' | '9501'
export type EstadoSaldo = 'ok' | 'nao_configurado' | 'sem_api' | 'erro'
export interface SaldoManual { valor: number; informado_por: string; informado_em: string }
export interface SaldoConta {
  conta: ContaRepom
  nome: string
  estado: EstadoSaldo
  saldo: number | null
  moeda: 'BRL'
  consultado_em: string | null
  ambiente: 'qa' | 'prd'
  origem: 'api' | 'manual' | null
  mensagem: string | null
  manual: SaldoManual | null
}
export interface RespostaSaldo { ok: true; ambiente: 'qa' | 'prd'; emTeste: boolean; cache: boolean; aguarde?: string; contas: SaldoConta[] }

/** Lê a mensagem simples do corpo de um erro HTTP da função (ex.: 503 "Consulta de saldo Repom desligada"). */
async function mensagemDoErro(error: unknown): Promise<string> {
  try {
    const r = (error as { context?: Response }).context
    const j = r ? ((await r.json()) as { erro?: string }) : null
    if (j?.erro) return j.erro
  } catch {
    /* corpo ilegível */
  }
  return 'Não consegui consultar o saldo agora.'
}

export async function consultarSaldoRepom(forcar: boolean): Promise<{ ok: true; dados: RespostaSaldo } | { ok: false; erro: string }> {
  const { data, error } = await supabase.functions.invoke('repom-saldo', { body: { acao: 'consultar', forcar } })
  if (error) return { ok: false, erro: await mensagemDoErro(error) }
  return data?.ok ? { ok: true, dados: data as RespostaSaldo } : { ok: false, erro: String(data?.erro ?? 'Não consegui consultar o saldo agora.') }
}

export async function registrarSaldoManual(conta: ContaRepom, valor: number): Promise<{ ok: true } | { ok: false; erro: string }> {
  const { data, error } = await supabase.functions.invoke('repom-saldo', { body: { acao: 'registrar_manual', conta, valor } })
  if (error) return { ok: false, erro: await mensagemDoErro(error) }
  return data?.ok ? { ok: true } : { ok: false, erro: String(data?.erro ?? 'Não consegui gravar o saldo.') }
}

/** Diferença (portal - sistema) para a comparação na tela. Só exibição: não grava nada. */
export function diferencaSaldo(sistema: number | null, portal: number | null): number | null {
  if (sistema == null || portal == null || !Number.isFinite(sistema) || !Number.isFinite(portal)) return null
  return Math.round((portal - sistema) * 100) / 100
}

export const COOLDOWN_CONSULTA_S = 15
