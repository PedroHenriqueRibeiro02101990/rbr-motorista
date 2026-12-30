import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CLASSES, CLASSES_ESCOLHA, dadosDaCarga, nomeDe, passoSugerido, tamanhoLegivel, type Acao, type AnexoCaixa, type Cadastro, type Classe, type MsgAberta } from '../../lib/comercialCaixa'
import { abrirAnexo } from '../../lib/comercialCaixaDb'
import { AC, AC_TEXTO, LINHA, MUDO, TINTA } from '../prospeccao/estilo'

export function SeloClasse({ c }: { c: Classe }) {
  const t = CLASSES[c].tom
  return <span className="text-[11px] font-semibold rounded-full px-2 py-0.5 whitespace-nowrap" style={t === 'destaque' ? { background: 'var(--ac-suave)', color: AC_TEXTO } : t === 'alerta' ? { background: '#fbe9e9', color: '#9a2a2a' } : { background: '#f0f2f5', color: MUDO }}>{CLASSES[c].nome}</span>
}
const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

// A mensagem aberta segue a ordem em que a pessoa trabalha: 1) quem é e o que quer (uma frase da IA), 2) a conversa, 3) o próximo passo e a resposta.

/** Quem é, do que se trata e, em uma frase, o que a pessoa quer. */
export function Topo({ m, cadastro, lendo, prospeccao, onClasse }: { m: MsgAberta; cadastro?: Cadastro; /** a IA ainda está dentro do minuto */ lendo: boolean; prospeccao: boolean; onClasse: (c: Classe) => void }) {
  const [corrigindo, setCorrigindo] = useState(false)
  const entrada = m.direcao === 'entrada'
  const carga = entrada && (m.classe === 'cotacao' || m.classe === 'preco') ? dadosDaCarga(m.dados).tem : []
  return (
    <header className="flex flex-col gap-1.5">
      <h2 className="text-[20px] font-bold leading-snug break-words" style={{ fontFamily: 'Archivo, sans-serif' }}>{m.assunto || 'Sem assunto'}</h2>
      <div className="text-[13px] flex items-center gap-x-2 gap-y-1 flex-wrap" style={{ color: MUDO }}>
        <span className="break-all">{entrada ? nomeDe(m.de) : `Para ${m.para || '…'}`}</span>
        {m.empresa && (m.cnpj && prospeccao ? <Link to={`/prospeccao?empresa=${m.cnpj}`} className="underline font-semibold" style={{ color: AC_TEXTO }}>{m.empresa}</Link> : <span className="font-semibold" style={{ color: TINTA }}>{m.empresa}</span>)}
        {cadastro && <Link to={`/cadastros?aba=clientes&cliente=${cadastro.id}`} className="text-[11px] font-semibold rounded-full px-2 py-0.5 whitespace-nowrap" style={{ background: '#e3f3ea', color: '#1a6b3c' }} title={cadastro.nome}>Já é cliente</Link>}
        {cadastro === null && <span className="text-[11px] font-semibold rounded-full px-2 py-0.5 whitespace-nowrap" style={{ background: '#fff0d6', color: '#7a5200' }}>Sem cadastro</span>}
        {entrada && <button type="button" onClick={() => setCorrigindo((v) => !v)} aria-expanded={corrigindo} title="Trocar o tipo ensina a IA" aria-label={`Tipo: ${m.classe ? CLASSES[m.classe].nome : 'sem tipo'}. Trocar`}>{m.classe ? <SeloClasse c={m.classe} /> : <span className="underline">Dizer o que é</span>}</button>}
      </div>
      {corrigindo && <div className="flex items-center gap-1.5 flex-wrap text-[12px]" role="group" aria-label="Qual é o tipo certo?">
        <span style={{ color: MUDO }}>Qual é o certo?</span>
        {CLASSES_ESCOLHA.map((c) => <button key={c} type="button" aria-pressed={c === m.classe} onClick={() => { setCorrigindo(false); if (c !== m.classe) onClasse(c) }} className="rounded-full border px-2.5 py-1 font-semibold bg-white" style={{ borderColor: c === m.classe ? AC : LINHA, color: c === m.classe ? AC_TEXTO : TINTA }}>{CLASSES[c].nome}</button>)}
      </div>}
      {entrada && (m.resumo || lendo) && <p className="text-[15px] leading-snug mt-0.5" style={{ color: TINTA }}><span style={{ color: AC }} aria-label="Resumo da IA">✦</span> {m.resumo ?? 'A IA está lendo este e-mail.'}</p>}
      {carga.length > 0 && <dl className="flex gap-x-5 gap-y-1 flex-wrap text-[13px]">{carga.map((t) => <div key={t.nome} className="flex gap-1.5"><dt style={{ color: MUDO }}>{t.nome}</dt><dd className="font-semibold">{t.valor}</dd></div>)}</dl>}
    </header>
  )
}

