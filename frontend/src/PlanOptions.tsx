import { summarize } from './cardStats'
import { sectionKey, type Scenario, type Match } from './season'

export function planOption(plan: Scenario, games: Match[], club?: string) {
  const name = (club ? club + ' · ' : '') + (plan.main ? '★ ' : '') + (plan.title ?? plan.name)
  const score = summarize(plan, games).total + ' pts'
  return { name, score, text: name + ' · ' + score }
}

export default function PlanOptions({
  plans,
  games,
  club,
}: {
  club?: string
  plans: Scenario[]
  games: Match[]
}) {
  const groups = new Map<string, Scenario[]>()
  for (const p of plans) {
    const key = sectionKey(p)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(p)
  }
  return (
    <>
      {Array.from(groups, ([group, items]) => (
        <optgroup
          key={group}
          label={
            (club ? club + ' · ' : '') +
            (items[0].author
              ? 'Criador · ' + items[0].author
              : group === 'archive'
                ? 'Histórico'
                : 'Minhas projeções')
          }
        >
          {items.map((p) => (
            <option value={club ? 'rival:' + p.id : p.id} key={p.id}>
              {planOption(p, games, club).text}
            </option>
          ))}
        </optgroup>
      ))}
    </>
  )
}
