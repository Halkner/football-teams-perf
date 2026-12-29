import { type Match, type Scenario, points } from './season'

export function summarize<T extends Scenario>(plan: T, games: Match[], publishedAt?: string) {
  const counts = { V: 0, E: 0, D: 0 }
  const series = [0]
  for (const game of games) {
    const pick = plan.picks[game.key] ?? game.result
    if (pick) counts[pick]++
    series.push(series[series.length - 1] + (pick ? points[pick] : 0))
  }
  const total = series[series.length - 1]
  const date = publishedAt || plan.updatedAt || plan.createdAt
  const timestamp = date ? Date.parse(date) : NaN
  return {
    plan,
    counts,
    total,
    series,
    timestamp: Number.isFinite(timestamp) ? timestamp : 0,
    publishedAt,
  }
}

export function ordered<T extends ReturnType<typeof summarize>>(items: T[], sort: string) {
  return [...items].sort((a, b) => {
    if (sort === 'main') return Number(!!b.plan.main) - Number(!!a.plan.main)
    if (sort === 'high' || sort === 'low')
      return (a.total - b.total) * (sort === 'high' ? -1 : 1) || b.timestamp - a.timestamp
    return b.timestamp - a.timestamp
  })
}

export function comparePlans(plan: Scenario, other: Scenario, games: Match[], rival?: Match[]) {
  const a = summarize(plan, games)
  const b = summarize(other, rival ?? games)
  const missing = [a, b].some(({counts}, i) =>
    counts.V + counts.E + counts.D < (i && rival ? rival : games).length)
  const comparable = rival ? [] : games.filter(g => plan.picks[g.key] && other.picks[g.key])
  const different = comparable.filter(g => plan.picks[g.key] !== other.picks[g.key])
    .sort((a,b) => a.round - b.round)
  return { a, b, missing, comparable, different, delta: a.total - b.total }
}
