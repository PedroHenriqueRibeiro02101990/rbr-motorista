import { useState } from 'react'
import { ROTULO_DOC, dataMinimaPagamento, type AcaoEtapa, type DocQuitacao, type Etapa } from '../../lib/repomPagamento'
import { Faixa, Historico, Pagina, ConfirmaComNome, brl, type EventoRepom } from './PartesRepom'
import { avisoSaldo } from '../../lib/repomManualApi'

// Pagamento do frete pela Repom, uma carga: CIOT → adiantamento → quitar → saldo. Só apresenta; quem chama a função é o pai.
// Toda ação que mexe com dinheiro abre a confirmação com nome; consultar não confirma (não muda nada).
export type PedidoAcao = { etapa: Etapa['id']; acao: AcaoEtapa['id']; data?: string; peso?: number | null; documentos?: DocQuitacao[] }
export type PropsPagamento = {
  cabecalho: { carga: string; motorista: string; frete: number | null }
  etapas: Etapa[]
  desligada: boolean
  documentos: DocQuitacao[]
  pesoSugerido: number | null
  historico: EventoRepom[]
  ocupado: boolean
  erro: string | null
  info: string | null
  onAcao: (p: PedidoAcao, nome: string) => Promise<boolean>
  /** consulta não pede nome */
  onConsultar: (p: PedidoAcao) => void
  agora?: Date
}

const TITULO: Record<AcaoEtapa['id'], string> = { autorizar_adiantamento: 'Autorizar o adiantamento', autorizar_saldo: 'Autorizar o pagamento do saldo', quitar: 'Quitar a viagem', consultar: 'Consultar', desfazer_autorizacao: 'Desfazer o agendamento', desfazer_quitacao: 'Desfazer a quitação' }

