import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '@rbr/shared/supabaseClient'
import { carregarDetalhe, type DetalheOperacao } from '../../lib/operacaoDetalhe'
import { lerParametro } from '../../lib/financeiro'
import type { RegrasRetencao } from '../../lib/retencoesFrete'
import { dadosDeDetalhe, interpretarRecusa, configImpostosDe, type ConfigImpostos, lancadoPorFora, montarContrato, montarVale, RESOLVIDO_VAZIO, serieNumeroDaChave, tipoCargaAntt, type RegistroRepom, type ResolvidoRepom } from '../../lib/repomEmissao'
import PainelRepom, { type PreviaRepom, type PropsBloco } from './CartaoRepom'

// Liga o CartaoRepom às Edge Functions repom-frete (CIOT) e repom-vpo (vale-pedágio). Só chama as funções; a trava
// REPOM_API_LIBERADA, o teto de valor, a confirmação com nome e hora e o limite diário são aplicados lá, não aqui.

type Resp = { roteiro?: number; percurso?: number; filial?: string; ok?: boolean; erro?: string; registro?: RegistroRepom; previa?: PreviaRepom; previa_hash?: string; arquivo?: { base64?: string; tamanho?: number; pdf?: boolean }; ambiente?: string; maximo?: number; tags?: unknown }

async function chamar(funcao: 'repom-frete' | 'repom-vpo', corpo: Record<string, unknown>): Promise<{ status: number | null; corpo: Resp }> {
  const { data, error } = await supabase.functions.invoke<Resp>(funcao, { body: corpo })
  if (!error) return { status: 200, corpo: data ?? {} }
  const ctx = (error as { context?: Response }).context
  const json = ctx ? ((await ctx.json().catch(() => null)) as Resp | null) : null
  return { status: ctx?.status ?? null, corpo: json ?? { erro: 'Não consegui falar com o servidor agora. Tente de novo em instantes.' } }
}

type Estado = { registro: RegistroRepom | null; ocupado: string | null; erro: string | null; info: string | null; maximo?: number }
const INICIAL: Estado = { registro: null, ocupado: null, erro: null, info: null }

/** Na aba Fiscal: carrega a operação e mostra só o documento do cartão escolhido. `versao` muda quando um documento muda (o CIOT precisa do CT-e). */
export type RegistrosRepom = { ciot: RegistroRepom | null; vpo: RegistroRepom | null }
export function RepomNoFiscal({ operacaoId, so, versao, ncm, cteChave, onMudou, onDesligada, onRegistros }: { operacaoId: string; so: 'vpo' | 'ciot'; versao: string; ncm?: string | null; cteChave?: string | null; onMudou?: () => void; onDesligada?: (v: boolean) => void; onRegistros?: (r: RegistrosRepom) => void }) {
  const [d, setD] = useState<DetalheOperacao | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  useEffect(() => {
    let vivo = true
    carregarDetalhe(operacaoId).then((x) => { if (vivo) { setD(x); setErro(null) } }, (e: Error) => { if (vivo) setErro(e.message) })
    return () => { vivo = false }
  }, [operacaoId, versao])
  if (erro) return <div className="text-[13px]" style={{ color: '#b42318' }}>Não consegui ler a operação para emitir pela Repom: {erro}</div>
  if (!d) return <div className="text-[13px]" style={{ color: 'var(--mudo)' }}>Preparando os dados da Repom…</div>
  return <EmitirRepom d={d} so={so} ncm={ncm} cteChave={cteChave} onMudou={onMudou} onDesligada={onDesligada} onRegistros={onRegistros} />
}

