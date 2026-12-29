import { useEffect, useState } from 'react'
import ProjectionCard, { SortPlans } from './ProjectionCard'
import { ordered, summarize } from './cardStats'
import { useTabChoice } from './navigation'
import { operation } from './publications'
import { ArrowRight, BadgeCheck, Star } from 'lucide-react'
import { type Match, type Scenario } from './season'

function usePublicPhotos(shared: Scenario[]) {
  const [photos, setPhotos] = useState<Record<string, { logo?: string; verified?: boolean }>>({})
  useEffect(() => {
    const versions = new Map<string, string>()
    for (const plan of shared) {
      const key = plan.creatorId ?? plan.id
      if (!versions.has(key)) versions.set(key, plan.id.slice(7))
    }
    let request = 0
    function refresh() {
      const current = ++request
      for (const [key, version] of versions) {
        operation<{ logo?: string; verified?: boolean }>('public_details', { p_version: version })
          .then((info) => {
            if (current === request) setPhotos((prev) => ({ ...prev, [key]: info ?? {} }))
          })
          .catch(() => {})
      }
    }
    refresh()
    window.addEventListener('public-profile-saved', refresh)
    return () => {
      request++
      window.removeEventListener('public-profile-saved', refresh)
    }
  }, [shared])
  return photos
}

export default function ProjectionGrid({
  shared,
  personal,
  archive,
  games,
  open,
  user,
  team,
  year,
  catalog,
  library,
}: {
  shared: Scenario[]
  personal: Scenario[]
  archive?: Scenario
  games: Match[]
  open: (id: string) => void
  user: string
  team: string
  year: number
  catalog: { version: string; published_at: string }[]
  library: () => void
}) {
  const photos = usePublicPhotos(shared)
  const [sort, setSort] = useTabChoice([user || 'guest', team, year].join(':'), 'sort-home', 'main')
  const [owned, setOwned] = useState<Set<string>>()
  const check = !!user && personal.some((p) => !p.local)
  useEffect(() => {
    if (!check) return
    let active = true
    operation<{ source: string }[]>('my_publications')
      .then((rows) => {
        if (active) setOwned(new Set(rows.map((r) => r.source)))
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [user, check])
  const dates = new Map(catalog.map((c) => ['public:' + c.version, c.published_at]))
  function group(title: string, plans: Scenario[], personalGroup = false) {
    if (!plans.length) return null
    const items = ordered(
      plans.map((plan) => summarize(plan, games, dates.get(plan.id))),
      personalGroup ? 'recent' : sort,
    )
    return (
      <section className="projection-group">
        <div className="pc-heading">
          <h2>
            {title} <span>{items.length}</span>
          </h2>
          {personalGroup ? (
            <button className="pc-all" onClick={library}>
              Ver todas <ArrowRight size={16} />
            </button>
          ) : (
            items.length > 1 && <SortPlans home value={sort} change={setSort} />
          )}
        </div>
        {!personalGroup && plans === shared && (
          <div className="card-key">
            <span><Star size={14} fill="currentColor" className="gold" aria-hidden="true" /> Principal é o destaque da equipe.</span>
            {items.some(({plan}) => photos[plan.creatorId ?? plan.id]?.verified) && (
              <span><BadgeCheck size={16} className="mint" aria-hidden="true" /> Criador autorizado pelo Projeta FC.</span>
            )}
          </div>
        )}
        <div className="projection-grid">
          {items.map((item) => {
            const p = item.plan
            return (
              <ProjectionCard
                key={p.id}
                item={item}
                team={team}
                year={year}
                {...photos[p.creatorId ?? p.id]}
                visibility={
                  personalGroup
                    ? !user || p.local
                      ? 'local'
                      : !owned
                        ? 'unknown'
                        : owned.has(p.id)
                          ? 'published'
                          : 'private'
                    : undefined
                }
                returnKey={'view-' + p.id}
                open={() => open(p.id)}
              />
            )
          })}
        </div>
      </section>
    )
  }
  return (
    <>
      {group('Projeções dos criadores', shared)}
      {group(user ? 'Minhas projeções' : 'Neste dispositivo', personal, true)}
      {archive && group('Histórico', [archive])}
    </>
  )
}
