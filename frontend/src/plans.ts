import { supabase } from './supabase'
import { seasons, type Picks, type Scenario, type Year } from './season'

export type SavedPlan = Scenario & { team: string; season: Year }

export function guestKey(team: string, season: Year) {
  return 'projeta:guest:' + season + ':' + team
}

const memory = new Map<string, Scenario[]>()
export function guestPlans(team: string, season: Year): Scenario[] {
  const key = guestKey(team, season)
  const fallback = memory.get(key)
  if (fallback) return fallback
  let local: Scenario[] = [],
    legacy: Scenario[] = []
  try {
    local = JSON.parse(localStorage.getItem(key) ?? '[]')
  } catch {
    /* sem acesso */
  }
  try {
    legacy = JSON.parse(sessionStorage.getItem(key) ?? '[]')
  } catch {
    /* sem acesso */
  }
  if (!Array.isArray(local)) local = []
  if (!Array.isArray(legacy) || !legacy.length) return local
  const combined = [...local, ...legacy.filter((g) => !local.some((item) => item.id === g.id))]
  try {
    localStorage.setItem(key, JSON.stringify(combined))
    sessionStorage.removeItem(key)
  } catch {
    /* manter os dados da aba */
  }
  return combined
}

export function deviceStorage() {
  try {
    localStorage.setItem('projeta:probe', '1')
    localStorage.removeItem('projeta:probe')
    return true
  } catch {
    return false
  }
}
export const favoriteKey = 'projeta:favorite'
export function readFavorite() {
  try {
    const team = localStorage.getItem(favoriteKey)
    return team && Object.values(seasons).some(games => games.some(g => g.home === team)) ? team : ''
  } catch { return '' }
}

export function readSelection() {
  const favorite = readFavorite()
  if (favorite) return { year: (seasons[2027].some(g => g.home === favorite) ? 2027 : 2026) as Year, team: favorite }
  try {
    const { year, team } = JSON.parse(sessionStorage.getItem('projeta:location') ?? '{}')
    if ((year === 2026 || year === 2027) && seasons[year as Year].some((g) => g.home === team))
      return { year: year as Year, team: team as string }
  } catch {
    /* primeira visita */
  }
  return { year: 2027 as Year, team: 'Flamengo' }
}

export function listGuests(): SavedPlan[] {
  return ([2027, 2026] as const).flatMap((season) =>
    Array.from(new Set(seasons[season].map((g) => g.home))).flatMap((team) =>
      guestPlans(team, season).map((p) => ({ ...p, team, season, local: true })),
    ),
  )
}

export function writeGuest(team: string, season: Year, id: string, plan?: Scenario) {
  const items = guestPlans(team, season).filter((p) => p.id !== id)
  if (plan) items.push(plan)
  const key = guestKey(team, season)
  try {
    localStorage.setItem(key, JSON.stringify(items))
    memory.delete(key)
  } catch {
    if (!plan) throw Error('Não foi possível excluir neste navegador.')
    memory.set(key, items)
    return false
  }
  return true
}

export async function loadPlans(team?: string, season?: number): Promise<SavedPlan[]> {
  if (!supabase) throw Error('Login indisponível.')
  const client = supabase
  function fetchRows(edited: boolean) {
    const fields = 'id,team,season,name,created_at,predictions(opponent,venue,result)'
    let query = client.from('projections').select(edited ? fields + ',updated_at' : fields)
    if (team && season) query = query.eq('team', team).eq('season', season)
    return query.order('created_at', { ascending: false }).returns<
      Array<{
        id: string
        team: string
        season: Year
        name: string
        created_at: string
        updated_at?: string
        predictions: { opponent: string; venue: string; result: 'V' | 'E' | 'D' }[]
      }>
    >()
  }
  let response = await fetchRows(true)
  // Compatibilidade durante a instalação da migração 08.
  if (response.error && ['42703', 'PGRST204'].includes(response.error.code))
    response = await fetchRows(false)
  if (response.error) throw response.error
  return response.data.map((p) => ({
    id: p.id,
    name: p.name,
    team: p.team,
    season: p.season,
    createdAt: p.created_at,
    updatedAt: p.updated_at,
    picks: Object.fromEntries(p.predictions.map((m) => [m.opponent + '/' + m.venue, m.result])),
  }))
}

export async function removePlan(id: string) {
  if (!supabase) throw Error('Login indisponível.')
  const { error } = await supabase.from('projections').delete().eq('id', id).select('id').single()
  if (error) throw Error('Não foi possível excluir. Atualize a página e tente novamente.')
}

function rows(id: string, picks: Picks) {
  return Object.entries(picks).map(([key, result]) => {
    const [opponent, venue] = key.split('/')
    return { projection_id: id, opponent, venue, result }
  })
}
function saveError(code: string) {
  return Error(
    code === '23505' ? 'Já existe uma projeção com esse nome.' : 'Não foi possível salvar a projeção.',
  )
}

export async function updatePlan(original: Scenario, name: string, picks: Picks) {
  if (!supabase) throw Error('Login indisponível.')
  const changes = rows(original.id, picks).filter(
    (r) => original.picks[r.opponent + '/' + r.venue] !== r.result,
  )
  const renamed = name !== original.name
  if (renamed) {
    const { error } = await supabase
      .from('projections')
      .update({ name })
      .eq('id', original.id)
      .eq('name', original.name)
      .select('id')
      .single()
    if (error) throw saveError(error.code)
  }
  if (changes.length) {
    const { error } = await supabase
      .from('predictions')
      .upsert(changes, { onConflict: 'projection_id,opponent,venue' })
    if (error) {
      if (renamed) {
        const rollback = await supabase
          .from('projections')
          .update({ name: original.name })
          .eq('id', original.id)
          .eq('name', name)
          .select('id')
          .single()
        if (rollback.error)
          throw Error('Os palpites falharam e o nome pode ter mudado. Recarregue a página.')
      }
      throw Error('Não foi possível atualizar os palpites.')
    }
  }
  return original.id
}

export async function save(team: string, season: number, name: string, picks: Picks) {
  if (!supabase) throw Error('Login indisponível.')
  const { data, error } = await supabase
    .from('projections')
    .insert({ team, season, name })
    .select('id')
    .single()
  if (error) throw saveError(error.code)
  if (Object.keys(picks).length) {
    const response = await supabase.from('predictions').insert(rows(data.id, picks))
    if (response.error) {
      await removePlan(data.id)
      throw Error('Não foi possível salvar os palpites.')
    }
  }
  return data.id as string
}

export function copyName(plan: SavedPlan, plans: SavedPlan[]) {
  const names = new Set(
    plans
      .filter((p) => p.team === plan.team && p.season === plan.season)
      .map((p) => p.name.toLowerCase()),
  )
  for (let i = 1; ; i++) {
    const suffix = i === 1 ? ' (cópia)' : ' (cópia ' + i + ')'
    const name = plan.name.slice(0, 80 - suffix.length) + suffix
    if (!names.has(name.toLowerCase())) return name
  }
}