export default function PagamentoRepom(p: PropsPagamento) {
  const minima = dataMinimaPagamento(p.agora)
  const [data, setData] = useState<Record<string, string>>({})
  const [contaCriada, setContaCriada] = useState(false)
  const [peso, setPeso] = useState<string>(p.pesoSugerido != null ? String(p.pesoSugerido) : '')
  const [docs, setDocs] = useState<DocQuitacao[]>(p.documentos)
  const [pendente, setPendente] = useState<{ etapa: Etapa; acao: AcaoEtapa } | null>(null)

  const dataDe = (e: Etapa) => data[e.id] ?? minima
  function pedido(e: Etapa, a: AcaoEtapa): PedidoAcao {
    return { etapa: e.id, acao: a.id, data: e.campo === 'data' ? dataDe(e) : undefined, peso: e.campo === 'quitacao' ? (peso.trim() ? Number(peso.replace(',', '.')) : null) : undefined, documentos: e.campo === 'quitacao' ? docs : undefined }
  }
  function linhasDe(e: Etapa, a: AcaoEtapa): [string, string][] {
    const ped = pedido(e, a)
    const l: [string, string][] = [['Carga', p.cabecalho.carga], ['Motorista', p.cabecalho.motorista]]
    if (e.valor != null && a.id !== 'quitar') l.push(['Valor', brl(e.valor)])
    if (ped.data) l.push(['Data', ped.data.split('-').reverse().join('/')])
    if (a.id === 'quitar') { l.push(['Peso', ped.peso ? `${ped.peso.toLocaleString('pt-BR')} kg` : 'não informado']); l.push(['Documentos', (ped.documentos ?? []).map((d) => `${d.tipo === 'CTE' ? 'CT-e' : 'NF-e'} ${d.numero}: ${ROTULO_DOC[d.status]}`).join(' · ') || '—']) }
    return l
  }
  const AVISO: Partial<Record<AcaoEtapa['id'], string>> = {
    autorizar_adiantamento: 'Isto move dinheiro na Repom. Depois de pago ao motorista, não dá para desfazer.',
    autorizar_saldo: 'Isto move dinheiro na Repom. Depois de pago ao motorista, não dá para desfazer.',
    quitar: 'A Repom passa a considerar a viagem entregue e libera o saldo.',
    desfazer_autorizacao: 'Só cancela o agendamento. Se o motorista já recebeu na data, a Repom não desfaz.',
    desfazer_quitacao: 'Só vale quando a RBR usa autorização de pagamento.',
  }

  return (
    <Pagina>
      <div style={{ display: 'grid', gap: 12 }}>
        <div className="linha">
          <div><h2 style={{ margin: 0, fontSize: 18 }}>Pagamento do frete · {p.cabecalho.carga}</h2><div className="muted">{p.cabecalho.motorista} · frete {brl(p.cabecalho.frete)}</div></div>
          <span className={`tag ${p.desligada ? 'w' : ''}`}>{p.desligada ? 'REPOM DESLIGADA' : 'REPOM LIGADA'}</span>
        </div>
        {p.desligada && <Faixa tom="w"><b style={{ color: 'inherit' }}>Pagamentos pela Repom ainda desligados.</b> Você já vê cada passo. Até ligar, pague pelo portal da Repom e confira aqui.</Faixa>}
        {p.info && <Faixa tom="g">{p.info}</Faixa>}
        {p.erro && !pendente && <Faixa tom="r">{p.erro}</Faixa>}

        <div className="etapas">
          {p.etapas.map((e) => (
            <section key={e.id} className={`etapa ${e.estado}`} data-etapa={e.id}>
              <div className="n" aria-hidden>{e.estado === 'feito' ? '✓' : e.numero}</div>
              <div style={{ display: 'grid', gap: 8, minWidth: 0 }}>
                <div className="linha"><h3>{e.titulo}</h3><span className="valor">{e.valor != null && e.estado !== 'sem' ? brl(e.valor) : ''}</span></div>
                <div className="muted" style={{ fontSize: 13 }}>{e.texto}</div>
                <div><span className={`tag ${e.estado === 'feito' ? '' : e.estado === 'erro' ? 'w' : 'g'}`}>{e.selo}</span></div>
                {e.id === 'adiantamento' && e.acoes.some((a) => a.id === 'autorizar_adiantamento') && (
                  <div className="faixa w" style={{ display: 'grid', gap: 6 }}>
                    <span><b>Próximo passo do motorista:</b> a Repom só deixa o motorista criar a conta digital depois que o CIOT sai. Peça a ele para criar agora; só libere o adiantamento quando a conta existir.</span>
                    <label style={{ display: 'flex', gap: 8, alignItems: 'center', color: 'inherit' }}><input type="checkbox" checked={contaCriada} onChange={(ev) => setContaCriada(ev.target.checked)} /> O motorista já criou a conta digital da Repom</label>
                  </div>
                )}
                {e.registro?.estado === 'erro' && e.registro.erro && <Faixa tom="r"><b style={{ color: 'inherit' }}>A Repom recusou.</b> {e.registro.erro}</Faixa>}
                {e.campo === 'data' && (
                  <div className="campos"><label>Data do pagamento<input type="date" min={minima} value={dataDe(e)} onChange={(ev) => setData((d) => ({ ...d, [e.id]: ev.target.value }))} /></label><span className="muted">A Repom recusa a data de hoje.</span></div>
                )}
                {e.campo === 'quitacao' && (
                  <div style={{ display: 'grid', gap: 10 }}>
                    <div className="campos"><label>Peso descarregado (kg)<input inputMode="decimal" value={peso} onChange={(ev) => setPeso(ev.target.value)} style={{ width: 150 }} /></label></div>
                    {docs.map((d, i) => (
                      <div className="campos" key={`${d.tipo}${d.numero}`}>
                        <label>Documento<input readOnly value={`${d.tipo === 'CTE' ? 'CT-e' : 'NF-e'} nº ${d.numero} · série ${d.serie}`} style={{ width: 230 }} /></label>
                        <label>Situação<select value={d.status} onChange={(ev) => setDocs((x) => x.map((y, j) => (j === i ? { ...y, status: ev.target.value as DocQuitacao['status'] } : y)))}>{(Object.keys(ROTULO_DOC) as DocQuitacao['status'][]).map((s) => <option key={s} value={s}>{ROTULO_DOC[s]}</option>)}</select></label>
                      </div>
                    ))}
                  </div>
                )}
                {e.acoes.length > 0 && (
                  <div className="acts" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))' }}>
                    {e.acoes.map((a) => (
                      <button key={a.id} type="button" className={`btn sm ${a.principal ? 'p' : ''} ${a.perigo ? 'red' : ''}`} disabled={p.ocupado || (p.desligada && a.id !== 'consultar') || (a.id === 'autorizar_adiantamento' && !contaCriada)} title={p.desligada && a.id !== 'consultar' ? 'Repom desligada: pague pelo portal.' : a.id === 'autorizar_adiantamento' && !contaCriada ? 'Marque que o motorista já criou a conta digital.' : undefined} onClick={() => (a.id === 'consultar' ? p.onConsultar(pedido(e, a)) : setPendente({ etapa: e, acao: a }))}>{a.rotulo}</button>
                    ))}
                  </div>
                )}
              </div>
            </section>
          ))}
        </div>

        <section className="panel"><h3>Quem fez o quê</h3><Historico eventos={p.historico} /></section>
      </div>

      {pendente && (
        <ConfirmaComNome
          titulo={TITULO[pendente.acao.id]} saldo={pendente.acao.id === 'autorizar_adiantamento' || pendente.acao.id === 'autorizar_saldo' ? avisoSaldo('9520', pendente.etapa.valor) : null} linhas={linhasDe(pendente.etapa, pendente.acao)} aviso={AVISO[pendente.acao.id]} botao={pendente.acao.rotulo} perigo={pendente.acao.perigo}
          ocupado={p.ocupado} erro={p.erro} onFechar={() => setPendente(null)}
          onConfirmar={async (nome) => { if (await p.onAcao(pedido(pendente.etapa, pendente.acao), nome)) setPendente(null) }}
        />
      )}
    </Pagina>
  )
}
