import { useCallback, useEffect, useState } from 'react'
import type { Pessoa } from '../../lib/operacaoDetalhe'
import { carregarDetalhe, type DetalheOperacao, type Documento } from '../../lib/operacaoDetalhe'
import { ciotAplicavel, docPor } from '../../lib/etapasOperacao'
import { mensagemClara } from '../../lib/mensagemClara'
import { mostrarToast } from '../../lib/toast'
import CartaoVpo from './CartaoVpo'
import CiotEfrete from './CiotEfrete'
import CiotOperacao from './CiotOperacao'
import EmitirRepom from './EmitirRepom'
import { AcoesDocumento } from './OperacaoFluxo'

// O que era do CIOT dentro da carga e agora é só do Fiscal (decisão do Pedro, 22/12/2026): quem gera, prazos, piso do frete,
// CIOT do parceiro e o documento (enviar, aceitar à mão, não se aplica).
// `emitir`: telas do Fiscal sem o cartão de CIOT (NFS-e e operação de teste) também mostram a emissão aqui.
export default function CiotNoFiscal({ operacaoId, gestor, versao, emitir, comEfrete, semNumero, onMudou }: { operacaoId: string; gestor: Pessoa; versao?: string; emitir?: boolean; comEfrete?: boolean; semNumero?: boolean; onMudou?: () => void }) {
  const [d, setD] = useState<DetalheOperacao | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const recarregar = useCallback(async () => {
    try {
      setD(await carregarDetalhe(operacaoId))
      setErro(null)
    } catch (e) {
      setErro(mensagemClara((e as Error).message))
    }
  }, [operacaoId])
  useEffect(() => { void recarregar() }, [recarregar, versao])

  async function executar(fn: () => Promise<void>, sucesso?: string) {
    setSalvando(true)
    try {
      await fn()
      setErro(null)
      if (sucesso) mostrarToast(sucesso)
    } catch (e) {
      const texto = mensagemClara((e as { message?: string })?.message ?? String(e))
      setErro(texto)
      mostrarToast(`Não deu certo. ${texto}`, 'erro')
    } finally {
      await recarregar()
      onMudou?.()
      setSalvando(false)
    }
  }

  const aviso = erro && <div role="alert" className="text-[13px] rounded-lg px-3 py-2.5" style={{ background: '#FBE9E9', color: 'var(--rbr-danger)' }}>{erro}</div>
  if (!d) return aviso || null
  if (!ciotAplicavel(d)) return null
  const doc = docPor(d, 'ciot') as Documento | undefined
  const teste = d.operacao.eh_teste === true
  return (
    <div className="flex flex-col gap-3">
      {aviso}
      {emitir && comEfrete && <CiotEfrete operacaoId={operacaoId} ehTeste={teste} docs={d.documentos} placa={d.veiculo?.placa} onMudou={() => void recarregar()} />}
      {emitir && comEfrete && teste && <CartaoVpo operacaoId={operacaoId} ehTeste placa={d.veiculo?.placa} />}
      {emitir && <EmitirRepom d={d} onMudou={() => { void recarregar(); onMudou?.() }} />}
      <CiotOperacao d={d} salvando={salvando} executar={executar} semNumero={semNumero} />
      {doc && <AcoesDocumento d={d} doc={doc} gestor={gestor} salvando={salvando} executar={executar} recarregar={recarregar} />}
    </div>
  )
}
