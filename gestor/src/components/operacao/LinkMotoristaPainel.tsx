import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@rbr/shared/supabaseClient'
import { formatDateTime } from '@rbr/shared/format'
import type { DetalheOperacao } from '../../lib/operacaoDetalhe'
import { abrirWhatsAppDoMotorista, obterCodigo, urlDoLink } from '../../lib/linkMotoristaDb'
import { mensagemClara } from '../../lib/mensagemClara'
import { useAoVivo } from '../../lib/aoVivo'
import { mostrarToast } from '../../lib/toast'

// Link do motorista no card da operação: um botão monta a mensagem e abre o WhatsApp do Eduardo (ele só envia).
// Mostra quando o motorista abriu, onde estava, os toques, os avisos de "Deu problema" e a foto do canhoto.

type LinkRow = {
  codigo: string
  revogado_em: string | null
  aberturas: number
  primeira_abertura_em: string | null
  ultima_abertura_em: string | null
  ultima_lat: number | null
  ultima_lng: number | null
  ultima_localizacao_em: string | null
  cheguei_em: string | null
  carregado_em?: string | null
  carregado_path?: string | null
  estou_aqui_em: string | null
  chegou_cliente_em?: string | null
  descarregado_em?: string | null
  descarregado_path?: string | null
  canhoto_em: string | null
  canhoto_path: string | null
}
type Evento = { id: string; tipo: string; detalhe: string | null; criado_em: string }

// Tabelas novas ainda fora do database.types gerado: acesso sem tipo só aqui.
const db = supabase as unknown as {
  from: (t: string) => {
    select: (c: string) => {
      eq: (k: string, v: string) => {
        maybeSingle: () => Promise<{ data: unknown }>
        eq: (k: string, v: string) => { order: (c: string, o: { ascending: boolean }) => { limit: (n: number) => Promise<{ data: unknown }> } }
      }
    }
  }
  rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>
}

