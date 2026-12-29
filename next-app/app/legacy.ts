/** Resolve only known old hash routes. OAuth callbacks take priority. */
export function legacyPath({hash, search}: Pick<URL, 'hash' | 'search'>): string | null {
  const query = new URLSearchParams(search)
  if (query.has('code') || query.has('error')) return null
  const creator = /^#\/criador\/([a-f0-9]{64})$/.exec(hash)
  if (creator) return '/criador/' + creator[1]
  const match = /^#\/(projecoes|calendario|classificacao|minhas|admin)\/(2026|2027)\/([^/]+)(?:\/([a-zA-Z0-9-]{1,64}))?$/.exec(hash)
  if (!match) return null
  const [, page, year, raw, version] = match
  if (version && page !== 'projecoes') return null
  let club: string
  try {
    club = decodeURIComponent(raw).normalize('NFC')
  } catch {
    return null
  }
  if (!/^[\p{L}0-9][\p{L}0-9 -]{0,59}$/u.test(club)) return null
  const team = encodeURIComponent(club)
  const base = '/equipes/' + team + '/' + year
  if (page === 'admin' || page === 'minhas') return '/' + page
  if (page === 'classificacao') return '/classificacao/' + year + '?equipe=' + team
  if (page === 'calendario') return base + '/calendario'
  if (version === 'historico') return base + '/historico'
  if (version === 'pessoal') return '/minhas'
  return version ? '/projecao/' + version : base
}
