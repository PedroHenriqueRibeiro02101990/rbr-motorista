import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '@rbr/shared/supabaseClient'
import { Modal, Botao, Aviso } from '../financeiro/ui'
import { LinhaStatus, useStatusAcao } from '../StatusAcao'
import { rodarComLimite } from '../../../../supabase/functions/_shared/geminiResiliente.ts'
import CampoPeso from '../campos/CampoPeso'
import { estadoDaLeitura, ehFoto, ESPERA_FILA_MS, INTERVALO_FILA_MS, MSG_FOTO_SEM_LEITURA, MSG_OCUPADA, ROTULO_ESTADO, textoResumoVazio, type EstadoLeitura, type ResultadoLeitura, achadosDoPayload, montarPayload, titularesDoPayload, REPOM_CADASTRO_HABILITADO, resumoDoQueSeraCriado, temBloqueio, type DocumentoLido } from '../../lib/cadastroPorDocumentos'
import { conferenciaCruzada, TIPOS_DOCUMENTO, type Normalizado } from '../../../../supabase/functions/_shared/extracao-documentos.ts'
import { montarCorpoMotoristaRepom, montarCorpoVeiculoRepom, preChecagemRepom } from '../../../../supabase/functions/_shared/repomCadastro.ts'
import { formatarKg } from '../../../../supabase/functions/_shared/unidades-br.ts'

// Novo cadastro por documentos (Parte A, etapa 4).
// Fluxo: soltar varios arquivos -> o sistema classifica e le -> conferencia (documento ao lado, cor por confianca) -> Confirmar (RPC unica).
const BUCKET = 'cadastro-documentos'
const ROTULO_TIPO: Record<string, string> = {
  crlv: 'CRLV', cnh: 'CNH', rg: 'RG', cpf: 'CPF', rntrc: 'RNTRC/ANTT', comprovante_residencia: 'Comprovante de residência',
  dados_bancarios: 'Dados bancários', contrato_ciot_repom: 'Contrato CIOT Repom', vpr_vale_pedagio: 'VPR vale-pedágio', outro: 'Outro (não reconhecido)',
}
const COR_CONFIANCA = { alta: '#15803d', media: '#b45309', baixa: '#b91c1c' } as const
// Nome do campo do jeito que se lê na tela (o banco guarda "numero_registro").
const NOMES: Record<string, string> = { cpf: 'CPF', cnpj: 'CNPJ', rg: 'RG', ear: 'Exerce atividade remunerada (EAR)', pbt: 'Peso bruto total (PBT)', uf: 'UF', cep: 'CEP', rntrc: 'RNTRC', renavam: 'RENAVAM', data_nascimento: 'Data de nascimento', numero_registro: 'Número de registro', tipo_crlv: 'Tipo no documento', proprietario_nome: 'Proprietário', proprietario_documento: 'CPF ou CNPJ do proprietário', quantidade_eixos: 'Quantidade de eixos', capacidade_carga: 'Capacidade de carga', uf_licenciamento: 'UF do licenciamento', agencia: 'Agência', codigo_banco: 'Código do banco', municipio: 'Município', numero: 'Número', endereco: 'Endereço' }
const nomeDoCampo = (k: string) => NOMES[k] ?? (k.charAt(0).toUpperCase() + k.slice(1)).replace(/_/g, ' ')
const CAMPOS_PESO = new Set(['tara', 'capacidade_carga', 'pbt', 'cmt'])

interface Item { nome: string; path: string; tipo: string; normalizado: Normalizado | null; edicoes: Record<string, string | number | null>; erro?: string; url?: string; estado: EstadoLeitura; faltantes?: string[]; iaGratis?: boolean; origem?: string }
const limpa = (n: string) => n.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9._-]/g, '_').slice(-80)

/** Quem mandou pelo link: o que assinou e o Pix, para conferir ao lado dos documentos. */
export interface Autorizacao { aceite_nome: string | null; aceite_cpf: string | null; aceite_texto: string | null; aceite_ip: string | null; assinatura_path: string | null; concluido_em: string | null; pix: string | null }

