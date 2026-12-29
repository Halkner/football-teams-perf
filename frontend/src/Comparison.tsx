import { ArrowLeftRight, ListFilter, X } from 'lucide-react'
import type { comparePlans } from './cardStats'
import ActionDialog from './ActionDialog'
import { outcomes, type Scenario, type Match } from './season'

export default function Comparison({ stats, games, rival, team, club, clear }: {
  stats: ReturnType<typeof comparePlans>
  games: Match[]
  rival?: Match[]
  team: string
  club: string
  clear: () => void
}) {
  const { a, b, missing, comparable, different, delta } = stats
  const plan = a.plan
  const other = b.plan
  const gap = Math.abs(delta)
  const same = comparable.length - different.length
  const pct = comparable.length ? (same / comparable.length).toLocaleString('pt-BR', {
    style: 'percent', maximumFractionDigits: 1,
  }) : ''
  const label = (p: Scenario, index: number) => {
    const prefix = rival ? (index ? club : team) : p.author ? 'Pública' : p.id === 'archive' ? 'Arquivo' : p.local ? 'Local' : 'Minha'
    return prefix + ' · ' + p.name
  }
  return (
    <section className="card duel" aria-label="Comparação das projeções">
      <div className="duel-header">
        <h2><ArrowLeftRight size={21}/> Comparação</h2>
        <button aria-label="Remover comparação" onClick={clear}><X size={18}/> Remover</button>
      </div>
      <table>
        <thead><tr><th scope="col">Projeção</th>{['Pontos','Vitórias','Empates','Derrotas'].map(word =>
          <th key={word} scope="col"><span>{word}</span><abbr title={word}>{word === 'Pontos' ? 'Pts' : word[0]}</abbr></th>)}</tr></thead>
        <tbody>{[a,b].map(({plan:p,counts,total},i) =>
          <tr key={i}>
            <th scope="row"><span className="curve-label">{label(p,i)}</span></th>
            <td><strong>{total}</strong></td><td>{counts.V}</td><td>{counts.E}</td><td>{counts.D}</td>
          </tr>)}</tbody>
      </table>
      <div className="duel-summary">
        <div><strong>{gap ? gap + (gap === 1 ? ' ponto de diferença' : ' pontos de diferença') : 'Empate em pontos'}</strong>
        {missing && <p>Totais parciais. Há jogos sem palpite nem resultado.</p>}
        {!rival && <p>{comparable.length ? <><b>{pct} de concordância</b> · {same} de {comparable.length} palpites em comum</> : 'Ainda não há jogos com palpites nas duas projeções.'}</p>}
        {!rival && comparable.length < games.length && <small>Só jogos com dois palpites entram na concordância.</small>}
        </div>
        {!!different.length && <ActionDialog title="Palpites divergentes" trigger={<><ListFilter size={17}/> Ver divergências ({different.length})</>}>
          <div className="duel-list">
            <p>Palpites de {team} em ordem de rodada.</p>
            <div className="duel-key"><span className="curve-label">{label(plan,0)}</span><span className="curve-label">{label(other,1)}</span></div>
            <ol>{different.map(g => <li key={g.key}>
              <strong>{g.round}ª · {g.home} × {g.away}</strong>
              <div><span>{outcomes[plan.picks[g.key]]}</span><span>{outcomes[other.picks[g.key]]}</span></div>
            </li>)}</ol>
          </div>
        </ActionDialog>}
      </div>
    </section>
  )
}
