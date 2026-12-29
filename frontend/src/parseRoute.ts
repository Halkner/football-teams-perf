import { readSelection } from './plans'
import { seasons, type Year } from './season'

const pages = ['projecoes', 'calendario', 'classificacao', 'minhas', 'admin']
export function parseRoute(hash: string) {
  const fallback = { ...readSelection(), page: 0, id: '', invalid: false }
  if (!hash) return fallback
  const creator = hash.match(/^#\/criador\/([a-f0-9]{64})$/)
  if (creator) return { ...fallback, page: 5, id: creator[1] }
  try {
    const [page, y, club, version, ...extra] = hash.slice(2).split('/')
    const year = Number(y) as Year
    const team = decodeURIComponent(club)
    if (
      hash.startsWith('#/') &&
      pages.includes(page) &&
      seasons[year]?.some((g) => g.home === team) &&
      !extra.length &&
      (!version || (page === pages[0] && /^[a-zA-Z0-9-]{1,64}$/.test(version)))
    )
      return {
        team,
        year,
        page: pages.indexOf(page),
        id:
          version === 'pessoal'
            ? window.history.state?.detail || ''
            : version === 'historico'
              ? 'archive'
              : version
                ? 'public:' + version
                : '',
        invalid: false,
      }
  } catch {
    /* endereço malformado */
  }
  return { ...fallback, invalid: true }
}
