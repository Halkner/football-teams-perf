import { baseUrl } from './platform'
import { parseRoute } from './parseRoute'
import type { Year } from './season'

const pages = ['projecoes', 'calendario', 'classificacao', 'minhas', 'admin']
export function address(page: number, team: string, year: Year, id = '') {
  const base = new URL(baseUrl, location.origin)
  base.hash = '/' + [pages[page], year, encodeURIComponent(team)].join('/')
  if (page === 0 && id.startsWith('public:')) base.hash += '/' + encodeURIComponent(id.slice(7))
  else if (page === 0 && id) base.hash += id === 'archive' ? '/historico' : '/pessoal'
  return base.href
}
export function creatorLink(id: string) {
  const url = new URL(baseUrl, location.origin)
  url.hash = '/criador/' + id
  return url.href
}

export function readRoute() {
  return parseRoute(location.hash)
}