/** Uma linha entre a conversa e a resposta: o que fazer agora e, se resolver em outra tela, o botão que leva até lá. */
export function ProximoPasso({ m, semCadastro, ocupado, onAcao }: { m: MsgAberta; semCadastro: boolean; ocupado: boolean; onAcao: (a: Acao) => void }) {
  const p = passoSugerido(m)
  if (!p.texto) return null
  return (
    <div className="rounded-[12px] px-3 py-2 flex items-center gap-x-3 gap-y-2 flex-wrap text-[13px]" style={{ background: 'var(--ac-suave)' }} aria-label="Próximo passo">
      <span className="flex-1 basis-[220px]"><b>Próximo passo:</b> {p.texto}{semCadastro && p.acao === 'cotacao' ? (m.cnpj ? ' Ainda não tem cadastro: a cotação abre com ele preenchido pela Receita.' : ' Ainda não tem cadastro: peça o CNPJ, que o sistema preenche o resto.') : ''}</span>
      {p.acao && <button type="button" disabled={ocupado} onClick={() => onAcao(p.acao!)} className="rounded-[9px] px-3 py-1.5 font-semibold border bg-white disabled:opacity-50" style={{ borderColor: AC, color: AC_TEXTO }}>{p.rotulo}</button>}
    </div>
  )
}

function Anexo({ a, aviso }: { a: AnexoCaixa; aviso: (m: string) => void }) {
  const texto = <>📎 {a.nome}{a.tamanho ? ` · ${tamanhoLegivel(a.tamanho)}` : ''}</>
  const cl = 'rounded-[8px] border px-2 py-1 text-[12px] max-w-full truncate'
  if (!a.caminho) return <span className={cl} style={{ borderColor: LINHA, color: MUDO }} title="Para abrir, use o webmail da Hostinger">{texto}</span>
  return <button type="button" className={`${cl} font-semibold bg-white`} style={{ borderColor: LINHA, color: AC_TEXTO }} onClick={() => { const w = window.open('', '_blank'); void abrirAnexo(a.caminho!).then((u) => { if (w) w.location.href = u }, (e: Error) => { w?.close(); aviso(e.message) }) }}>{texto}</button>
}

export function Conversa({ m, aviso }: { m: MsgAberta; aviso: (m: string) => void }) {
  // as três últimas abertas; o resto a pessoa pede
  const [tudo, setTudo] = useState(false)
  const falas = tudo ? m.fio : m.fio.slice(-3)
  return (
    <div className="flex flex-col gap-2" aria-label="Conversa">
      {falas.length < m.fio.length && <button type="button" onClick={() => setTudo(true)} className="text-[12px] underline self-start" style={{ color: MUDO }}>Ver mais {m.fio.length - falas.length} da conversa</button>}
      {falas.map((f) => (
        <article key={f.id} className="rounded-[12px] border px-3.5 py-3 text-[15px] leading-relaxed" style={f.direcao === 'saida' ? { background: '#f7f8fa', borderColor: LINHA, marginLeft: 32 } : { background: '#fff', borderColor: LINHA, marginRight: 32 }}>
          <div className="flex justify-between gap-2 text-[12px]" style={{ color: MUDO }}><b className="truncate" style={{ color: TINTA }}>{f.direcao === 'saida' ? 'RBR Cargo' : nomeDe(f.de)}</b><time className="whitespace-nowrap">{quando(f.quando)}</time></div>
          <div className="whitespace-pre-wrap break-words mt-1">{f.texto}</div>
          {f.anexos.length > 0 && <div className="flex gap-1.5 flex-wrap mt-2">{f.anexos.map((a, k) => <Anexo key={k} a={a} aviso={aviso} />)}</div>}
        </article>
      ))}
    </div>
  )
}
