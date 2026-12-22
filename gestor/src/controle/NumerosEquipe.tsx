import { useEffect, useState } from 'react'
import { lerResumo, type Resumo } from '../lib/prospeccaoTrabDb'

// Números da equipe na Prospecção · Meu dia (antes era o Controle da página): base, funil e contatos por pessoa.
export default function NumerosEquipe() {
  const [dias, setDias] = useState(7)
  const [r, setR] = useState<Resumo | null>(null)
  const [erro, setErro] = useState('')
  useEffect(() => { let vivo = true; lerResumo(dias).then((x) => vivo && (setR(x), setErro('')), (e) => vivo && setErro(e instanceof Error ? e.message : 'Falha ao ler.')); return () => { vivo = false } }, [dias])
  const funil = r?.funil ?? {}
  return (
    <div className="flex flex-col gap-4">
      {erro && <div role="alert" className="rounded-[10px] px-4 py-3 text-sm" style={{ background: '#fdecec', color: '#8a1c1c' }}>{erro}</div>}
      {r && (<>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          {([['Livres agora', r.base.livres_agora], ['Na base', r.base.total], ['Não contatar', r.base.nao_contatar], ['Viraram lead', funil.virou_lead ?? 0]] as const).map(([t, v]) => (
            <div key={t} className="rounded-[12px] border bg-white px-4 py-3" style={{ borderColor: 'var(--linha)' }}><div className="text-xs text-[color:var(--rbr-muted)]">{t}</div><div className="text-xl font-bold text-[color:var(--tinta)]">{Number(v).toLocaleString('pt-BR')}</div></div>
          ))}
        </div>
        <div className="flex items-center gap-2 text-sm">Últimos <select value={dias} onChange={(e) => setDias(Number(e.target.value))} className="border rounded-[8px] px-2 py-1"><option value={1}>1 dia</option><option value={7}>7 dias</option><option value={30}>30 dias</option></select></div>
        <div className="overflow-x-auto rounded-[12px] border bg-white" style={{ borderColor: 'var(--linha)' }}>
          <table className="w-full text-sm"><thead><tr className="text-left text-xs text-[color:var(--rbr-muted)]"><th className="p-3">Quem</th><th>Ligações</th><th>WhatsApp</th><th>E-mails</th><th>Conversas</th><th>Sem interesse</th><th>Reservadas</th><th>Leads</th></tr></thead>
            <tbody>{r.por_pessoa.length === 0 && <tr><td className="p-3 text-[color:var(--rbr-muted)]" colSpan={8}>Ninguém registrou contato nesse período.</td></tr>}
              {r.por_pessoa.map((p) => <tr key={p.pessoa_id} className="border-t" style={{ borderColor: 'var(--linha)' }}><td className="p-3 font-semibold">{p.nome}</td><td>{p.ligacoes}</td><td>{p.whatsapp}</td><td>{p.emails}</td><td>{p.atendeu}</td><td>{p.sem_interesse}</td><td>{p.reservas_abertas}</td><td>{p.leads}</td></tr>)}</tbody></table>
        </div>
      </>)}
    </div>
  )
}