export default function EmitirRepom({ d, so, ncm, cteChave, onMudou, onDesligada, onRegistros }: { d: DetalheOperacao; so?: 'vpo' | 'ciot'; ncm?: string | null; cteChave?: string | null; onMudou?: () => void; onDesligada?: (v: boolean) => void; onRegistros?: (r: RegistrosRepom) => void }) {
  const opId = d.operacao.id
  const [usuario, setUsuario] = useState('Gestor RBR')
  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => { const e = data.user?.email; if (e) setUsuario(e.split('@')[0]) })
  }, [])
  const [modoImpostos, setModoImpostos] = useState<ConfigImpostos | null>(null)
  const condId = d.condicao?.parceiro_id ?? null
  const competencia = d.condicao?.inss_competencia ?? null
  useEffect(() => {
    let vivo = true
    void (async () => {
      try {
        const cfg = configImpostosDe(await lerParametro('repom_impostos'))
        if (!cfg || cfg.modo !== 'rbr') { if (vivo) setModoImpostos(cfg); return }
        const regras = (await lerParametro('retencoes_frete_regras')) as RegrasRetencao | null
        let outras: { frete: number; inssBase: number; inssRetido: number }[] = []
        if (condId && competencia) {
          const { data } = await supabase.from('condicoes_pagamento_operacao').select('frete_bruto, inss_base, inss_retido').eq('parceiro_id', condId).eq('inss_competencia', competencia).neq('operacao_id', opId)
          outras = (data ?? []).map((x) => ({ frete: Number(x.frete_bruto ?? 0), inssBase: Number(x.inss_base ?? 0), inssRetido: Number(x.inss_retido ?? 0) })).filter((x) => x.frete > 0)
        }
        if (vivo) setModoImpostos({ ...cfg, regras, outrasCargasNoMes: outras })
      } catch { if (vivo) setModoImpostos(null) }
    })()
    return () => { vivo = false }
  }, [opId, condId, competencia])
  const [resolvido, setResolvido] = useState<ResolvidoRepom>(RESOLVIDO_VAZIO)
  const [ciot, setCiot] = useState<Estado>(INICIAL)
  const [vpo, setVpo] = useState<Estado>(INICIAL)
  const [desligada, setDesligada] = useState(true)
  const [ambiente, setAmbiente] = useState<string | null>(null)
  useEffect(() => { onDesligada?.(desligada) }, [desligada, onDesligada])
  useEffect(() => { onRegistros?.({ ciot: ciot.registro, vpo: vpo.registro }) }, [ciot.registro, vpo.registro, onRegistros])

  const contrato = useMemo(() => montarContrato(d, resolvido, new Date(), { ncm, impostos: modoImpostos, cteChave }), [d, resolvido, ncm, modoImpostos, cteChave])
  const vale = useMemo(() => montarVale(d, resolvido, usuario), [d, resolvido, usuario])

  const marcar = useCallback((r: { status: number | null; corpo: Resp }) => {
    const rec = interpretarRecusa(r.status, r.corpo.erro)
    if (rec.desligada) setDesligada(true)
    else if (r.corpo.ok || rec.liberada) setDesligada(false)
    if (r.corpo.ambiente) setAmbiente(r.corpo.ambiente)
    return rec
  }, [])

  // Lê o que já existe (nunca emite). Com a trava ligada a função responde 503 e o cartão mostra "desligada".
  useEffect(() => {
    let vivo = true
    void (async () => {
      const [c, v] = await Promise.all([chamar('repom-frete', { acao: 'consultar_contrato', operacao_id: opId }), chamar('repom-vpo', { acao: 'consultar', operacao_id: opId })])
      if (!vivo) return
      marcar(c)
      marcar(v)
      if (c.corpo.registro) setCiot((s) => ({ ...s, registro: c.corpo.registro! }))
      if (v.corpo.registro) setVpo((s) => ({ ...s, registro: v.corpo.registro! }))
    })()
    return () => { vivo = false }
  }, [opId, marcar])

  // Aguardando a Repom (resposta "recebi", sem contrato ainda: foi o que aconteceu em QA em 24/11): consulta sozinha a cada 20 s por até 30 min.
  // Só consulta, nunca reenvia; o botão de emitir continua travado enquanto o registro está "enviado".
  const pendenteCiot = ciot.registro?.estado === 'enviado'
  const pendenteVpo = vpo.registro?.estado === 'enviado'
  useEffect(() => {
    if (!pendenteCiot && !pendenteVpo) return
    let vivo = true
    const inicio = Date.now()
    const id = setInterval(() => {
      if (Date.now() - inicio > 30 * 60_000) { clearInterval(id); return }
      void (async () => {
        if (pendenteCiot) { const r = await chamar('repom-frete', { acao: 'consultar_contrato', operacao_id: opId }); if (vivo && r.corpo.registro) setCiot((s) => ({ ...s, registro: r.corpo.registro!, info: r.corpo.registro!.estado === 'emitido' ? 'A Repom confirmou o CIOT.' : s.info })) }
        if (pendenteVpo) { const r = await chamar('repom-vpo', { acao: 'consultar', operacao_id: opId }); if (vivo && r.corpo.registro) setVpo((s) => ({ ...s, registro: r.corpo.registro!, info: r.corpo.registro!.estado === 'emitido' ? 'A Repom confirmou o vale.' : s.info })) }
      })()
    }, 20_000)
    return () => { vivo = false; clearInterval(id) }
  }, [pendenteCiot, pendenteVpo, opId])

  // Roteiro, percurso e filial vêm da Repom sozinhos (rota que a cotação já cadastrou ou rota automática). Só lê/cadastra rota:
  // sem custo e sem documento; depende da trava de roteirização, não da trava de emissão.
  const ibgeO = d.cotacao?.ibge_origem ?? ''
  const ibgeD = d.cotacao?.ibge_destino ?? ''
  useEffect(() => {
    let vivo = true
    setResolvido(RESOLVIDO_VAZIO)
    void (async () => {
      const [f, v] = await Promise.all([chamar('repom-frete', { acao: 'rota', ibge_origem: ibgeO, ibge_destino: ibgeD }), chamar('repom-vpo', { acao: 'rota', ibge_origem: ibgeO, ibge_destino: ibgeD })])
      if (!vivo) return
      const dele = (r: { status: number | null; corpo: Resp }) => (r.corpo.ok && r.corpo.roteiro != null && r.corpo.percurso != null ? r : { erro: interpretarRecusa(r.status, r.corpo.erro).texto })
      const rf = dele(f)
      const rv = dele(v)
      setResolvido({
        frete: 'erro' in rf ? rf : { roteiro: rf.corpo.roteiro!, percurso: rf.corpo.percurso!, filial: String(rf.corpo.filial ?? '') },
        vale: 'erro' in rv ? rv : { roteiro: rv.corpo.roteiro!, percurso: rv.corpo.percurso! },
      })
    })()
    return () => { vivo = false }
  }, [ibgeO, ibgeD])

  function bloco(tipo: 'ciot' | 'vpo'): PropsBloco {
    const est = tipo === 'ciot' ? ciot : vpo
    const set = tipo === 'ciot' ? setCiot : setVpo
    const montado = tipo === 'ciot' ? contrato : vale
    const funcao = tipo === 'ciot' ? 'repom-frete' : 'repom-vpo'
    const corpoBase = () => (tipo === 'ciot' ? { operacao_id: opId, contrato: { ...(contrato.pedido as { contrato: Record<string, unknown> }).contrato, issueDate: new Date().toISOString() }, valor: (contrato.pedido as { valor: number }).valor } : { operacao_id: opId, ...(vale.pedido as Record<string, unknown>) })
    const acaoPrevia = tipo === 'ciot' ? 'previa_contrato' : 'previa'
    const acaoEmitir = tipo === 'ciot' ? 'emitir_contrato' : 'emitir'
    const acaoConsultar = tipo === 'ciot' ? 'consultar_contrato' : 'consultar'
    const acaoCancelar = tipo === 'ciot' ? 'cancelar_contrato' : 'cancelar'
    const rodar = async (nome: string, fn: () => Promise<boolean>) => {
      set((s) => ({ ...s, ocupado: nome, erro: null, info: null }))
      try { return await fn() } finally { set((s) => ({ ...s, ocupado: null })) }
    }
    return {
      tipo, registro: est.registro, faltas: montado.faltas, avisos: tipo === 'ciot' ? contrato.avisos : undefined, ocupado: est.ocupado, erro: est.erro, info: est.info, maximo: est.maximo,
      valor: montado.pedido ? (montado.pedido as { valor: number }).valor : null,
      async onPrevia() {
        let saida: { previa: PreviaRepom; hash: string } | null = null
        await rodar('previa', async () => {
          const r = await chamar(funcao, { acao: acaoPrevia, ...corpoBase() })
          const rec = marcar(r)
          if (!r.corpo.ok || !r.corpo.previa || !r.corpo.previa_hash) { set((s) => ({ ...s, erro: rec.texto })); return false }
          set((s) => ({ ...s, maximo: r.corpo.maximo }))
          saida = { previa: r.corpo.previa, hash: r.corpo.previa_hash }
          return true
        })
        return saida
      },
      onEmitir: (nome, hash) => rodar('emitir', async () => {
        const r = await chamar(funcao, { acao: acaoEmitir, ...corpoBase(), confirmacao: { nome, em: new Date().toISOString(), previa_hash: hash } })
        const rec = marcar(r)
        if (!r.corpo.ok) { set((s) => ({ ...s, erro: rec.texto, registro: r.corpo.registro ?? s.registro })); return false }
        set((s) => ({ ...s, registro: r.corpo.registro ?? s.registro, info: r.corpo.registro?.estado === 'emitido' ? 'Emitido na Repom.' : 'Enviado à Repom. Use “Consultar” para ver quando ela terminar.' }))
        onMudou?.()
        return true
      }),
      onConsultar: () => void rodar('consultar', async () => {
        const r = await chamar(funcao, { acao: acaoConsultar, operacao_id: opId })
        const rec = marcar(r)
        if (!r.corpo.ok) { set((s) => ({ ...s, erro: rec.texto })); return false }
        set((s) => ({ ...s, registro: r.corpo.registro ?? s.registro, info: 'Consultado agora na Repom.' }))
        onMudou?.()
        return true
      }),
      onTag: tipo === 'vpo' ? async () => {
        const placa = d.veiculo?.placa ?? ''
        const r = await chamar('repom-vpo', { acao: 'tag', operacao_id: opId, placa })
        const rec = marcar(r)
        if (!r.corpo.ok) { set((s) => ({ ...s, erro: rec.texto })); return null }
        const n = Array.isArray(r.corpo.tags) ? r.corpo.tags.length : null
        return n === 0 ? `placa ${placa}: nenhuma tag encontrada na Repom.` : `placa ${placa}: consulta feita na Repom${n ? ` (${n} tag)` : ''}.`
      } : undefined,
      atalhoPagamento: tipo === 'ciot' ? `/financeiro?aba=repom&parte=pagamento&op=${opId}` : undefined,
      onInterromper: tipo === 'ciot' ? (nome, motivo) => rodar('cancelar', async () => {
        const r = await chamar(funcao, { acao: 'interromper_contrato', operacao_id: opId, usuario: nome, motivo, confirmacao: { nome, em: new Date().toISOString() } })
        const rec = marcar(r)
        if (!r.corpo.ok) { set((s) => ({ ...s, erro: rec.texto })); return false }
        set((s) => ({ ...s, registro: r.corpo.registro ?? s.registro, info: 'Viagem interrompida na Repom.' }))
        onMudou?.()
        return true
      }) : undefined,
      onComprovante: tipo === 'ciot' ? () => void rodar('comprovante', async () => {
        const r = await chamar(funcao, { acao: 'comprovante', operacao_id: opId })
        const rec = marcar(r)
        const arq = r.corpo.arquivo
        if (!r.corpo.ok || !arq?.base64) { set((s) => ({ ...s, erro: rec.texto || 'A Repom não devolveu o comprovante. Baixe pelo portal.' })); return false }
        const bin = Uint8Array.from(atob(arq.base64), (c) => c.charCodeAt(0))
        const url = URL.createObjectURL(new Blob([bin], { type: arq.pdf ? 'application/pdf' : 'application/octet-stream' }))
        const a = document.createElement('a'); a.href = url; a.download = `comprovante-ciot-${opId}.${arq.pdf ? 'pdf' : 'bin'}`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000)
        set((s) => ({ ...s, info: 'Comprovante baixado.' }))
        return true
      }) : undefined,
      onCancelar: (nome, motivo) => rodar('cancelar', async () => {
        const r = await chamar(funcao, { acao: acaoCancelar, operacao_id: opId, usuario: nome, ...(motivo ? { motivo } : {}), confirmacao: { nome, em: new Date().toISOString() } })
        const rec = marcar(r)
        if (!r.corpo.ok) { set((s) => ({ ...s, erro: rec.texto })); return false }
        set((s) => ({ ...s, registro: r.corpo.registro ?? s.registro, info: 'Cancelado na Repom.' }))
        onMudou?.()
        return true
      }),
    }
  }

  const dados = useMemo(() => dadosDeDetalhe(d, ncm), [d, ncm])
  const chaveDoc = d.documentos.find((x) => x.tipo === 'cte')?.chave_acesso
  const sn = serieNumeroDaChave(String(chaveDoc ?? '').replace(/\D/g, '').length === 44 ? chaveDoc : cteChave)
  const extra = useMemo(() => ({ tipoCarga: tipoCargaAntt(d.cotacao?.tipo_carga) != null ? `${d.cotacao?.tipo_carga} (código ${tipoCargaAntt(d.cotacao?.tipo_carga)})` : null, cte: sn ? `série ${sn.serie} · nº ${sn.numero}` : null }), [d, sn])
  // Vale ou CIOT já lançado nesta operação por fora da integração: não há o que emitir, e oferecer aqui contradiz o "Emitido" do topo.
  const lancado = lancadoPorFora(d.ciotVpo, { ciot: ciot.registro, vpo: vpo.registro })
  if (so ? lancado[so] : lancado.ciot && lancado.vpo) return null
  return <PainelRepom so={so ?? (lancado.vpo ? 'ciot' : lancado.ciot ? 'vpo' : undefined)} dados={dados} desligada={desligada} ambiente={ambiente} resolvido={resolvido} extra={extra} ciot={bloco('ciot')} vpo={bloco('vpo')} />
}
