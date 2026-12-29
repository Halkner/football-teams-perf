import type { Legacy, Result } from './season'
export const files = import.meta.glob<Legacy>('../data/*.json', { eager: true, import: 'default' })
export const plans = Object.values(
  import.meta.glob<{ team: string; projections: { matchId: number; r: Result }[] }>(
    '../data/projections/*.json',
    { eager: true, import: 'default' },
  ),
)
