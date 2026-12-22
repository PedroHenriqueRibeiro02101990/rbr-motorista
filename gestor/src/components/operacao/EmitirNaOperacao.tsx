import { useCallback, useState } from 'react'
import type { DetalheOperacao, Documento } from '../../lib/operacaoDetalhe'
import { docPor } from '../../lib/etapasOperacao'
import { averbarCteDaOperacao, type DetalheErro, emitirDocumentoFiscal, NOME_DOC, respostaDaAverba, type TipoEmissao } from '../../lib/emissaoFiscal'
import type { ChaveCartao } from '../../lib/fiscalV3Modelo'
import { FISCAL_V3_HABILITADO } from '../../lib/fiscalV3'
import { modoDemonstracaoAtivo } from '../../lib/modoDemonstracao'
import { mostrarToast, tituloOperacao } from '../../lib/toast'
import CancelarDocumentoModal, { type TipoCancelamento, urlXmlCancelamento } from './CancelarDocumentoModal'
import ConferenciaEmissaoModal from './ConferenciaEmissaoModal'
import EventoFiscalModal, { type AcaoEventoFiscal } from './EventoFiscalModal'
import FiscalV3Painel from './FiscalV3Painel'
import RegrasFiscais, { type RegraFiscal } from './RegrasFiscais'

// Emissão dentro da Operação: a mesma esteira da tela Fiscal (CT-e, vale, CIOT, MDF-e) ou o botão da NFS-e, sem trocar de tela.
// Nada de regra aqui: conferência, trava e emissão são as mesmas janelas e funções do Fiscal.

export type ComoEmitir = 'esteira' | 'nfse' | 'tela_fiscal' | 'so_gestor'

/** Onde esta pessoa emite os documentos desta carga. Só o gestor emite: é o que as funções do servidor aceitam. */
export function comoEmitir(d: DetalheOperacao, papel: string | null | undefined): ComoEmitir {
  if (papel !== 'gestor_rbr') return 'so_gestor'
  const o = d.operacao
  if (o.eh_teste === true || !FISCAL_V3_HABILITADO || modoDemonstracaoAtivo(o as never, d.documentos)) return 'tela_fiscal'
  if (docPor(d, 'cte') || o.tipo_documento_cliente === 'cte_mdfe') return 'esteira'
  return o.tipo_documento_cliente === 'nfse' || docPor(d, 'nfse') ? 'nfse' : 'tela_fiscal'
}

export function BlocoErro({ erro, avisos }: { erro: DetalheErro | null; avisos?: RegraFiscal[] | null }) {
  return (
    <>
      {erro && (erro.motivos?.length
        ? <RegrasFiscais bloqueios={erro.motivos} avisos={erro.avisos} regras={erro.regras} />
        : <div role="alert" className="text-[13px] rounded-lg px-3 py-2.5" style={{ background: '#FBE9E9', color: 'var(--rbr-danger)' }}>{erro.erro ?? 'Não deu certo. Tente de novo.'}</div>)}
      {!!avisos?.length && <RegrasFiscais avisos={avisos.map((r) => r.mensagem)} regras={avisos} />}
    </>
  )
}

