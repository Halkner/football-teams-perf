import { useEffect, useMemo, useState } from 'react'
import { guestPlans, loadPlans } from './plans'
import { publicScenario, published } from './publications'
import { supabase } from './supabase'
import { fixtures, historical, seasons, type Scenario, type Year } from './season'

type Result = { key: string; plans: Scenario[]; warning?: string }

export async function loadClubPlans(team: string, year: Year, user: string) {
  const mine = user ? loadPlans(team, year) : Promise.resolve().then(() => guestPlans(team, year))
  const [shared, personal] = await Promise.allSettled([published(team, year), mine])
  const archive = historical(team, year, fixtures(year, team))
  const owned = personal.status === 'fulfilled' ? personal.value : []
  const plans: Scenario[] = [
    ...(shared.status === 'fulfilled' ? shared.value.map(publicScenario) : []),
    ...owned,
    ...(archive ? [archive] : []),
  ]
  const warning =
    shared.status === 'rejected' || personal.status === 'rejected'
      ? 'Não foi possível consultar todas as projeções.'
      : undefined
  return { plans, owned, warning }
}

export function useClubPlans(team: string, year: Year, user: string, retry = 0) {
  const [result, setResult] = useState<Result>()
  const key = JSON.stringify([team, year, user, retry])
  useEffect(() => {
    if (!team) return
    let active = true
    loadClubPlans(team, year, user).then(({ plans, warning }) => {
      if (active) setResult({ key, plans, warning })
    })
    return () => {
      active = false
    }
  }, [team, year, user, key])
  return result?.key === key ? result : undefined
}

export function usePersonalClubs(year: Year, user: string) {
  const [saved, setSaved] = useState<{ user: string; year: Year; teams: string[]; error: boolean }>()
  useEffect(() => {
    if (!user || !supabase) return
    let active = true
    supabase
      .from('projections')
      .select('team')
      .eq('season', year)
      .eq('user_id', user)
      .then(({ data, error }) => {
        if (active) setSaved({ user, year, teams: data?.map((p) => p.team) ?? [], error: !!error })
      })
    return () => {
      active = false
    }
  }, [year, user])
  const local = useMemo(
    () =>
      user
        ? []
        : [...new Set(seasons[year].map((g) => g.home))].filter((c) => guestPlans(c, year).length),
    [year, user],
  )
  if (!user) return { teams: local, error: false }
  return saved?.user === user && saved.year === year ? saved : undefined
}
