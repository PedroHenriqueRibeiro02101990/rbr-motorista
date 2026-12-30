import { useState } from 'react'
import type { SituacaoCadastro } from '../../lib/repomCadastro'
import { ConfirmaComNome, Faixa, Pagina } from './PartesRepom'

// Cadastro na Repom de uma pessoa ou de um veículo: conferir se já está lá, cadastrar, corrigir e bloquear. A Repom exige os três
// (contratado, motorista, veículo) cadastrados antes do contrato. Só apresenta; quem chama a função é o pai.
export type AcaoCad = 'conferir' | 'cadastrar' | 'atualizar' | 'bloquear' | 'desbloquear'
export type ItemCad = {
  id: 'contratado' | 'motorista' | 'veiculo'
  titulo: string
  quem: string
  situacao: SituacaoCadastro
  motivoBloqueio?: string | null
  erro?: string | null
  faltas: string[]
  /** campos que a Repom pede e o cadastro do sistema ainda não guarda */
  extras?: { id: 'nit' | 'bairro'; rotulo: string; valor: string }[]
}
export type PropsCadastro = { titulo: string; itens: ItemCad[]; desligada: boolean; ocupado: string | null; erro: string | null; info: string | null; onExtra: (item: ItemCad['id'], campo: 'nit' | 'bairro', v: string) => void; onAcao: (item: ItemCad['id'], acao: AcaoCad, nome: string) => Promise<boolean>; onConferir: (item: ItemCad['id']) => void }

const SELO: Record<SituacaoCadastro, { texto: string; classe: string }> = {
  nao_conferido: { texto: 'Ainda não conferido', classe: 'g' }, conferindo: { texto: 'Conferindo…', classe: 'g' }, cadastrado: { texto: 'Cadastrado na Repom', classe: '' },
  nao_cadastrado: { texto: 'Não está na Repom', classe: 'w' }, bloqueado: { texto: 'Bloqueado na Repom', classe: 'w' }, erro: { texto: 'Não consegui conferir', classe: 'w' },
}
const TEXTO_ACAO: Record<AcaoCad, { titulo: string; botao: string; aviso: string; perigo?: boolean }> = {
  conferir: { titulo: 'Conferir', botao: 'Conferir', aviso: '' },
  cadastrar: { titulo: 'Cadastrar na Repom', botao: 'Cadastrar na Repom', aviso: 'Cria o cadastro na Repom (e na ANTT, no caso do contratado). Confira os dados antes.' },
  atualizar: { titulo: 'Atualizar na Repom', botao: 'Atualizar na Repom', aviso: 'Troca os dados na Repom pelos do cadastro do sistema.' },
  bloquear: { titulo: 'Bloquear na Repom', botao: 'Bloquear', aviso: 'A Repom deixa de aceitar contratos com este cadastro até desbloquear.', perigo: true },
  desbloquear: { titulo: 'Desbloquear na Repom', botao: 'Desbloquear', aviso: '' },
}

export default function CadastroRepom(p: PropsCadastro) {
  const [pend, setPend] = useState<{ item: ItemCad; acao: AcaoCad } | null>(null)
  return (
    <Pagina>
      <div style={{ display: 'grid', gap: 12 }}>
        <div className="linha"><h2 style={{ margin: 0, fontSize: 18 }}>{p.titulo}</h2><span className={`tag ${p.desligada ? 'w' : ''}`}>{p.desligada ? 'REPOM DESLIGADA' : 'REPOM LIGADA'}</span></div>
        <div className="muted">A Repom só aceita o CIOT se o contratado, o motorista e o veículo já estiverem cadastrados lá. Aqui você confere e, se faltar, cadastra.</div>
        {p.desligada && <Faixa tom="w"><b style={{ color: 'inherit' }}>Cadastro pela Repom desligado.</b> Você já vê o que falta. Até ligar, cadastre pelo portal da Repom.</Faixa>}
        {p.info && <Faixa tom="g">{p.info}</Faixa>}
        {p.erro && !pend && <Faixa tom="r">{p.erro}</Faixa>}
        <div className="cards">
          {p.itens.map((i) => {
            const s = SELO[i.situacao]
            const podeCadastrar = i.situacao === 'nao_cadastrado' || i.situacao === 'nao_conferido' || i.situacao === 'erro'
            const falta = i.faltas.length > 0
            return (
              <section key={i.id} className="conta" data-cad={i.id}>
                <div className="linha"><h3 style={{ margin: 0, fontSize: 14, textTransform: 'none', letterSpacing: 0 }}>{i.titulo}</h3><span className={`tag ${s.classe}`}>{s.texto}</span></div>
                <div style={{ fontWeight: 600 }}>{i.quem}</div>
                {i.situacao === 'bloqueado' && <Faixa tom="w">Bloqueado{i.motivoBloqueio ? `: ${i.motivoBloqueio}` : ''}.</Faixa>}
                {i.erro && <Faixa tom="r">{i.erro}</Faixa>}
                {falta && <div style={{ display: 'grid', gap: 4 }}><div className="muted">Para cadastrar falta:</div><ul className="chk">{i.faltas.map((f) => <li key={f}><span className="a">!</span><span>{f}</span></li>)}</ul></div>}
                {(i.extras ?? []).map((x) => <label key={x.id}>{x.rotulo}<input value={x.valor} onChange={(e) => p.onExtra(i.id, x.id, e.target.value)} /></label>)}
                <div className="acts">
                  <button type="button" className="btn sm" disabled={!!p.ocupado} onClick={() => p.onConferir(i.id)}>{p.ocupado === i.id ? 'Conferindo…' : 'Conferir na Repom'}</button>
                  {podeCadastrar && <button type="button" className="btn sm p" disabled={!!p.ocupado || falta} title={falta ? 'Complete o que falta primeiro.' : ''} onClick={() => setPend({ item: i, acao: 'cadastrar' })}>Cadastrar na Repom</button>}
                  {(i.situacao === 'cadastrado' || i.situacao === 'bloqueado') && <button type="button" className="btn sm" disabled={!!p.ocupado || falta} onClick={() => setPend({ item: i, acao: 'atualizar' })}>Corrigir na Repom</button>}
                  {i.situacao === 'cadastrado' && <button type="button" className="btn sm red" disabled={!!p.ocupado} onClick={() => setPend({ item: i, acao: 'bloquear' })}>Bloquear</button>}
                  {i.situacao === 'bloqueado' && <button type="button" className="btn sm" disabled={!!p.ocupado} onClick={() => setPend({ item: i, acao: 'desbloquear' })}>Desbloquear</button>}
                </div>
              </section>
            )
          })}
        </div>
      </div>
      {pend && (
        <ConfirmaComNome titulo={TEXTO_ACAO[pend.acao].titulo} linhas={[['Cadastro', pend.item.titulo], ['Quem', pend.item.quem]]} aviso={TEXTO_ACAO[pend.acao].aviso} botao={TEXTO_ACAO[pend.acao].botao} perigo={TEXTO_ACAO[pend.acao].perigo}
          ocupado={!!p.ocupado} erro={p.erro} onFechar={() => setPend(null)} onConfirmar={async (nome) => { if (await p.onAcao(pend.item.id, pend.acao, nome)) setPend(null) }} />
      )}
    </Pagina>
  )
}
