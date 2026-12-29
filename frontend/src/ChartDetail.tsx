import { useXAxisScale, useYAxisScale, usePlotArea } from 'recharts'
import { outcomes, points, type Match, type Scenario } from './season'

export type ChartGame = Match & {
  actual: number | null
  target: number | null
  second: number | null
  rival?: Match
  late: boolean
}

function Fixture({ game }: { game: Match }) {
  return (
    <div className="tip-fixture">
      <strong>
        {game.home} {game.score?.join(' × ') ?? '×'} {game.away}
      </strong>
      <small>
        {game.status === 'POSTPONED' ? 'Adiado · ' : ''}
        {game.date.replace(' · base', ' · data provisória')}
      </small>
    </div>
  )
}

export function GameDetail({
  game: g,
  plan,
  other,
  team,
  club,
  inline,
}: {
  game: ChartGame
  plan?: Scenario
  other?: Scenario
  team?: string
  club?: string
  inline?: boolean
}) {
  function row(name: string, total: number | null, color: string, pick?: Match['result']) {
    if (total === null) return null
    return (
      <div className="tip-result" style={{ color }}>
        <div>
          <strong className="tip-title">{name}</strong>
          <span>{pick ? outcomes[pick] + ' · +' + points[pick] : 'Resultado real · sem palpite'}</span>
        </div>
        <div className="tip-total">
          <b>
            {total} {total === 1 ? 'pt' : 'pts'}
          </b>
          <small>Acumulado</small>
        </div>
      </div>
    )
  }
  return (
    <>
      {!inline && <div className="tip-round">
        {g.round}ª rodada{g.late && ' · Fora de ordem'}
      </div>}
      <Fixture game={g} />
      {plan && row(team ?? plan.name, g.target, '#ffc549', plan.picks[g.key])}
      {g.actual !== null && g.result && row('Realizado', g.actual, '#66f5b3', g.result)}
      {g.actual !== null && g.target !== null && (
        <small>
          Diferença · {g.actual - g.target} {Math.abs(g.actual - g.target) === 1 ? 'pt' : 'pts'}
        </small>
      )}
      {g.rival && (g.rival.home !== g.home || g.rival.away !== g.away) && <Fixture game={g.rival} />}
      {other &&
        row(g.rival && club ? club : other.name, g.second, '#77baff', other.picks[(g.rival ?? g).key])}
    </>
  )
}

// A área real do gráfico exclui as margens e os eixos. O toque não depende do hover.
export function RoundPicker({ rows, select }: { rows: ChartGame[]; select: (n: number) => void }) {
  const area = usePlotArea()
  if (!area || !area.width || !rows.length) return null
  return (
    <rect x={area.x} y={area.y} width={area.width} height={area.height} fill="transparent"
      onClick={event => {
        const bounds = event.currentTarget.getBoundingClientRect()
        const fraction = (event.clientX - bounds.left) / bounds.width
        const index = Math.round(Math.min(1, Math.max(0, fraction)) * (rows.length - 1))
        select(rows[index].round)
      }}
    />
  )
}

export function EndLabels({ rows }: { rows: ChartGame[] }) {
  const x = useXAxisScale(),
    y = useYAxisScale(),
    area = usePlotArea()
  if (!x || !y || !area) return null
  const colors = { actual: '#66f5b3', target: '#ffc549', second: '#77baff' }
  const labels = (['actual', 'target', 'second'] as const)
    .flatMap((key) => {
      const last = rows.findLast((row) => row[key] !== null)
      if (!last) return []
      const value = last[key]!
      const px = x(last.key),
        py = y(value)
      if (px == null || py == null) return []
      return [{ key, value, px, py, top: py }]
    })
    .sort((a, b) => a.py - b.py)
  // Distribuir os rótulos sem mover os pontos das curvas.
  for (let i = 1; i < labels.length; i++) labels[i].top = Math.max(labels[i].top, labels[i - 1].top + 17)
  for (let i = labels.length - 1; i >= 0; i--)
    labels[i].top = Math.min(
      labels[i].top,
      i === labels.length - 1 ? area.y + area.height : labels[i + 1].top - 17,
    )
  return (
    <g pointerEvents="none">
      {labels.map(({ key, px, py, top, value }) => (
        <g key={key} fill={colors[key]}>
          <circle cx={px} cy={py} r={3} />
          <text
            className="end-value"
            x={px + 5}
            y={top + 4}
            fontSize={12}
            fontWeight={750}
            stroke="#08111e"
            strokeWidth={3}
            paintOrder="stroke"
          >
            {value}
          </text>
        </g>
      ))}
    </g>
  )
}
