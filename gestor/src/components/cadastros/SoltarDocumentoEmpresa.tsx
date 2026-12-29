import { useState } from 'react'
import type { EmpresaAchada } from '../../lib/cnpjDoArquivo'
import { lerArquivoEmpresa } from '../../lib/lerArquivoEmpresa'

const cnpjBonito = (c: string) => c.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5')

/** Primeiro passo de cliente, agenciador, fornecedor e transportadora: soltou o documento, o sistema acha o CNPJ e o formulário se preenche. */
export default function SoltarDocumentoEmpresa({ onCnpj }: { onCnpj: (cnpj: string) => void }) {
  const [arrastando, setArrastando] = useState(false)
  const [lendo, setLendo] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [achado, setAchado] = useState<string | null>(null)
  const [opcoes, setOpcoes] = useState<EmpresaAchada[]>([])

  const usar = (e: EmpresaAchada) => { setOpcoes([]); setAchado(e.cnpj); onCnpj(e.cnpj) }
  async function ler(f?: File) {
    if (!f || lendo) return
    setLendo(f.name)
    setErro(null)
    setAchado(null)
    setOpcoes([])
    try {
      const l = await lerArquivoEmpresa(f)
      if (l.length === 1) usar(l[0])
      else setOpcoes(l.slice(0, 6))
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não consegui ler. Digite o CNPJ.')
    } finally {
      setLendo(null)
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div
        onDragOver={(e) => { e.preventDefault(); setArrastando(true) }}
        onDragLeave={() => setArrastando(false)}
        onDrop={(e) => { e.preventDefault(); setArrastando(false); void ler(e.dataTransfer.files[0]) }}
        className="rounded-2xl border-2 border-dashed px-5 py-4 flex flex-col md:flex-row md:items-center gap-3 justify-between"
        style={{ borderColor: arrastando ? 'var(--ac)' : 'var(--rbr-border)', background: arrastando ? 'var(--ac-suave)' : '#fafbfd' }}
      >
        <div aria-live="polite">
          <div className="text-[14px] font-bold" style={{ color: 'var(--tinta)' }}>{lendo ? `Lendo ${lendo}…` : achado ? `Achei o CNPJ ${cnpjBonito(achado)}` : 'Solte aqui o cartão CNPJ, o contrato social ou uma nota'}</div>
          <div className="text-[13px] mt-0.5" style={{ color: 'var(--mudo)' }}>{achado ? 'Preenchi com os dados da Receita. Confira e salve.' : 'PDF, XML ou foto. O sistema acha a empresa e preenche sozinho. Se preferir, digite o CNPJ abaixo.'}</div>
        </div>
        <label className="text-[13px] font-bold px-4 min-h-11 flex items-center justify-center rounded-lg cursor-pointer whitespace-nowrap text-white" style={{ background: 'var(--ac)', opacity: lendo ? 0.6 : 1 }}>
          {achado ? 'Trocar arquivo' : 'Escolher arquivo'}
          <input type="file" accept=".pdf,.xml,image/*" className="sr-only" disabled={!!lendo} onChange={(e) => { void ler(e.target.files?.[0]); e.target.value = '' }} />
        </label>
      </div>
      {opcoes.length > 0 && (
        <div className="rounded-xl border px-4 py-3" style={{ borderColor: 'var(--linha)' }}>
          <div className="text-[13px] font-semibold mb-2">Este arquivo tem mais de uma empresa. Qual você quer cadastrar?</div>
          <div className="flex gap-2 flex-wrap">
            {opcoes.map((o) => <button key={o.cnpj} type="button" onClick={() => usar(o)} className="text-left text-[13px] font-semibold rounded-lg border px-3 py-2 min-h-10" style={{ borderColor: 'var(--linha)', color: 'var(--ac-texto)' }}>{o.nome && <span className="block">{o.nome}</span>}{cnpjBonito(o.cnpj)}</button>)}
          </div>
        </div>
      )}
      {erro && <div role="alert" className="text-[13px] font-semibold" style={{ color: '#b42318' }}>{erro}</div>}
    </div>
  )
}
