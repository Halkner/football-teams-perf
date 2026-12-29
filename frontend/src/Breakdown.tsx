import type { useBreakdownFilters } from './navigation'
import { badges, outcomes, type Scenario } from './season'
import type { ChartGame } from './ChartDetail'

export default function Breakdown({
  rows,
  plan,
  filters,
  inDialog,
}: {
  inDialog?: boolean
  filters: ReturnType<typeof useBreakdownFilters>
  rows: ChartGame[]
  plan: Scenario
}) {
  const { result, setResult, venue, setVenue, half, setHalf } = filters
  const filtered = rows.filter(
    (g) =>
      (!result || plan.picks[g.key] === result) &&
      (!venue || g.venue === venue) &&
      (!half || (g.round <= 19 ? '1' : '2') === half),
  )
  const count = (value: string) => rows.filter((g) => !value || plan.picks[g.key] === value).length
  return (
    <section className="card breakdown">
      <div className="row">
        {inDialog ? <strong>Filtros</strong> : <h2>Palpites por confronto</h2>}
        <button
          disabled={!result && !venue && !half}
          onClick={() => {
            setResult('')
            setHalf('')
            setVenue('')
          }}
        >
          Limpar filtros
        </button>
      </div>
      <div className="filters">
        <div className="results">
          {Object.entries({ '': 'Todos', V: 'Vitórias', E: 'Empates', D: 'Derrotas' }).map(
            ([key, label]) => (
              <button
                key={key}
                data-filter={key}
                aria-pressed={result === key}
                onClick={() => setResult(key)}
              >
                {label} · {count(key)}
              </button>
            ),
          )}
        </div>
        <select aria-label="Mando" value={venue} onChange={(e) => setVenue(e.target.value)}>
          <option value="">Casa e fora</option>
          <option value="CASA">Em casa</option>
          <option value="FORA">Fora</option>
        </select>
        <select aria-label="Turno" value={half} onChange={(e) => setHalf(e.target.value)}>
          <option value="">Turno e returno</option>
          <option value="1">Turno</option>
          <option value="2">Returno</option>
        </select>
      </div>
      <p role="status">
        {filtered.length
          ? filtered.length + ' de ' + rows.length + ' jogos · Acumulado da temporada inteira'
          : 'Nenhum jogo com esses filtros. Tente outra combinação.'}
      </p>
      {filtered.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Rod.</th>
              <th>Adversário</th>
              <th>Local</th>
              <th>Palpite</th>
              <th>Placar</th>
              <th>Acum.</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((g) => {
              const pick = plan.picks[g.key]
              const place = g.venue === 'CASA' ? 'Casa' : 'Fora'
              return (
                <tr key={g.key}>
                  <td>
                    {g.round}
                    {g.late ? ' ↷' : ''}
                  </td>
                  <td>
                    <span className="club">
                      <img src={badges[g.opponent]} alt="" />
                      {g.opponent}
                    </span>
                    <small>{place}</small>
                  </td>
                  <td>{place}</td>
                  <td className={pick === 'V' ? 'mint' : pick === 'D' ? 'red' : ''}>
                    {pick ? outcomes[pick] : '—'}
                  </td>
                  <td>{g.score?.join(' × ') ?? '—'}</td>
                  <td>{g.target ?? '—'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      <small>Placar com o mandante à esquerda. ↷ indica jogo fora da ordem das rodadas.</small>
    </section>
  )
}