export default function NovoCadastroPorDocumentos({ onFechar, quem, aoConcluir, onPreencherManual, recebidos, autorizacao, aoGravar }: {
  onFechar: () => void; quem?: string | null; aoConcluir?: () => void; onPreencherManual?: () => void
  /** arquivos que ja estao no bucket (o motorista mandou pelo link): sao lidos assim que a janela abre */
  recebidos?: { path: string; nome: string; tipo: string }[]
  autorizacao?: Autorizacao
  /** depois de gravado e conferido no banco, antes de fechar */
  aoGravar?: (motoristaId: string | null) => Promise<void>
}) {
  const [itens, setItens] = useState<Item[]>([])
  const [aviso, setAviso] = useState<string | null>(null)
  const [sel, setSel] = useState(0)
  const [concluidoComAviso, setConcluidoComAviso] = useState(false)
  const st = useStatusAcao(quem)
  const lote = useRef(`lote-${Date.now()}`)
  const hoje = new Date().toISOString().slice(0, 10)

  const docs: DocumentoLido[] = itens.map((i) => ({ path: i.path, tipo: i.tipo, normalizado: i.normalizado, edicoes: i.edicoes }))
  const payload = useMemo(() => montarPayload(docs), [itens]) // eslint-disable-line react-hooks/exhaustive-deps
  const achados = useMemo(() => achadosDoPayload(payload, hoje), [payload, hoje])
  // Preparo da Repom (so leitura; nenhuma chamada): o que falta no cadastro para a Repom aceitar
  const faltaRepom = useMemo(() => {
    const m = payload.motorista as Record<string, string | null> | undefined
    const out: string[] = []
    if (m) out.push(...montarCorpoMotoristaRepom({ nome: m.nome, cpf: m.cpf, cnh_numero_registro: m.cnh_numero_registro, data_nascimento: m.data_nascimento, cep: m.cep, logradouro: m.logradouro, numero_endereco: m.numero_endereco, bairro: m.bairro }).faltando.map((f) => `motorista: ${f}`))
    for (const [rot, v, reb] of [['cavalo', payload.cavalo, false], ['carreta', payload.carreta, true]] as const) {
      if (!v) continue
      out.push(...montarCorpoVeiculoRepom({ placa: v.placa as string, quantidade_eixos: v.quantidade_eixos as number, e_reboque: reb }, { documento: v.proprietario_documento as string }).faltando.map((f) => `${rot}: ${f}`))
    }
    out.push(...preChecagemRepom({ motoristaCadastradoNaRepom: false, veiculoNoPrestador: false, eCavalo: !!payload.cavalo, temImplemento: !!payload.carreta }).map((p) => p.mensagem))
    return out
  }, [payload])
  const cruzada = useMemo(() => conferenciaCruzada(itens.map((i) => i.normalizado).filter(Boolean) as Normalizado[]), [itens])
  const bloqueado = temBloqueio(achados) || (!payload.motorista && !payload.cavalo && !payload.carreta)

  const setItem = (path: string, mudar: Partial<Item>) => setItens((l) => l.map((o) => (o.path === path ? { ...o, ...mudar } : o)))

  // UM arquivo por chamada: cada documento tem o proprio estado e os outros nao esperam por ele.
  async function lerUm(path: string, tipo?: string) {
    setItem(path, { estado: 'lendo', erro: undefined, iaGratis: false })
    const foto = ehFoto(path)
    try {
      const { data, error } = await supabase.functions.invoke('extrair-documento', { body: { modo: 'cadastro', bucket: BUCKET, arquivos: [{ path, tipo }] } })
      const x = (data as { resultados?: ResultadoLeitura[] } | null)?.resultados?.[0]
      const e = estadoDaLeitura(x, Boolean(error) || !data, foto)
      setItem(path, {
        estado: e.estado, tipo: x?.tipo ?? tipo ?? 'outro', normalizado: (x?.normalizado as Normalizado | null) ?? null, erro: e.mensagem,
        faltantes: x?.campos_faltantes ?? [], origem: x?.origem_leitura, iaGratis: x?.ia_gratis === true,
      })
      // Foto/scan (ou PDF lido so em parte): o Agente no PC le com a IA gratuita. Consulta em segundo plano para nao prender os outros arquivos.
      if (x?.na_fila && x.leitura_id) void aguardarFila(path, x.leitura_id, tipo, (x.normalizado as Normalizado | null) ?? null, x.campos_faltantes ?? [], foto)
    } catch {
      setItem(path, { estado: 'falhou_ia', erro: estadoDaLeitura(null, true, foto).mensagem })
    }
  }

  // Consulta curta (a cada 3 s, ate 60 s). Sem resposta: preenchimento manual com o que ja foi lido (nada se perde).
  async function aguardarFila(path: string, leituraId: string, tipo: string | undefined, parcial: Normalizado | null, faltantes: string[], foto: boolean) {
    const limite = Date.now() + ESPERA_FILA_MS
    while (Date.now() < limite) {
      await new Promise((r) => setTimeout(r, INTERVALO_FILA_MS))
      try {
        const { data } = await supabase.functions.invoke('extrair-documento', { body: { modo: 'consultar_fila', ids: [leituraId] } })
        const l = (data as { leituras?: { status: string; tipo?: string; normalizado?: Normalizado | null; mensagem?: string }[] } | null)?.leituras?.[0]
        if (l?.status === 'ok') {
          if (!l.normalizado) { setItem(path, { estado: 'nao_reconhecido', tipo: 'outro', erro: 'Documento não reconhecido; escolha o tipo na lista.' }); return }
          setItem(path, { estado: 'lido', tipo: l.tipo ?? tipo ?? 'outro', normalizado: l.normalizado, erro: undefined, faltantes: [], iaGratis: true, origem: 'ia' })
          return
        }
        if (l?.status === 'erro') break
      } catch { /* queda de rede momentanea: segue tentando ate o limite */ }
    }
    // Ultima reserva (Gemini): so se ligada no ambiente. Nunca antes do FreeLLM e nunca atrasa o caminho normal.
    if (import.meta.env.VITE_LEITURA_RESERVA_GEMINI === '1') {
      try {
        const { data } = await supabase.functions.invoke('extrair-documento', { body: { modo: 'cadastro', bucket: BUCKET, arquivos: [{ path, tipo, reserva: true }] } })
        const x = (data as { resultados?: ResultadoLeitura[] } | null)?.resultados?.[0]
        if (x?.sucesso && x.normalizado && !x.na_fila) { setItem(path, { estado: 'lido', tipo: x.tipo ?? tipo ?? 'outro', normalizado: x.normalizado as Normalizado, erro: undefined, faltantes: [], origem: 'ia' }); return }
      } catch { /* segue para o manual */ }
    }
    if (parcial) setItem(path, { estado: 'parcial', normalizado: parcial, faltantes, erro: 'Li parte do documento pelo texto; a leitura automática está ocupada. Preencha os campos que faltam.' })
    else setItem(path, { estado: 'falhou_ia', erro: foto ? MSG_FOTO_SEM_LEITURA : MSG_OCUPADA })
  }

  async function aoSoltar(files: FileList | File[]) {
    const lista = Array.from(files)
    if (!lista.length) return
    setAviso(null)
    const paraLer: string[] = []
    for (const f of lista) {
      if (!/\.(pdf|png|jpe?g)$/i.test(f.name) || f.size === 0 || f.size > 10 * 1024 * 1024) { setItens((a) => [...a, { nome: f.name, path: '', tipo: 'outro', normalizado: null, edicoes: {}, erro: 'Use PDF, PNG ou JPG com até 10 MB.', estado: 'erro_arquivo' }]); continue }
      const path = `${lote.current}/${Date.now()}-${limpa(f.name)}`
      const { error } = await supabase.storage.from(BUCKET).upload(path, f, { contentType: f.type || undefined })
      if (error) { setItens((a) => [...a, { nome: f.name, path, tipo: 'outro', normalizado: null, edicoes: {}, erro: 'Não consegui enviar o arquivo. Tente de novo.', estado: 'erro_arquivo' }]); continue }
      const { data: url } = await supabase.storage.from(BUCKET).createSignedUrl(path, 3600)
      setItens((a) => [...a, { nome: f.name, path, tipo: 'outro', normalizado: null, edicoes: {}, url: url?.signedUrl, estado: 'lendo' }])
      paraLer.push(path)
    }
    // no maximo 2 chamadas ao mesmo tempo (limite por minuto do Gemini)
    await rodarComLimite(paraLer.map((path) => () => lerUm(path)), 2)
  }

  const [assinatura, setAssinatura] = useState<string | null>(null)
  useEffect(() => {
    if (autorizacao?.assinatura_path) void supabase.storage.from(BUCKET).createSignedUrl(autorizacao.assinatura_path, 3600).then(({ data }) => setAssinatura(data?.signedUrl ?? null))
  }, [autorizacao?.assinatura_path])
  const jaLeu = useRef(false)
  useEffect(() => {
    if (!recebidos?.length || jaLeu.current) return
    jaLeu.current = true
    void (async () => {
      const urls = await Promise.all(recebidos.map((r) => supabase.storage.from(BUCKET).createSignedUrl(r.path, 3600)))
      setItens(recebidos.map((r, i) => ({ nome: r.nome, path: r.path, tipo: r.tipo, normalizado: null, edicoes: {}, url: urls[i].data?.signedUrl, estado: 'lendo' as const })))
      await rodarComLimite(recebidos.map((r) => () => lerUm(r.path, r.tipo)), 2)
    })()
  }, [recebidos]) // eslint-disable-line react-hooks/exhaustive-deps

  async function trocarTipo(idx: number, tipo: string) {
    const it = itens[idx]
    if (!it.path) return
    await lerUm(it.path, tipo)
  }

  function editar(idx: number, campo: string, valor: string | number | null) {
    setItens((l) => l.map((o, i) => (i === idx ? { ...o, edicoes: { ...o.edicoes, [campo]: valor } } : o)))
  }

  async function confirmar() {
    let avisoComplemento: string | null = null
    let avisosRpc: string[] = []
    const gravado = await st.rodar({
      verbo: 'Cadastro gravado', enviando: 'Gravando o cadastro...',
      acao: async () => {
        const { data, error } = await (supabase as unknown as { rpc: (n: string, a: unknown) => Promise<{ data: unknown; error: { message: string } | null }> }).rpc('confirmar_cadastro_por_documentos', { p_payload: payload })
        if (error) throw new Error(error.message)
        // Complemento (RG e genero confirmados) para a Repom: tolerante a funcao ainda nao aplicada (nao derruba o cadastro).
        if (payload.complemento && payload.motorista?.cpf) {
          try {
            const { error: ec } = await (supabase as unknown as { rpc: (n: string, a: unknown) => Promise<{ error: { message: string } | null }> }).rpc('complementar_motorista_por_documentos', { p_cpf: payload.motorista.cpf, p_dados: payload.complemento })
            if (ec) avisoComplemento = ec.message
          } catch (e) {
            avisoComplemento = e instanceof Error ? e.message : String(e)
          }
        }
        const r = data as { motorista_id?: string; cavalo_id?: string; carreta_id?: string; avisos?: string[] }
        avisosRpc = Array.isArray(r?.avisos) ? r.avisos : []
        return r
      },
      // so mostra ok depois de reler o que foi gravado
      verificar: async (r) => {
        const ids = [r.cavalo_id, r.carreta_id].filter(Boolean) as string[]
        if (ids.length) {
          const { data } = await supabase.from('veiculos').select('id').in('id', ids)
          if ((data?.length ?? 0) !== ids.length) return false
        }
        if (r.motorista_id) {
          const { data } = await supabase.from('pessoas').select('id').eq('id', r.motorista_id).maybeSingle()
          if (!data) return false
        }
        return true
      },
    })
    // So fecha/recarrega se gravou de verdade; se falhou, a tela continua com o erro e o 'Tentar de novo'.
    if (!gravado) return
    if (aoGravar) {
      try { await aoGravar((gravado as { motorista_id?: string }).motorista_id ?? null) } catch { avisosRpc.push('O cadastro foi gravado, mas o link ainda aparece como não conferido. Use "Descartar" na lista.') }
    }
    // Se a RPC ou o complemento mandaram aviso (ex.: titular divergente mantido), a janela NAO fecha sozinha: a pessoa precisa ler.
    const avisosFinais = [...avisosRpc, ...(avisoComplemento ? [`Cadastro gravado, mas RG e gênero (usados no cadastro da Repom) não foram gravados: ${avisoComplemento}`] : [])]
    if (avisosFinais.length) { setAviso(avisosFinais.join(' | ')); setConcluidoComAviso(true); return }
    aoConcluir?.()
  }

  const atual = itens[sel]
  return (
    <Modal titulo="Novo cadastro por documentos" onFechar={onFechar} largura="max-w-6xl" fecharNoFundo={false}>
      <div className="flex flex-col gap-3">
        {autorizacao?.concluido_em && (
          <div className="rounded-xl border px-4 py-3 flex items-center gap-4 flex-wrap" style={{ borderColor: 'var(--linha)' }}>
            <div className="flex-1 basis-[260px] text-[13px]" style={{ color: 'var(--mudo)' }}>
              <div className="text-[14px] font-semibold" style={{ color: 'var(--tinta)' }}>Autorizado por {autorizacao.aceite_nome}</div>
              CPF {autorizacao.aceite_cpf?.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4')}, em {new Date(autorizacao.concluido_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}{autorizacao.aceite_ip ? `, IP ${autorizacao.aceite_ip}` : ''}.
              {autorizacao.pix && <div>Pix para receber: <b style={{ color: 'var(--tinta)' }}>{autorizacao.pix}</b>. Anote no cadastro depois de confirmar.</div>}
              <details className="mt-1"><summary className="cursor-pointer font-semibold" style={{ color: 'var(--ac-texto)' }}>Ver o texto que ele aceitou</summary><p className="mt-1">{autorizacao.aceite_texto}</p></details>
            </div>
            {assinatura && <img src={assinatura} alt={`Assinatura de ${autorizacao.aceite_nome}`} className="h-16 rounded-lg border bg-white" style={{ borderColor: 'var(--linha)' }} />}
          </div>
        )}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); void aoSoltar(e.dataTransfer.files) }}
          className="border-2 border-dashed rounded-lg p-4 text-center text-sm"
          style={{ borderColor: 'var(--rbr-border)' }}
        >
          Solte aqui o CRLV do cavalo, o CRLV da carreta, a CNH, o RNTRC, o comprovante de residência e os dados bancários.
          <div className="mt-2">
            <label className="underline cursor-pointer font-semibold">
              ou escolha os arquivos
              <input type="file" multiple accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/*" className="hidden" onChange={(e) => { if (e.target.files) void aoSoltar(e.target.files); e.target.value = '' }} />
            </label>
          </div>
        </div>
        <LinhaStatus estado={st.estado} onTentarDeNovo={st.tentarDeNovo} />
        {aviso && <Aviso tipo="atencao">{aviso}</Aviso>}
        {cruzada.map((m) => <Aviso key={m} tipo="atencao">{m}</Aviso>)}

        {itens.length > 0 && (
          <div className="grid gap-3 md:grid-cols-[220px_1fr]">
            <ul className="flex flex-col gap-1">
              {itens.map((i, idx) => (
                <li key={i.path || i.nome}>
                  <button type="button" onClick={() => setSel(idx)} className="w-full text-left rounded px-2 py-1.5 text-xs" style={{ background: idx === sel ? 'var(--rbr-surface-2, #eef2f7)' : 'transparent', border: '1px solid var(--rbr-border)' }}>
                    <div className="font-semibold truncate">{i.nome}</div>
                    <div>{i.estado === 'lido' ? (ROTULO_TIPO[i.tipo] ?? i.tipo) : ROTULO_ESTADO[i.estado]}{i.estado === 'lido' && i.iaGratis ? ' (IA gratuita)' : ''}</div>
                  </button>
                </li>
              ))}
            </ul>
            {atual && (
              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded border overflow-hidden" style={{ borderColor: 'var(--rbr-border)', minHeight: 240 }}>
                  {atual.url ? (/\.pdf$/i.test(atual.nome) ? <iframe title={atual.nome} src={atual.url} className="w-full" style={{ height: 420 }} /> : <img src={atual.url} alt={atual.nome} className="w-full" />) : <div className="p-3 text-xs">Sem previa.</div>}
                </div>
                <div className="flex flex-col gap-2 text-xs">
                  <label className="flex items-center gap-2">Tipo do documento
                    <select value={atual.tipo} onChange={(e) => void trocarTipo(sel, e.target.value)} className="border rounded px-1.5 py-1" style={{ borderColor: 'var(--rbr-border)' }}>
                      {TIPOS_DOCUMENTO.map((t) => <option key={t} value={t}>{ROTULO_TIPO[t]}</option>)}
                    </select>
                  </label>
                  {atual.estado === 'falhou_ia' && (
                    <div role="alert" className="rounded border p-2 flex flex-col gap-1" style={{ borderColor: COR_CONFIANCA.media }}>
                      <div className="font-semibold">{atual.erro ?? 'A leitura automática está ocupada.'}</div>
                      <div className="flex gap-3 items-center">
                        <Botao onClick={() => void lerUm(atual.path, atual.tipo === 'outro' ? undefined : atual.tipo)}>Tentar de novo</Botao>
                        <button type="button" className="underline font-semibold" onClick={onPreencherManual ?? onFechar}>Preencher manualmente</button>
                      </div>
                    </div>
                  )}
                  {atual.estado === 'lendo' && <div style={{ color: 'var(--rbr-muted)' }}>{atual.erro ?? 'Lendo o documento...'}</div>}
                  {atual.iaGratis && <Aviso tipo="atencao">Lido por IA gratuita: confira todos os campos com o documento.</Aviso>}
                  {atual.estado === 'parcial' && <Aviso tipo="atencao">{atual.erro ?? 'Li parte do documento; confira e preencha o que falta.'}{atual.faltantes?.length ? ` Faltam: ${atual.faltantes.map(nomeDoCampo).join(', ')}.` : ''}</Aviso>}
                  {atual.erro && atual.estado !== 'falhou_ia' && atual.estado !== 'lendo' && atual.estado !== 'parcial' && <Aviso tipo="atencao">{atual.erro}</Aviso>}
                  {atual.normalizado?.avisos.map((a) => <Aviso key={a} tipo="atencao">{a}</Aviso>)}
                  {atual.normalizado && Object.entries(atual.normalizado.campos).map(([k, c]) => {
                    const editado = k in atual.edicoes
                    const vazioOuBaixo = c.valor === null || c.confianca === 'baixa'
                    return (
                      <div key={k} className="flex flex-col gap-0.5" style={{ borderLeft: `3px solid ${COR_CONFIANCA[c.confianca]}`, paddingLeft: 6 }}>
                        <span className="font-semibold">{nomeDoCampo(k)}{vazioOuBaixo && !editado ? (atual.faltantes?.includes(k) ? ' (falta: preencha)' : ' (confira: obrigatório)') : ''}</span>
                        {CAMPOS_PESO.has(k) ? (
                          <CampoPeso rotulo={k === 'tara' ? 'Tara' : 'Peso'} value={editado ? (atual.edicoes[k] as number | null) : (c.valor as number | null)} onChange={(e) => editar(sel, k, e.target.value === '' ? null : Number(e.target.value))} className="border rounded px-1.5 py-1" style={{ borderColor: 'var(--rbr-border)' }} />
                        ) : (
                          <input value={String(editado ? (atual.edicoes[k] ?? '') : (c.valor ?? ''))} onChange={(e) => editar(sel, k, e.target.value)} className="border rounded px-1.5 py-1" style={{ borderColor: 'var(--rbr-border)' }} />
                        )}
                        {c.observacao && <span style={{ color: COR_CONFIANCA.media }}>{c.observacao}</span>}
                        {c.valor === null && c.motivo_nulo && <span style={{ color: 'var(--rbr-muted)' }}>{c.motivo_nulo}</span>}
                        {k === 'tara' && atual.tipo === 'crlv' && atual.normalizado?.deducoes.tara_derivada_crlv && (
                          <label className="flex items-center gap-1" style={{ color: COR_CONFIANCA.media }}>
                            <input type="checkbox" checked={atual.edicoes.tara_derivada === 1} onChange={(e) => editar(sel, 'tara_derivada', e.target.checked ? 1 : 0)} />
                            Usar tara derivada do CRLV: {formatarKg(Number(atual.normalizado.deducoes.tara_derivada_crlv.valor))} (PBT menos capacidade)
                          </label>
                        )}
                      </div>
                    )
                  })}
                  {atual.normalizado && Object.entries(atual.normalizado.deducoes).filter(([k]) => k === 'genero' || k === 'idade').map(([k, d]) => (
                    <div key={k} style={{ color: 'var(--rbr-muted)' }}>Sugestão ({d.origem}, confiança {d.confianca}): {k} = {String(d.valor)} (nada é gravado sem a sua confirmação)</div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="rounded border p-2 text-xs flex flex-col gap-1" style={{ borderColor: 'var(--rbr-border)' }}>
          <div className="font-semibold">Vai criar: {payload.motorista || payload.cavalo || payload.carreta ? resumoDoQueSeraCriado(payload) : textoResumoVazio(itens.map((i) => i.estado))}</div>
          {titularesDoPayload(payload).map((t) => <div key={t} style={{ color: 'var(--rbr-muted)' }}>{t}</div>)}
          {achados.map((a, i) => <div key={i} style={{ color: a.nivel === 'bloqueio' ? 'var(--rbr-danger)' : COR_CONFIANCA.media }}>{a.nivel === 'bloqueio' ? 'Corrija: ' : 'Aviso: '}{a.mensagem}</div>)}
        </div>
        {REPOM_CADASTRO_HABILITADO && faltaRepom.length > 0 && (
          <div className="rounded border p-2 text-xs" style={{ borderColor: 'var(--rbr-border)' }}>
            <div className="font-semibold">Para cadastrar na Repom ainda falta:</div>
            {faltaRepom.map((f) => <div key={f}>- {f}</div>)}
          </div>
        )}
        <div className="flex justify-end gap-2">
          {REPOM_CADASTRO_HABILITADO && <Botao variante="secundario" disabled title="Desligado: o envio para a Repom só entra depois da liberação">Cadastrar na Repom</Botao>}
          <Botao variante="secundario" onClick={concluidoComAviso ? (aoConcluir ?? onFechar) : onFechar}>Fechar</Botao>
          <Botao onClick={() => void confirmar()} disabled={bloqueado || st.enviando || concluidoComAviso}>Confirmar cadastro</Botao>
        </div>
      </div>
    </Modal>
  )
}
