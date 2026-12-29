import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { formatDateTime, formatMoney } from '@rbr/shared/format'
import type { DetalheOperacao, Pessoa, Veiculo } from '../../lib/operacaoDetalhe'
import { formatarTelefone, linkLigar } from '../../lib/prospeccaoTrab'
import { plural } from '../../lib/plural'
import DatasPrevistas from './DatasPrevistas'

// Cartões do painel da operação: a carga em uma olhada (Resumo) e os dados de quem vai rodar (aba Motorista e veículo).
// Só leitura do detalhe já carregado; o que falta aparece em vermelho, com o caminho para resolver.
const CARTAO = 'bg-white border rounded-2xl px-4 py-3.5 flex flex-col gap-3'
const BORDA = { borderColor: 'var(--linha)' }
const LINK = 'text-[13px] font-semibold underline'

function Dado({ rotulo, children, falta }: { rotulo: string; children: ReactNode; falta?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="text-[12px]" style={{ color: 'var(--mudo)' }}>{rotulo}</div>
      <div className="text-[14px] font-semibold break-words" style={{ color: falta ? '#b42318' : 'var(--tinta)' }}>{children}</div>
    </div>
  )
}

const kg = (n: number) => `${n.toLocaleString('pt-BR')} kg`
const cpfBonito = (c: string) => c.replace(/\D/g, '').replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4')
const data = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')
/** Quem carrega o peso é a carreta; sem carreta, o próprio caminhão. */
const capacidade = (d: DetalheOperacao): number | null => {
  const s = d.reboques.reduce((a, r) => a + Number(r.capacidade_carga ?? 0), 0)
  return s || (d.veiculo?.capacidade_carga != null ? Number(d.veiculo.capacidade_carga) : null)
}

export default function CargaEmResumo({ d, onAba, onMudou }: { d: DetalheOperacao; onAba?: (a: 'motorista' | 'fiscal') => void; onMudou: () => void }) {
  const o = d.operacao
  const [mudando, setMudando] = useState(false)
  const peso = o.peso_bruto != null ? Number(o.peso_bruto) : null
  const valor = o.valor_declarado_nfe != null ? Number(o.valor_declarado_nfe) : null
  const cap = capacidade(d)
  const passou = peso != null && cap != null && peso > cap
  const semDatas = !o.coleta_prevista || !o.entrega_prevista
  return (
    <section aria-label="A carga" className={CARTAO} style={BORDA}>
      <div className="grid gap-x-5 gap-y-3 grid-cols-2 md:grid-cols-3">
        <Dado rotulo="Motorista" falta={!d.motorista}>{d.motorista?.nome ?? 'falta escolher'}</Dado>
        <Dado rotulo="Veículo" falta={!d.veiculo}>{d.veiculo ? [d.veiculo.placa, ...d.reboques.map((r) => r.placa)].join(' + ') : 'falta escolher'}</Dado>
        <Dado rotulo="Nota do cliente" falta={d.notas === 0}>{d.notas === undefined ? '—' : d.notas === 0 ? 'falta subir' : plural(d.notas, 'nota', 'notas')}</Dado>
        <Dado rotulo={o.coleta_em ? 'Coletada' : 'Coleta'} falta={!o.coleta_em && !o.coleta_prevista}>{o.coleta_em || o.coleta_prevista ? formatDateTime(o.coleta_em ?? o.coleta_prevista!) : 'sem data'}</Dado>
        <Dado rotulo={o.entregue_em ? 'Entregue' : 'Entrega'} falta={!o.entregue_em && !o.entrega_prevista}>{o.entregue_em || o.entrega_prevista ? formatDateTime(o.entregue_em ?? o.entrega_prevista!) : 'sem data'}</Dado>
        <Dado rotulo="Mercadoria" falta={passou}>{[peso != null ? kg(peso) : null, valor != null ? formatMoney(valor) : null].filter(Boolean).join(' · ') || 'vem com a nota'}</Dado>
      </div>
      {passou && <div className="text-[13px] font-semibold" style={{ color: '#b42318' }}>A carga passa da capacidade do veículo ({kg(cap!)}).</div>}
      {mudando
        ? <DatasPrevistas operacaoId={o.id} coleta={o.coleta_prevista} entrega={o.entrega_prevista} km={d.cotacao?.distancia_km} onFechar={() => setMudando(false)} onSalvo={() => { setMudando(false); onMudou() }} />
        : <div className="flex gap-4 flex-wrap" style={{ color: 'var(--ac-texto)' }}>
            {d.motorista && <button type="button" className={LINK} onClick={() => onAba?.('motorista')}>Ver motorista e veículo</button>}
            {d.motorista && !o.entregue_em && !['fechada', 'finalizada', 'cancelada'].includes(o.status) && <button type="button" className={LINK} onClick={() => setMudando(true)}>{semDatas ? 'Preencher as datas' : 'Mudar as datas'}</button>}
          </div>}
    </section>
  )
}

