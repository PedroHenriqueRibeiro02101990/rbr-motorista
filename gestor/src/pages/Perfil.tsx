// Meu perfil: dados comerciais de quem vende. O sistema monta a assinatura e põe em todo e-mail. O gestor edita o de qualquer pessoa do comercial.
import { useEffect, useState, type FormEvent } from 'react'
import { lerPerfil, previaAssinatura, salvarPerfil, type DadosPerfil, type Perfil as TPerfil } from '../lib/comercialPerfil'
import { Cabecalho } from '../components/Cabecalho'
import { AC, LINHA, MUDO, campo } from '../components/prospeccao/estilo'

const CAMPOS: { k: keyof DadosPerfil; nome: string; dica: string; tipo?: string }[] = [
  { k: 'nome', nome: 'Nome', dica: 'Como o cliente chama você' }, { k: 'cargo', nome: 'Cargo', dica: 'Ex.: Comercial' }, { k: 'whatsapp', nome: 'WhatsApp', dica: '(11) 90000-0000', tipo: 'tel' },
  { k: 'telefone', nome: 'Telefone', dica: 'Opcional', tipo: 'tel' }, { k: 'email', nome: 'E-mail', dica: 'nome@rbrcargo.com.br', tipo: 'email' }, { k: 'frase', nome: 'Frase no fim', dica: 'Opcional. Ex.: Carga fechada em todo o Brasil' },
]

export default function Perfil() {
  const [p, setP] = useState<TPerfil | null>(null)
  const [d, setD] = useState<DadosPerfil | null>(null)
  const [erro, setErro] = useState('')
  const [salvo, setSalvo] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const abrir = (id?: string) => { setErro(''); setSalvo(false); void lerPerfil(id).then((x) => { setP(x); setD({ nome: x.nome, cargo: x.cargo, telefone: x.telefone, whatsapp: x.whatsapp, email: x.email, frase: x.frase }) }, (e) => setErro(e instanceof Error ? e.message : 'Não consegui ler o perfil.')) }
  useEffect(() => abrir(), [])

  async function salvar(e: FormEvent) {
    e.preventDefault()
    if (!p || !d) return
    setOcupado(true); setErro('')
    try { await salvarPerfil(p.pessoa_id, d); setSalvo(true) } catch (x) { setErro(x instanceof Error ? x.message : 'Não consegui salvar.') } finally { setOcupado(false) }
  }
  return (
    <div className="flex flex-col gap-3 max-w-[960px]">
      <Cabecalho titulo="Perfil e assinatura" sub="Estes dados formam a assinatura que entra sozinha em todo e-mail enviado pelo sistema.">
        {p && p.equipe.length > 1 && <label className="text-[13px] flex items-center gap-2">De quem
          <select value={p.pessoa_id} onChange={(e) => abrir(e.target.value)} className={campo} style={{ borderColor: LINHA }}>{p.equipe.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></label>}
      </Cabecalho>
      {erro && <p role="alert" className="rounded-[12px] border bg-white px-3 py-2.5 text-[13px]" style={{ borderColor: LINHA, color: 'var(--rbr-danger)' }}>{erro}</p>}
      {d && (
        <form onSubmit={(e) => void salvar(e)} className="bg-white rounded-[14px] border p-4 md:p-5 grid gap-5 md:grid-cols-2 items-start" style={{ borderColor: LINHA }}>
          <div className="flex flex-col gap-3">
            {CAMPOS.map((c) => <label key={c.k} className="text-[13px] font-semibold flex flex-col gap-1">{c.nome}
              <input type={c.tipo ?? 'text'} value={d[c.k]} placeholder={c.dica} maxLength={c.k === 'frase' ? 160 : 80} onChange={(e) => { setSalvo(false); setD({ ...d, [c.k]: e.target.value }) }} className={`${campo} font-normal`} style={{ borderColor: LINHA }} /></label>)}
          </div>
          <div className="flex flex-col gap-2 md:sticky md:top-20">
            <b className="text-[13px]">Como sai no e-mail</b>
            <div className="rounded-[12px] border p-4 text-[14px] whitespace-pre-wrap break-words" style={{ borderColor: LINHA, background: '#fafbfc' }}><span style={{ color: MUDO }}>…texto do e-mail</span>{'\n\n--\n'}{previaAssinatura(d)}</div>
            <p className="text-[12px]" style={{ color: MUDO }}>Vai em texto, sem imagem: assim o e-mail tem menos chance de cair no spam do cliente.</p>
            <div className="flex items-center gap-3">
              <button type="submit" disabled={ocupado || d.nome.trim().length < 2} className="rounded-[10px] px-5 py-2.5 text-[14px] font-semibold text-white disabled:opacity-50" style={{ background: AC }}>{ocupado ? 'Salvando…' : 'Salvar'}</button>
              {salvo && <span role="status" className="text-[13px]" style={{ color: 'var(--rbr-positive)' }}>Salvo. Já vale para o próximo e-mail.</span>}
            </div>
          </div>
        </form>
      )}
    </div>
  )
}