export default function LinkMotoristaPainel({ d }: { d: DetalheOperacao }) {
  const o = d.operacao
  const [link, setLink] = useState<LinkRow | null>(null)
  const [problemas, setProblemas] = useState<Evento[]>([])
  const [fotos, setFotos] = useState<Record<string, string>>({})
  const [ocupado, setOcupado] = useState(false)

  const carregar = useCallback(async () => {
    const { data } = await db.from('links_motorista').select('*').eq('operacao_id', o.id).maybeSingle()
    const l = (data as LinkRow | null) ?? null
    setLink(l)
    if (l) {
      const ev = await db.from('links_motorista_eventos').select('id, tipo, detalhe, criado_em').eq('operacao_id', o.id).eq('tipo', 'problema').order('criado_em', { ascending: false }).limit(5)
      setProblemas((ev.data as Evento[] | null) ?? [])
      const caminhos = [l.carregado_path, l.descarregado_path, l.canhoto_path].filter((x): x is string => !!x)
      if (caminhos.length) {
        const s = await supabase.storage.from('operacao-fotos').createSignedUrls(caminhos, 3600)
        setFotos(Object.fromEntries((s.data ?? []).flatMap((x) => (x.path && x.signedUrl ? [[x.path, x.signedUrl]] : []))))
      }
    }
  }, [o.id])

  useEffect(() => {
    void carregar()
  }, [carregar])

  async function mandarWhatsApp() {
    if (ocupado) return
    setOcupado(true)
    try {
      const { semCelular } = await abrirWhatsAppDoMotorista(o.id, 'link')
      if (semCelular) mostrarToast('Motorista sem celular no cadastro: escolha o contato no WhatsApp.', 'erro')
      await carregar()
    } catch (e) {
      mostrarToast(mensagemClara(e, 'Não consegui gerar o link agora.'), 'erro')
    } finally {
      setOcupado(false)
    }
  }

  async function copiar() {
    let url = ''
    try {
      url = urlDoLink(link?.codigo ?? (await obterCodigo(o.id)))
      await navigator.clipboard.writeText(url)
      mostrarToast('Link copiado.')
    } catch (e) {
      mostrarToast(url || mensagemClara(e, 'Não consegui gerar o link agora.'), 'erro')
    }
    if (!link) await carregar()
  }

  useAoVivo(() => void carregar())

  if (['cancelada', 'alocando_motorista', 'aguardando_assumir'].includes(o.status) && !link) return null

  const verFoto = (caminho: string | null | undefined) => caminho && fotos[caminho] ? <a className="underline" href={fotos[caminho]} target="_blank" rel="noreferrer">abrir foto ↗</a> : null
  const linha = (rotulo: string, valor: string | null, extra?: React.ReactNode) => (
    <div className="flex items-baseline justify-between gap-3 text-xs">
      <span className="text-[color:var(--rbr-muted)]">{rotulo}</span>
      <span className="font-semibold text-right" style={{ color: valor ? 'var(--rbr-navy-dark)' : 'var(--rbr-muted)' }}>
        {valor ?? '—'} {extra}
      </span>
    </div>
  )

  return (
    <div className="bg-white border rounded-2xl p-4 flex flex-col gap-3" style={{ borderColor: 'var(--rbr-border)' }}>
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <div className="text-sm font-bold text-[color:var(--rbr-navy-dark)]">Link do motorista</div>
          <div className="text-xs text-[color:var(--rbr-muted)]">Mande antes de ele carregar. Cada toque dele muda o status da viagem sozinho.</div>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button type="button" onClick={() => void copiar()} className="text-xs font-bold px-3 py-2 rounded-xl border" style={{ borderColor: 'var(--rbr-border)', color: 'var(--rbr-navy)' }}>
            Copiar link
          </button>
          <button type="button" disabled={ocupado} onClick={() => void mandarWhatsApp()} className="text-sm font-bold px-4 py-2 rounded-xl disabled:opacity-50" style={{ background: '#1FA855', color: '#fff' }}>
            {ocupado ? 'Abrindo…' : link ? 'Reenviar no WhatsApp' : 'Mandar no WhatsApp'}
          </button>
        </div>
      </div>

      {link && (
        <div className="flex flex-col gap-1.5 rounded-xl px-3 py-2.5" style={{ background: 'var(--rbr-muted-bg)' }}>
          {linha('Abriu o link', link.primeira_abertura_em ? `${formatDateTime(link.primeira_abertura_em)}${link.aberturas > 1 ? ` · ${link.aberturas}x, última ${formatDateTime(link.ultima_abertura_em)}` : ''}` : 'ainda não abriu')}
          {linha(
            'Última localização',
            link.ultima_localizacao_em ? formatDateTime(link.ultima_localizacao_em) : null,
            link.ultima_lat != null && link.ultima_lng != null ? (
              <a className="underline" href={`https://www.google.com/maps?q=${link.ultima_lat},${link.ultima_lng}`} target="_blank" rel="noreferrer">
                ver no mapa ↗
              </a>
            ) : null,
          )}
          {linha('Chegou para carregar', link.cheguei_em ? formatDateTime(link.cheguei_em) : null)}
          {linha('Caminhão carregado', link.carregado_em ? formatDateTime(link.carregado_em) : null, verFoto(link.carregado_path))}
          {link.estou_aqui_em && linha('Última parada na estrada', formatDateTime(link.estou_aqui_em))}
          {linha('Chegou no cliente', link.chegou_cliente_em ? formatDateTime(link.chegou_cliente_em) : null)}
          {linha('Caminhão vazio', link.descarregado_em ? formatDateTime(link.descarregado_em) : null, verFoto(link.descarregado_path))}
          {linha('Canhoto', link.canhoto_em ? formatDateTime(link.canhoto_em) : null, verFoto(link.canhoto_path))}
        </div>
      )}
      {problemas.length > 0 && (
        <div className="flex flex-col gap-1">
          {problemas.map((p) => (
            <div key={p.id} className="text-xs rounded-lg px-3 py-2 font-semibold" style={{ background: '#FBE9E9', color: 'var(--rbr-danger)' }}>
              Deu problema · {formatDateTime(p.criado_em)}: {p.detalhe}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
