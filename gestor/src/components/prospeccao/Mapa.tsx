import { escalaKm, nomeCidade, posicaoCidade, type CidadeRadar } from '../../lib/radarVendedor'
import { AC, AC_TEXTO, LINHA, MUDO, TINTA } from './estilo'

// O radar: São Paulo no centro, cada cidade na direção e na distância reais, bolha do tamanho do número de empresas livres.
const R = 186, C = 200
const ANEIS = [25, 50, 100, 150]
const largura = (t: string) => t.length * 5.6

export default function Mapa({ cidades, raio, marcadas, buscando, onCidade }: { cidades: CidadeRadar[]; raio: number; marcadas: string[]; buscando: boolean; onCidade: (c: string) => void }) {
  const max = Math.max(1, ...cidades.map((c) => c.n))
  const pontos = cidades.flatMap((c) => { const p = posicaoCidade(c.cidade, c.km); return p ? [{ ...c, x: C + p.x * R, y: C + p.y * R, r: 2.5 + 21 * Math.sqrt(c.n / max) }] : [] }).sort((a, b) => b.n - a.n)
  // nomes só das maiores (e das marcadas), sem um passar por cima do outro
  // a distância de cada anel fica a sudoeste-sul, onde há menos cidades
  const aneis = ANEIS.map((k) => ({ k, x: C - escalaKm(k) * R * 0.34, y: C + escalaKm(k) * R * 0.94 + 3 }))
  const caixas: { x: number; y: number; w: number }[] = aneis.map((a) => ({ x: a.x, y: a.y, w: 32 }))
  const nomes = [...pontos.filter((p) => marcadas.includes(p.cidade)), ...pontos.slice(0, 26)].flatMap((p) => {
    const t = nomeCidade(p.cidade) ?? p.cidade, w = largura(t)
    if (caixas.length >= 17 + marcadas.length) return []
    const x = Math.min(Math.max(p.x, w / 2 + 2), 398 - w / 2)
    for (const y of [p.y + p.r + 10, p.y - p.r - 4]) {
      if (y < 9 || y > 398 || caixas.some((q) => Math.abs(q.x - x) < (q.w + w) / 2 + 3 && Math.abs(q.y - y) < 11)) continue
      caixas.push({ x, y, w }); return [{ t, x, y, cidade: p.cidade }]
    }
    return []
  }).filter((n, k, l) => l.findIndex((m) => m.cidade === n.cidade) === k)
  return (
    <svg viewBox="0 0 400 400" className="w-full h-auto block select-none" role="img" aria-label={`Mapa das empresas livres até ${raio} km de São Paulo. A lista de cidades embaixo faz o mesmo filtro.`}>
      <defs><radialGradient id="radar-fundo"><stop offset="0" stopColor="var(--ac-suave)" /><stop offset="1" stopColor="#fff" /></radialGradient></defs>
      <circle cx={C} cy={C} r={escalaKm(raio) * R} fill="url(#radar-fundo)" />
      <path d={`M${C} ${C - R}V${C + R}M${C - R} ${C}H${C + R}`} stroke={LINHA} />
      {ANEIS.map((k) => <circle key={k} cx={C} cy={C} r={escalaKm(k) * R} fill="none" stroke={k === raio ? AC : '#d9dde4'} strokeWidth={k === raio ? 1.5 : 1} strokeDasharray={k === raio ? undefined : '2 4'} />)}
      {buscando && <g className="radar-varredura" style={{ transformOrigin: '200px 200px' }}><path d={`M${C} ${C}L${C} ${C - R}A${R} ${R} 0 0 1 ${C + R * 0.5} ${C - R * 0.866}Z`} fill={AC} opacity=".12" /></g>}
      {pontos.map((p) => {
        const on = marcadas.includes(p.cidade), apagada = marcadas.length > 0 && !on
        return (
          <g key={p.cidade} onClick={() => onCidade(p.cidade)} className="cursor-pointer" opacity={apagada ? 0.35 : 1}>
            <title>{`${nomeCidade(p.cidade)}: ${p.n.toLocaleString('pt-BR')} livres${p.km ? `, ${p.km} km` : ''}`}</title>
            <circle cx={p.x} cy={p.y} r={Math.max(p.r, 8)} fill="transparent" />
            <circle cx={p.x} cy={p.y} r={p.r} fill={AC} fillOpacity={on ? 0.9 : 0.32} stroke={AC} strokeWidth={on ? 2 : 1} strokeOpacity={on ? 1 : 0.65} />
          </g>
        )
      })}
      <g fontSize="10.5" fontWeight="600" textAnchor="middle" pointerEvents="none" stroke="#fff" strokeWidth="3" paintOrder="stroke" strokeLinejoin="round">
        {nomes.map((n) => <text key={n.cidade} x={n.x} y={n.y} fill={marcadas.includes(n.cidade) ? AC_TEXTO : TINTA}>{n.t}</text>)}
        {aneis.map((a) => <text key={a.k} x={a.x} y={a.y} fill={a.k === raio ? AC_TEXTO : MUDO} fontSize="9.5">{a.k} km</text>)}
      </g>
    </svg>
  )
}
