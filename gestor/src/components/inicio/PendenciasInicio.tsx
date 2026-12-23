import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import type { CargaMapa } from '../mapa/MapaOperacional'
import AssumirOperacao from '../operacao/AssumirOperacao'
import ContinuarCarga from '../operacao/ContinuarCarga'
import { avisarMudanca, useAoVivo } from '../../lib/aoVivo'
import { lerAvisosAbertos, resolverAviso } from '../../lib/avisosNaoLidos'
import { avisosSemRepetir, type AvisoAberto, type CargaDia } from '../../lib/cargasDoDia'
import { comPendencia } from '../../lib/cargasDoDiaDb'
import { lerConvites, type Convite } from '../../lib/conviteCadastro'
import { separarEntrada } from '../../lib/comercialCaixa'
import { listar } from '../../lib/comercialCaixaDb'
import { useNumerosOperacoes } from '../../lib/numeroServicoDb'
import { mensagemClara } from '../../lib/mensagemClara'
import { plural } from '../../lib/plural'
import { textoRetorno } from '../../lib/prospeccaoTrab'
import { lerRetornos, registrar, type Retorno } from '../../lib/prospeccaoTrabDb'
import { mostrarToast } from '../../lib/toast'
import { haQuanto } from './util'

// Tudo o que espera alguém, em um cartão só no fim do Início. Fechado, é uma linha. Aberto, cada item tem o botão que leva à tela
// certa ou resolve ali mesmo. Nada fica guardado aqui: a lista é calculada dos registros, então o que foi resolvido some.
const LINHA = { borderColor: 'var(--linha)' }
const FORTE = 'text-[13px] font-semibold px-3.5 min-h-10 inline-flex items-center rounded-lg text-white whitespace-nowrap disabled:opacity-60'
const LEVE = 'text-[13px] font-semibold px-3.5 min-h-10 inline-flex items-center rounded-lg border bg-white whitespace-nowrap'

function Grupo({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="pt-1 pb-2">
      <h3 className="px-5 pt-3 pb-1 text-[13px] font-semibold" style={{ color: 'var(--mudo)' }}>{titulo}</h3>
      {children}
    </section>
  )
}
function Item({ numero, titulo, sub, falta, perigo, acoes, children }: { numero?: string; titulo: string; sub: string; falta: string; perigo?: boolean; acoes: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="px-5 py-3 border-t first-of-type:border-t-0" style={LINHA}>
      <div className="flex items-center gap-x-5 gap-y-2 flex-wrap">
        <div className="min-w-0 flex-1 basis-[180px]">
          <div className="text-[14px] font-semibold truncate" style={{ color: 'var(--tinta)' }}>{numero && <span className="font-mono text-[13px] font-bold mr-2" style={{ color: 'var(--ac-texto)' }}>{numero}</span>}{titulo}</div>
          <div className="text-[13px] truncate" style={{ color: 'var(--mudo)' }}>{sub}</div>
        </div>
        <div className="text-[13px] flex-1 basis-[200px]" style={{ color: perigo ? '#b42318' : 'var(--tinta)' }}>{falta}</div>
        <div className="flex gap-2 sm:min-w-[250px] sm:justify-end">{acoes}</div>
      </div>
      {children && <div className="mt-3">{children}</div>}
    </div>
  )
}

function LigarDeNovo({ r, onFeito }: { r: Retorno; onFeito: () => void }) {
  const [nota, setNota] = useState('')
  const [quando, setQuando] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const salvar = async (como: 'atendeu' | 'ligar_depois') => {
    if (como === 'atendeu' && nota.trim().length < 3) return setErro('Escreva em uma linha o que conversaram.')
    if (como === 'ligar_depois' && !quando) return setErro('Escolha o dia para ligar de novo.')
    setOcupado(true)
    setErro(null)
    try {
      await registrar(r.cnpj, 'ligacao', como, nota.trim(), como === 'ligar_depois' ? new Date(`${quando}T09:00:00`) : undefined)
      mostrarToast(como === 'atendeu' ? 'Conversa anotada.' : 'Marcado para o novo dia.')
      onFeito()
    } catch (e) {
      setErro(mensagemClara(e, 'Não consegui salvar. Tente de novo.'))
      setOcupado(false)
    }
  }
  const campo = 'border rounded-lg px-3 min-h-10 text-[14px] bg-white'
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2 flex-wrap">
        <input value={nota} onChange={(e) => setNota(e.target.value)} placeholder="O que conversaram?" aria-label="O que conversaram" className={`${campo} flex-1 basis-[220px]`} style={LINHA} />
        <button type="button" disabled={ocupado} onClick={() => void salvar('atendeu')} className={FORTE} style={{ background: 'var(--ac)' }}>Já conversei</button>
      </div>
      <div className="flex gap-2 flex-wrap items-center text-[13px]" style={{ color: 'var(--mudo)' }}>
        Não deu agora? Ligar em
        <input type="date" value={quando} min={new Date().toLocaleDateString('sv-SE')} onChange={(e) => setQuando(e.target.value)} aria-label="Novo dia para ligar" className={campo} style={LINHA} />
        <button type="button" disabled={ocupado} onClick={() => void salvar('ligar_depois')} className={LEVE} style={{ ...LINHA, color: 'var(--ac-texto)' }}>Adiar</button>
      </div>
      {erro && <div role="alert" className="text-[13px] font-semibold" style={{ color: '#b42318' }}>{erro}</div>}
    </div>
  )
}

