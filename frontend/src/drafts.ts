import { seasons, type Picks, type Year } from './season'

export type Draft = { name: string; picks: Picks; source: string }
export type DraftEntry = Draft & {
  guest: boolean
  key: string
  team: string
  season: Year
  originalId: string
  duplicate: boolean
}

export function draftId(
  user: string,
  year: number,
  team: string,
  originalId?: string,
  duplicate = false,
) {
  return [
    'projeta',
    'draft',
    user || 'guest',
    year,
    team,
    originalId ?? 'new',
    duplicate ? 'copy' : 'edit',
  ].join(':')
}

export function readDraft(key: string): Draft | null {
  for (const store of ['sessionStorage', 'localStorage'] as const) {
    try {
      const value = JSON.parse(
        window[store].getItem(key + (store === 'sessionStorage' ? ':recovery' : '')) ?? 'null',
      )
      if (value && typeof value.name === 'string' && value.picks && typeof value.picks === 'object')
        return { name: value.name, picks: value.picks, source: value.source ?? '' }
    } catch {
      /* Um armazenamento pode estar bloqueado. */
    }
  }
  return null
}

export function listDrafts(user: string) {
  const prefix = 'projeta:draft:' + (user || 'guest') + ':'
  const entries = new Map<string, DraftEntry>()
  for (const store of ['localStorage', 'sessionStorage'] as const) {
    try {
      for (const storageKey of Object.keys(window[store])) {
        if (!storageKey.startsWith(prefix)) continue
        const key = storageKey.replace(/:recovery$/, '')
        const [year, team, id, kind] = key.slice(prefix.length).split(':')
        const season = Number(year) as Year
        if (!seasons[season]?.some((g) => g.home === team) || !['edit', 'copy'].includes(kind)) continue
        const data = readDraft(key)
        if (data)
          entries.set(key, {
            ...data,
            guest: !user,
            key,
            team,
            season,
            originalId: id === 'new' ? '' : id,
            duplicate: kind === 'copy',
          })
      }
    } catch {
      /* Sem acesso ao armazenamento. */
    }
  }
  return [...entries.values()]
}

export function removeDraft(key: string) {
  localStorage.removeItem(key)
  sessionStorage.removeItem(key + ':recovery')
}

export function libraryDrafts(user: string) {
  return user ? [...listDrafts(user), ...listDrafts('')] : listDrafts('')
}
