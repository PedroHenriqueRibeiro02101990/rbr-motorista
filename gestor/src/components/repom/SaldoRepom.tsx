import { Faixa, Pagina, brl, quando } from './PartesRepom'

// Saldo das duas contas da Repom, em tela própria (fora da emissão, como o Pedro pediu). Só consulta: não muda nada na Repom.
export type ContaRepom = {
  id: '9520' | '9501'
  titulo: string
  paraQue: string
  /** null = ainda não consultado ou a API não informa */
  saldo: number | null
  consultadoEm: string | null
  /** quando a API não entrega o saldo (conta do vale-pedágio): o motivo e o caminho */
  semApi?: string
  erro?: string | null
}
export type PropsSaldo = { contas: ContaRepom[]; desligada: boolean; ocupado: string | null; periodo: { inicio: string; fim: string }; onPeriodo: (p: { inicio: string; fim: string }) => void; onAtualizar: (id: ContaRepom['id']) => void; linkPortal: string }

export default function SaldoRepom(p: PropsSaldo) {
  return (
    <Pagina>
      <div style={{ display: 'grid', gap: 12 }}>
        <div className="linha"><h2 style={{ margin: 0, fontSize: 18 }}>Saldo na Repom</h2><span className={`tag ${p.desligada ? 'w' : ''}`}>{p.desligada ? 'REPOM DESLIGADA' : 'REPOM LIGADA'}</span></div>
        {p.desligada && <Faixa tom="w"><b style={{ color: 'inherit' }}>Consulta desligada.</b> Quando a Repom for ligada, o saldo aparece aqui. Até lá, veja no portal.</Faixa>}
        <div className="cards">
          {p.contas.map((c) => (
            <section key={c.id} className="conta" data-conta={c.id}>
              <div className="linha"><h3 style={{ margin: 0, fontSize: 14, textTransform: 'none', letterSpacing: 0 }}>{c.titulo}</h3><span className="tag g">Conta {c.id}</span></div>
              <div className="muted">{c.paraQue}</div>
              {c.semApi ? (
                <><div className="muted" style={{ fontSize: 13 }}>{c.semApi}</div><a className="btn sm" href={p.linkPortal} target="_blank" rel="noreferrer" style={{ textDecoration: 'none', textAlign: 'center' }}>Abrir o portal da Repom</a></>
              ) : (
                <>
                  <div className="grande">{brl(c.saldo)}</div>
                  <div className="muted">{c.consultadoEm ? `Consultado em ${quando(c.consultadoEm)}` : 'Ainda não consultado'}</div>
                  {c.erro && <Faixa tom="r">{c.erro}</Faixa>}
                  <button type="button" className="btn sm" disabled={!!p.ocupado} onClick={() => p.onAtualizar(c.id)}>{p.ocupado === c.id ? 'Consultando…' : 'Atualizar saldo'}</button>
                </>
              )}
            </section>
          ))}
        </div>
        <div className="muted">A Repom informou o caminho do saldo da conta 9520 fora do guia; o formato da resposta ainda não foi confirmado por ela. Se o número parecer estranho, confira no portal antes de agir.</div>
      </div>
    </Pagina>
  )
}