/** Tudo de quem vai rodar, já aberto: contato, habilitação, placas, eixos e pesos. */
export function DadosMotoristaVeiculo({ d, faltas }: { d: DetalheOperacao; faltas: string[] }) {
  const m = d.motorista, v = d.veiculo
  if (!m || !v) return null
  const hoje = new Date().toLocaleDateString('sv-SE')
  const vencida = (x: string | null) => !x || x.slice(0, 10) < hoje
  const ativo = (x: string | null) => ['ativo', 'regular'].includes((x ?? '').toLowerCase())
  const rntrc = (x: Pick<Pessoa, 'rntrc_numero' | 'rntrc_status'>) => `${x.rntrc_numero ?? ''}${x.rntrc_numero ? ' · ' : ''}${ativo(x.rntrc_status) ? 'ativo' : x.rntrc_status ?? 'não conferido'}`
  const tel = linkLigar(m.celular)
  const veiculo = (x: Veiculo, rotulo: string) => (
    <div key={x.id} className="border-t pt-3 grid gap-x-5 gap-y-3 grid-cols-2 md:grid-cols-4" style={BORDA}>
      <Dado rotulo={rotulo}>{x.placa}<span className="font-normal" style={{ color: 'var(--mudo)' }}>{[x.tipo_carroceria, x.marca_modelo].filter(Boolean).map((t) => ` · ${t}`).join('')}</span></Dado>
      <Dado rotulo="Eixos" falta={x.quantidade_eixos == null}>{x.quantidade_eixos ?? 'falta'}</Dado>
      <Dado rotulo="Tara" falta={x.tara_kg == null}>{x.tara_kg != null ? kg(Number(x.tara_kg)) : 'falta'}</Dado>
      {x.e_reboque || !d.reboques.length
        ? <Dado rotulo="Capacidade" falta={x.capacidade_carga == null}>{x.capacidade_carga != null ? kg(Number(x.capacidade_carga)) : 'falta'}</Dado>
        : <Dado rotulo="Rastreador">{x.rastreador_ativo ? 'ligado' : 'não tem'}</Dado>}
    </div>
  )
  return (
    <section aria-label="Dados do motorista e do veículo" className={CARTAO} style={BORDA}>
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <div className="text-[16px] font-semibold" style={{ color: 'var(--tinta)' }}>{m.nome}</div>
          {faltas.length
            ? <div className="text-[13px] font-semibold" style={{ color: '#b42318' }}>Falta no cadastro: {faltas.join(', ')}</div>
            : <div className="text-[13px] font-semibold" style={{ color: '#1a6b3c' }}>✓ Cadastro completo</div>}
        </div>
        <Link to="/cadastros?aba=motoristas" className={LINK} style={{ color: 'var(--ac-texto)' }}>Abrir o cadastro</Link>
      </div>
      <div className="grid gap-x-5 gap-y-3 grid-cols-2 md:grid-cols-4">
        <Dado rotulo="Celular" falta={!tel}>{tel ? <a href={tel} className="underline">{formatarTelefone(m.celular)}</a> : 'falta'}</Dado>
        <Dado rotulo="CPF" falta={!m.cpf}>{m.cpf ? cpfBonito(m.cpf) : 'falta'}</Dado>
        <Dado rotulo="CNH" falta={vencida(m.cnh_validade)}>{m.cnh_validade ? `${m.cnh_categoria ? `${m.cnh_categoria} · ` : ''}até ${data(m.cnh_validade)}` : 'sem validade'}</Dado>
        <Dado rotulo="RNTRC" falta={!ativo(v.rntrc_status)}>{rntrc(v)}</Dado>
        {d.titular && d.titular.id !== m.id && <Dado rotulo="Transportador">{d.titular.nome}</Dado>}
      </div>
      {veiculo(v, v.tipo_veiculo ?? 'Veículo')}
      {d.reboques.map((r, i) => veiculo(r, d.reboques.length > 1 ? `Carreta ${i + 1}` : 'Carreta'))}
    </section>
  )
}
