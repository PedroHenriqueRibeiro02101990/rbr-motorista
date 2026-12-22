import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { CLASSES, CLASSES_ESCOLHA, dadosDaCarga, nomeDe, passoSugerido, type Acao, type Classe, type MsgAberta } from '../../lib/comercialCaixa'
import { AC, AC_TEXTO, LINHA, MUDO, TINTA } from '../prospeccao/estilo'

export function SeloClasse({ c }: { c: Classe }) {
  const t = CLASSES[c].tom
  return <span className="text-[11px] font-semibold rounded-full px-2 py-0.5 whitespace-nowrap" style={t === 'destaque' ? { background: 'var(--ac-suave)', color: AC_TEXTO } : t === 'alerta' ? { background: '#fbe9e9', color: '#9a2a2a' } : { background: '#f0f2f5', color: MUDO }}>{CLASSES[c].nome}</span>
}
const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

/** O que a IA entendeu: resumo, tipo (dá para corrigir, e ela aprende), o que já se sabe da carga e o próximo passo com botão. */
export function QuadroIa({ m, ocupado, onAcao, onClasse }: { m: MsgAberta; ocupado: boolean; onAcao: (a: Acao) => void; onClasse: (c: Classe) => void }) {
  const [corrigindo, setCorrigindo] = useState(false)
  const lendo = m.ia === 'pendente' || m.ia === 'lendo'
  const passo = passoSugerido(m)
  const carga = m.classe === 'cotacao' || m.classe === 'preco' ? dadosDaCarga(m.dados) : null
  return (
    <section aria-label="O que a IA entendeu" className="rounded-[12px] p-3 flex flex-col gap-2" style={{ background: 'var(--ac-suave)' }}>
      <div className="flex items-start gap-2.5 flex-wrap">
        <span className="w-7 h-7 rounded-full flex-shrink-0 grid place-items-center text-[13px] bg-white" style={{ color: AC }} aria-hidden>✦</span>
        <div className="min-w-0 flex-1 basis-[200px]">
          <p className="text-[14px] font-semibold" style={{ color: TINTA }}>{m.resumo ?? (lendo ? 'A IA está lendo este e-mail.' : m.classe ? CLASSES[m.classe].nome : 'Sem resumo da IA.')}</p>
          {passo.texto && <p className="text-[13px] mt-0.5" style={{ color: TINTA }}>{passo.texto}</p>}
        </div>
        {passo.acao && <button type="button" disabled={ocupado} onClick={() => onAcao(passo.acao!)} className="rounded-[10px] px-3 py-2 text-[13px] font-semibold border bg-white flex-shrink-0 disabled:opacity-50" style={{ borderColor: AC, color: AC_TEXTO }}>{passo.rotulo}</button>}
      </div>
      <div className="flex items-center gap-2 flex-wrap text-[12px]" style={{ color: MUDO }}>
        {corrigindo ? <>
          <span>Qual é o certo?</span>
          {CLASSES_ESCOLHA.map((c) => <button key={c} type="button" aria-pressed={c === m.classe} onClick={() => { setCorrigindo(false); if (c !== m.classe) onClasse(c) }} className="rounded-full border px-2.5 py-1 font-semibold bg-white" style={{ borderColor: c === m.classe ? AC : LINHA, color: c === m.classe ? AC_TEXTO : TINTA }}>{CLASSES[c].nome}</button>)}
          <button type="button" className="underline" onClick={() => setCorrigindo(false)}>Cancelar</button>
        </> : <>
          {carga?.tem.map((t) => <span key={t.nome} className="rounded-[8px] bg-white px-2 py-1" style={{ color: TINTA }}><span style={{ color: MUDO }}>{t.nome}</span> <b>{t.valor}</b></span>)}
          {m.classe && <span className="rounded-full bg-white"><SeloClasse c={m.classe} /></span>}
          <button type="button" className="underline" onClick={() => setCorrigindo(true)}>{m.classe ? 'Corrigir' : 'Dizer o que é'}</button>
        </>}
      </div>
    </section>
  )
}

export function Conversa({ m }: { m: MsgAberta }) {
  // as três últimas abertas; o resto a pessoa pede
  const [tudo, setTudo] = useState(false)
  const falas = tudo ? m.fio : m.fio.slice(-3)
  return (
    <div className="flex flex-col gap-2" aria-label="Conversa">
      {falas.length < m.fio.length && <button type="button" onClick={() => setTudo(true)} className="text-[12px] underline self-start" style={{ color: MUDO }}>Ver mais {m.fio.length - falas.length} da conversa</button>}
      {falas.map((f) => (
        <article key={f.id} className="rounded-[12px] border px-3 py-2.5 text-[14px]" style={f.direcao === 'saida' ? { background: '#f7f8fa', borderColor: LINHA, marginLeft: 24 } : { background: '#fff', borderColor: LINHA }}>
          <div className="flex justify-between gap-2 text-[12px]" style={{ color: MUDO }}><b className="truncate" style={{ color: TINTA }}>{f.direcao === 'saida' ? 'RBR Cargo' : nomeDe(f.de)}</b><time className="whitespace-nowrap">{quando(f.quando)}</time></div>
          <div className="whitespace-pre-wrap break-words mt-1">{f.texto}</div>
          {f.anexos.length > 0 && <div className="flex gap-1.5 flex-wrap mt-2">{f.anexos.map((a, k) => <span key={k} className="rounded-[8px] border px-2 py-1 text-[12px]" style={{ borderColor: LINHA, color: MUDO }}>Anexo: {a.nome}{a.tamanho ? `, ${Math.max(1, Math.round(a.tamanho / 1024))} KB` : ''} (abra na Hostinger)</span>)}</div>}
        </article>
      ))}
    </div>
  )
}

export function Cabecalho({ m, children }: { m: MsgAberta; children?: ReactNode }) {
  return (
    <header className="flex flex-col gap-1">
      <h2 className="text-[18px] font-bold leading-snug break-words" style={{ fontFamily: 'Archivo, sans-serif' }}>{m.assunto || 'Sem assunto'}</h2>
      <p className="text-[13px] break-words" style={{ color: MUDO }}>
        {m.direcao === 'saida' ? `Para ${m.para || '…'}` : <>{nomeDe(m.de)}{m.contato && nomeDe(m.de) !== m.contato ? `, ${m.contato}` : ''}</>}
        {m.cnpj && <> · <Link to={`/prospeccao?empresa=${m.cnpj}`} className="underline font-semibold" style={{ color: AC_TEXTO }}>{m.empresa ?? 'Abrir a empresa'}</Link></>}
      </p>
      {children}
    </header>
  )
}