export default function EmitirNaOperacao({ d, modo, foco, onMudou }: { d: DetalheOperacao; modo: 'esteira' | 'nfse'; /** cartão que a pessoa pediu para abrir */ foco?: ChaveCartao | null; onMudou: () => void }) {
  const o = d.operacao
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [erro, setErro] = useState<DetalheErro | null>(null)
  const [avisos, setAvisos] = useState<RegraFiscal[] | null>(null)
  const [conferencia, setConferencia] = useState<TipoEmissao | null>(null)
  const [evento, setEvento] = useState<AcaoEventoFiscal | null>(null)
  const [cancelar, setCancelar] = useState<{ tipo: TipoCancelamento; ambiente: string | null; chave: string | null } | null>(null)
  const [xmlCancelado, setXmlCancelado] = useState<string | null>(null)
  const [averba, setAverba] = useState<string | undefined>(undefined)
  const c = d.cotacao
  const cliente = d.cliente?.nome_fantasia ?? d.cliente?.razao_social ?? null
  const contexto = tituloOperacao({ codigo: `S-${String(c?.numero_servico ?? '').padStart(4, '0')}`, cliente, cidadeOrigem: c?.cidade_origem, ufOrigem: c?.uf_origem, cidadeDestino: c?.cidade_destino, ufDestino: c?.uf_destino })

  const emitir = useCallback(async (tipo: TipoEmissao) => {
    setOcupado(`${o.id}:${tipo}`)
    setErro(null)
    const r = await emitirDocumentoFiscal(o.id, tipo)
    setErro(r.erro)
    setAvisos(r.erro ? null : r.avisos)
    mostrarToast(r.erro ? `Emitir ${NOME_DOC[tipo]}: não deu certo. ${r.erro.erro ?? 'Veja o motivo na tela.'}` : `${NOME_DOC[tipo]} enviado para autorização. O resultado aparece aqui sozinho.`, r.erro ? 'erro' : 'sucesso')
    setOcupado(null)
    setConferencia(null)
    onMudou()
  }, [o.id, onMudou])

  const averbar = async () => {
    setOcupado(`${o.id}:averbar`)
    const r = await averbarCteDaOperacao(o.id)
    setErro(r.erro)
    if (!r.erro) mostrarToast(r.texto)
    setOcupado(null)
    onMudou()
  }

  const nfse = docPor(d, 'nfse') as Documento | undefined
  return (
    <div className="flex flex-col gap-3 min-w-0">
      <BlocoErro erro={erro} avisos={avisos} />
      {xmlCancelado && <a href={xmlCancelado} target="_blank" rel="noreferrer" className="text-[13px] font-semibold underline self-start" style={{ color: 'var(--ac-texto)' }}>Baixar o XML do cancelamento</a>}
      {modo === 'esteira' ? (
        <FiscalV3Painel
          operacaoId={o.id}
          status={o.status as string}
          entregueEm={o.entregue_em ?? null}
          clienteNome={cliente}
          valorTotal={c?.valor_total ?? null}
          cidadeOrigem={c?.cidade_origem} ufOrigem={c?.uf_origem} cidadeDestino={c?.cidade_destino} ufDestino={c?.uf_destino}
          rcv={d.averbacaoRcv}
          respostaAverba={averba}
          foco={foco}
          ocupado={(k) => ocupado === k}
          onEmitir={setConferencia}
          onCancelar={(tipo, ambiente, chave) => setCancelar({ tipo, ambiente: ambiente ?? 'producao', chave })}
          onCartaCorrecao={() => setEvento('carta_correcao_cte')}
          onTrocarCondutor={() => setEvento('incluir_condutor_mdfe')}
          onAverbar={() => void averbar()}
          onVerRespostaAverba={() => { if (averba !== undefined) setAverba(undefined); else void respostaDaAverba(o.id).then(setAverba) }}
          onMudou={onMudou}
          onDevolvida={onMudou}
        />
      ) : nfse?.status === 'emitido' ? null : (
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <span className="text-[13px]" style={{ color: 'var(--mudo)' }}>Coleta e entrega na mesma cidade: o documento é a NFS-e.</span>
          <button type="button" disabled={!!ocupado} onClick={() => setConferencia('nfse')} className="text-[14px] font-semibold px-4 py-2.5 rounded-lg text-white disabled:opacity-60" style={{ background: 'var(--ac)' }}>{ocupado ? 'Enviando…' : 'Emitir NFS-e'}</button>
        </div>
      )}
      {conferencia && (
        <ConferenciaEmissaoModal
          operacaoId={o.id}
          tipo={conferencia}
          titulo={NOME_DOC[conferencia]}
          contexto={contexto}
          emitindo={ocupado === `${o.id}:${conferencia}`}
          onCancelar={() => setConferencia(null)}
          onConfirmar={() => emitir(conferencia)}
        />
      )}
      {evento && <EventoFiscalModal operacaoId={o.id} acao={evento} contexto={contexto} onFechar={() => setEvento(null)} onConcluido={onMudou} />}
      {cancelar && (
        <CancelarDocumentoModal
          operacaoId={o.id}
          contexto={contexto}
          {...cancelar}
          onFechar={() => setCancelar(null)}
          onCancelado={(r) => {
            setXmlCancelado(r.xml_cancelamento ? urlXmlCancelamento(r.xml_cancelamento, r.ambiente ?? cancelar.ambiente) : null)
            setCancelar(null)
            mostrarToast('Documento cancelado.')
            onMudou()
          }}
        />
      )}
    </div>
  )
}
