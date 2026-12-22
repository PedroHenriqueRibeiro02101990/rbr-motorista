import type { ReactNode } from 'react'
import type { AnexoCaixa, Escrita } from '../../lib/comercialCaixa'
import type { EstadoEnvio } from '../../lib/prospeccaoTrab'
import Escrever from '../emails/Escrever'
import { AC, LINHA, MUDO, TINTA } from '../prospeccao/estilo'
import BotaoLinkAceite from './BotaoLinkAceite'

export type PropostaEmail = { para: string; assunto: string; corpo: string; pdf: AnexoCaixa; envio: EstadoEnvio }

/** Tudo o que manda a proposta para o cliente fica aqui, junto; o pé da tela fica só com Salvar e Enviar para a Operação. */
export function EnviarCliente({ cotacaoId, rascunho, aberta, email, temZap, ocupado, onEmail, onZap, onPdf, onMarcar }: {
  cotacaoId: string; rascunho: boolean; /** ainda dá para enviar (rascunho ou enviada) */ aberta: boolean; email: string | null; temZap: boolean; ocupado: boolean
  onEmail: () => void; onZap: () => void; onPdf: () => void; onMarcar: () => void
}) {
  const menor = 'rounded-[10px] border bg-white px-3 py-2 text-[13px] font-semibold disabled:opacity-50'
  return (
    <section className="bg-white rounded-[14px] border p-4 flex flex-col gap-2.5" style={{ borderColor: LINHA }} aria-label="Enviar para o cliente">
      <b className="text-[14px]">{aberta ? (rascunho ? 'Enviar para o cliente' : 'Enviar de novo') : 'Proposta'}</b>
      {aberta && <>
        <button type="button" disabled={ocupado} onClick={onEmail} className="rounded-[10px] px-4 py-2.5 text-[14px] font-semibold text-white disabled:opacity-50" style={{ background: AC }}>{ocupado ? 'Preparando…' : 'Enviar por e-mail'}</button>
        <small style={{ color: MUDO }}>{email ? <>Para <span className="break-all">{email}</span>, com o PDF anexado. </> : 'O PDF já vai anexado. '}A resposta chega em Conversas.</small>
      </>}
      <div className="flex gap-2">
        {aberta && <button type="button" disabled={ocupado || !temZap} title={temZap ? undefined : 'Cliente sem WhatsApp cadastrado'} onClick={onZap} className={`${menor} flex-1`} style={{ borderColor: LINHA, color: TINTA }}>WhatsApp</button>}
        <button type="button" disabled={ocupado} onClick={onPdf} className={`${menor} flex-1`} style={{ borderColor: LINHA, color: TINTA }}>Baixar PDF</button>
      </div>
      {aberta && <div className="flex items-center justify-between gap-2 flex-wrap">
        <BotaoLinkAceite cotacaoId={cotacaoId} />
        {rascunho && <button type="button" disabled={ocupado} onClick={onMarcar} className="text-[12px] underline" style={{ color: MUDO }}>Já enviei: marcar como enviada</button>}
      </div>}
    </section>
  )
}

/** O mesmo editor de Conversas, aberto dentro da cotação com o PDF anexado. */
export function JanelaProposta({ titulo, p, aviso, onEnviado, onFechar }: { titulo: ReactNode; p: PropostaEmail; aviso: (m: string) => void; onEnviado: () => void; onFechar: () => void }) {
  const inicial: Escrita = { rascunho: null, responder_a: null, para: p.para, cc: '', assunto: p.assunto, corpo: p.corpo, anexos: [p.pdf] }
  return (
    <div className="fixed inset-0 z-[70] flex items-end md:items-center justify-center" style={{ background: 'rgba(31,36,48,.4)' }}>
      <div role="dialog" aria-label="Enviar proposta por e-mail" className="bg-white w-full max-w-[680px] max-h-[92vh] overflow-auto rounded-t-[18px] md:rounded-[18px] px-4 pt-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3"><h2 className="text-[18px] font-bold">{titulo}</h2>
          <button type="button" onClick={onFechar} aria-label="Fechar" className="w-9 h-9 rounded-full" style={{ background: '#f0f2f5', color: MUDO }}>✕</button></div>
        <Escrever inicial={inicial} envio={p.envio} aviso={aviso} onEnviado={onEnviado} onFechar={onFechar} />
      </div>
    </div>
  )
}
