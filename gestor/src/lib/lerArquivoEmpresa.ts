import { supabase } from '@rbr/shared/supabaseClient'
import { empresasDoTexto, type EmpresaAchada } from './cnpjDoArquivo'
import { minhaPessoaId } from './avisosNaoLidos'
import { lerParametro } from './financeiro'

const PREVIA = import.meta.env.VITE_DEMO === 'true'

async function textoDoPdf(f: File): Promise<string> {
  const { extractText, getDocumentProxy } = await import('unpdf')
  const { text } = await extractText(await getDocumentProxy(new Uint8Array(await f.arrayBuffer())), { mergePages: true })
  return text
}

/** Empresas citadas no arquivo. PDF e XML são lidos aqui no navegador; foto vai para a leitura por IA. Lança mensagem pronta para a tela. */
export async function lerArquivoEmpresa(f: File): Promise<EmpresaAchada[]> {
  if (f.size === 0 || f.size > 10 * 1024 * 1024) throw new Error('Mande um arquivo de até 10 MB.')
  const nossa = await lerParametro<{ cnpj?: string }>('dados_empresa').catch(() => null)
  const ignorar = nossa?.cnpj ? [nossa.cnpj] : []
  const vazio = new Error('Não achei o CNPJ neste arquivo. Digite o CNPJ que eu busco o resto na Receita.')
  if (/\.xml$/i.test(f.name) || f.type.includes('xml')) {
    const l = empresasDoTexto(await f.text(), ignorar)
    if (!l.length) throw vazio
    return l
  }
  if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') {
    const l = empresasDoTexto(await textoDoPdf(f).catch(() => ''), ignorar)
    if (l.length) return l
    // PDF escaneado não tem texto: segue como foto.
  } else if (!f.type.startsWith('image/')) throw new Error('Mande PDF, XML ou foto.')
  if (PREVIA) return [{ cnpj: '11222333000181', nome: null }]
  const eu = await minhaPessoaId()
  if (!eu) throw vazio
  const path = `pessoa/${eu}/cadastro-empresa/${Date.now()}.${/\.(\w{3,4})$/.exec(f.name)?.[1]?.toLowerCase() ?? 'jpg'}`
  const up = await supabase.storage.from('documentos-pessoais').upload(path, f, { contentType: f.type || undefined })
  if (up.error) throw new Error('Não consegui enviar a foto. Tente de novo ou digite o CNPJ.')
  const { data, error } = await supabase.functions.invoke('extrair-documento', { body: { tipo: 'cartao_cnpj', path } })
  if (error || !data?.sucesso) throw new Error('A leitura de foto está ocupada agora. Digite o CNPJ que eu busco o resto na Receita.')
  const l = empresasDoTexto(String((data.campos ?? data.dados ?? {}).cnpj ?? ''), ignorar)
  if (!l.length) throw vazio
  return l
}