export default function PendenciasInicio({ cargas, semSinal, comercial, erro }: { cargas: CargaDia[] | null; semSinal: CargaMapa[]; comercial: boolean; erro: boolean }) {
  const [aberto, setAberto] = useState(false)
  const [resolvendo, setResolvendo] = useState<string | null>(null)
  const [retornos, setRetornos] = useState<Retorno[] | null>(null)
  const [conversas, setConversas] = useState<number | null>(null)
  const [avisos, setAvisos] = useState<AvisoAberto[] | null>(null)
  const [cadastros, setCadastros] = useState<Convite[]>([])
  const topo = useRef<HTMLElement>(null)

  const ler = useCallback(() => {
    void lerAvisosAbertos().then(setAvisos, () => setAvisos([]))
    void lerConvites().then((l) => setCadastros(l.filter((c) => c.concluido_em)), () => setCadastros([])) // sem acesso aos cadastros: não conta
    if (!comercial) { setRetornos([]); setConversas(0); return }
    void lerRetornos().then(setRetornos, () => setRetornos([]))
    void listar('entrada', '').then((l) => setConversas(separarEntrada(l.itens).primeiro.length), () => setConversas(0)) // sem acesso às Conversas: não conta
  }, [comercial])
  useEffect(() => { ler() }, [ler])
  useAoVivo(ler)

  const lista = comPendencia(cargas ?? [])
  const agora = new Date()
  const ligar = (retornos ?? []).flatMap((i) => { const t = textoRetorno(i, agora); return t && t.tom !== 'futuro' ? [{ i, t }] : [] })
  const outros = avisosSemRepetir(avisos ?? [], new Set(lista.map((c) => c.id)))
  const numeroDe = useNumerosOperacoes([...lista.map((c) => c.id), ...semSinal.map((c) => c.id), ...outros.flatMap((a) => (a.referencia_id ? [a.referencia_id] : []))])
  const lido = cargas !== null && retornos !== null && conversas !== null && avisos !== null
  const total = lista.length + ligar.length + (conversas ?? 0) + semSinal.length + cadastros.length + outros.length
  const partes = [
    lista.length && plural(lista.length, 'carga', 'cargas'), semSinal.length && plural(semSinal.length, 'viagem sem sinal', 'viagens sem sinal'), conversas && plural(conversas, 'cliente esperando resposta', 'clientes esperando resposta'),
    cadastros.length && plural(cadastros.length, 'motorista para cadastrar', 'motoristas para cadastrar'), ligar.length && plural(ligar.length, 'ligação para hoje', 'ligações para hoje'), outros.length && plural(outros.length, 'aviso', 'avisos'),
  ].filter(Boolean).join(' · ')

  if (erro) return <div className="bg-white border rounded-2xl px-5 py-4 text-[14px]" style={LINHA}>Não consegui conferir as pendências agora. <Link to="/operacoes" className="font-semibold underline" style={{ color: 'var(--ac-texto)' }}>Ver as operações</Link></div>
  if (!lido) return <div role="status" className="bg-white border rounded-2xl px-5 py-4 text-[14px]" style={{ ...LINHA, color: 'var(--mudo)' }}>Conferindo as pendências…</div>
  if (total === 0) return (
    <div className="bg-white border rounded-2xl px-5 py-4 flex items-center gap-3 text-[14px]" style={LINHA}>
      <span className="w-7 h-7 rounded-full grid place-items-center text-[13px] font-bold" style={{ background: '#e7f5ec', color: 'var(--rbr-positive)' }} aria-hidden>✓</span>
      Nenhuma pendência. Está tudo andando.
    </div>
  )

  const depois = () => { setResolvendo(null); avisarMudanca(); ler() }
  const alternar = (k: string) => setResolvendo((x) => (x === k ? null : k))
  const aqui = (k: string) => <button type="button" aria-expanded={resolvendo === k} onClick={() => alternar(k)} className={resolvendo === k ? LEVE : FORTE} style={resolvendo === k ? { ...LINHA, color: 'var(--ac-texto)' } : { background: 'var(--ac)' }}>{resolvendo === k ? 'Fechar' : 'Resolver aqui'}</button>
  const ir = (para: string, rotulo: string, forte = false) => <Link to={para} className={forte ? FORTE : LEVE} style={forte ? { background: 'var(--ac)' } : { ...LINHA, color: 'var(--ac-texto)' }}>{rotulo}</Link>
  // Emitir documento e escolher motorista pedem a tela inteira; o resto se resolve sem sair daqui.
  const resolveAqui = (c: CargaDia) => c.pos?.coluna === 'para_assumir' || (c.pendencia!.onde === 'operacoes' && c.pendencia!.peso > 0 && !['sem_motorista', 'travado'].includes(c.pos?.coluna ?? '') && !(c.pos?.coluna === 'alocado' && c.pos.faltam.length))

  return (
    <section ref={topo} className="bg-white border rounded-2xl overflow-hidden scroll-mt-20" style={LINHA}>
      <button type="button" aria-expanded={aberto} onClick={() => { setAberto((v) => !v); if (!aberto) setTimeout(() => topo.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60) }} className="w-full px-5 py-4 flex items-center gap-4 text-left hover:bg-[#fafbfc]">
        <span className="min-w-9 h-9 px-2 rounded-xl grid place-items-center text-[15px] font-bold tabular-nums" style={{ background: 'var(--ac-suave)', color: 'var(--ac-texto)' }}>{total}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold" style={{ color: 'var(--tinta)' }}>Pendências</span>
          <span className="block text-[13px]" style={{ color: 'var(--mudo)' }}>{partes}</span>
        </span>
        <span className="text-[13px] font-semibold whitespace-nowrap" style={{ color: 'var(--ac-texto)' }}>{aberto ? 'Fechar' : 'Ver e resolver'}</span>
      </button>
      {aberto && (
        <div className="border-t divide-y" style={LINHA}>
          {semSinal.length > 0 && (
            <Grupo titulo="Viagens sem sinal">
              {semSinal.map((c) => <Item key={c.id} numero={numeroDe(c.id)} titulo={c.motorista ?? 'Motorista'} sub={`${c.origem} → ${c.destino}`} falta={c.ultima ? `Última posição ${haQuanto(c.ultima.em)}` : 'Sem posição'} perigo acoes={ir(`/operacoes?op=${c.id}`, 'Abrir viagem', true)} />)}
            </Grupo>
          )}
          {lista.length > 0 && (
            <Grupo titulo="Cargas">
              {lista.map((c) => {
                const p = c.pendencia!, podeAqui = resolveAqui(c)
                return (
                  <Item key={c.id} numero={numeroDe(c.id)} titulo={c.cliente} sub={`${c.origem} → ${c.destino}`} falta={p.texto} perigo={p.peso === 0} acoes={<>{podeAqui && aqui(c.id)}{ir(`/${p.onde}?op=${c.id}`, p.onde === 'fiscal' ? 'Ir para o Fiscal' : c.pos?.coluna === 'sem_motorista' ? 'Escolher motorista' : 'Abrir carga', !podeAqui)}</>}>
                    {resolvendo === c.id && (c.pos?.coluna === 'para_assumir' ? <AssumirOperacao operacaoId={c.id} onMudou={depois} /> : <ContinuarCarga operacaoId={c.id} onMudou={avisarMudanca} />)}
                  </Item>
                )
              })}
            </Grupo>
          )}
          {!!conversas && (
            <Grupo titulo="Clientes">
              <Item titulo={conversas === 1 ? '1 cliente esperando resposta' : `${conversas} clientes esperando resposta`} sub="A IA já deixou um rascunho quando conseguiu" falta="" acoes={ir('/conversas', 'Responder', true)} />
            </Grupo>
          )}
          {cadastros.length > 0 && (
            <Grupo titulo="Motoristas">
              {cadastros.map((c) => <Item key={c.id} titulo={c.nome} sub={`Assinou ${haQuanto(c.concluido_em)}`} falta="Mandou os documentos, falta conferir" acoes={ir(`/cadastros?aba=motoristas&convite=${c.id}`, 'Conferir e cadastrar', true)} />)}
            </Grupo>
          )}
          {ligar.length > 0 && (
            <Grupo titulo="Ligar de novo">
              {ligar.map(({ i, t }) => (
                <Item key={i.cnpj} titulo={i.empresa} sub={[i.municipio && `${i.municipio} ${i.uf ?? ''}`.trim(), i.responsavel_nome?.split(' ')[0]].filter(Boolean).join(' · ')} falta={t.texto} perigo={t.tom === 'vencido'} acoes={<>{aqui(i.cnpj)}{ir(`/prospeccao?empresa=${i.cnpj}`, 'Abrir ficha')}</>}>
                  {resolvendo === i.cnpj && <LigarDeNovo r={i} onFeito={depois} />}
                </Item>
              ))}
            </Grupo>
          )}
          {outros.length > 0 && (
            <Grupo titulo="Avisos">
              {outros.map((a) => (
                <Item key={a.id} numero={a.referencia_id ? numeroDe(a.referencia_id) : undefined} titulo={a.conteudo ?? 'Aviso'} sub={haQuanto(a.criado_em)} falta="" acoes={<>{a.referencia_id && ir(`/operacoes?op=${a.referencia_id}`, 'Abrir carga')}<button type="button" onClick={() => void resolverAviso(a.id).then(depois, () => mostrarToast('Não consegui marcar agora. Tente de novo.'))} className={LEVE} style={{ ...LINHA, color: 'var(--ac-texto)' }}>Já resolvi</button></>} />
              ))}
            </Grupo>
          )}
        </div>
      )}
    </section>
  )
}
