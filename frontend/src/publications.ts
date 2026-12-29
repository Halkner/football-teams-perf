import { useEffect, useState } from 'react'
import { supabase, localOperation } from './supabase'
import type { Picks } from './season'

export type Publication = {
  version: string
  title: string
  creator_id: string
  byline: string
  picks: Picks
  pinned: boolean
  preferred: boolean
}
export type Creator = { uid: string; email: string; preferred: boolean; total: number; byline: string }

export async function operation<T = void>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!supabase) return localOperation<T>(name, args)
  const { data, error } = await supabase.rpc('fc_' + name, args)
  if (error) {
    if (error.code === '23505') throw Error('Esta conta já é criadora ou administradora.')
    if (error.code === '42501') throw Error('Acesso negado. Atualize a página.')
    if (error.code === 'P0001') throw Error(error.message)
    throw Error(
      'Não foi possível concluir a operação. Verifique a conexão e a configuração do Supabase.',
    )
  }
  return data as T
}
export type Owned = {
  source: string | null
  version: string
  title: string
  team: string
  season: number
  pinned: boolean
}
export async function published(team: string, season: number) {
  type Row = Omit<Publication, 'creator_id'> & { creator_id?: string | null }
  const rows = await operation<Row[]>('publications', { p_team: team, p_season: season })
  // Conta excluída ou migração ainda pendente: mantenha a publicação isolada.
  const items = rows.map((row) => ({ ...row, creator_id: row.creator_id || 'version:' + row.version }))
  const names = new Map<string, Set<string>>()
  for (const { byline, creator_id } of items) {
    if (!names.has(byline)) names.set(byline, new Set())
    names.get(byline)!.add(creator_id)
  }
  return items.map((item) =>
    names.get(item.byline)!.size > 1
      ? { ...item, byline: item.byline + ' · #' + item.creator_id.slice(-6).toUpperCase() }
      : item,
  )
}

export function useStaff(user: string, attempt = 0) {
  const [access, setAccess] = useState<{ id: string; attempt: number; role: string }>()
  useEffect(() => {
    if (!user) return
    let active = true
    operation<string>('role')
      .then((role) => {
        if (active) setAccess({ id: user, attempt, role })
      })
      .catch(() => {
        if (active) setAccess({ id: user, attempt, role: 'unavailable' })
      })
    return () => {
      active = false
    }
  }, [user, attempt])
  if (!user) return 'user'
  return access?.id === user && access.attempt === attempt ? access.role : undefined
}

export type CatalogItem = { version: string; team: string; published_at: string; channel_url: string | null }
export function useCatalog(year: number, enabled = true) {
  const [catalog, setCatalog] = useState<{ year: number; items: CatalogItem[] }>()
  useEffect(() => {
    let active = true
    if (!enabled) return
    operation<CatalogItem[]>('catalog', { p_season: year })
      .then((items) => {
        if (active && Array.isArray(items)) setCatalog({ year, items })
      })
      .catch(() => {
        /* A migração opcional do catálogo pode ainda não estar instalada. */
      })
    return () => {
      active = false
    }
  }, [year, enabled])
  return catalog?.year === year ? catalog.items : []
}

export function publicScenario(item: Publication, index: number) {
  return {
    id: 'public:' + item.version,
    name: item.byline + ' · ' + item.title,
    title: item.title,
    author: item.byline,
    creatorId: item.creator_id,
    main: index === 0,
    picks: item.picks,
  }
}
