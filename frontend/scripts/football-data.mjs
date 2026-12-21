const clubs = {
  1777:'Bahia', 4286:'Bragantino', 1779:'Corinthians', 4241:'Coritiba',
  1771:'Cruzeiro', 1783:'Flamengo', 1765:'Fluminense', 1767:'Grêmio',
  1766:'Atlético-MG', 4364:'Mirassol', 1769:'Palmeiras', 1768:'Athletico-PR',
  6685:'Santos', 1776:'São Paulo', 1780:'Vasco', 1782:'Vitória',
}
const promoted = ['Fortaleza', 'Juventude', 'Novorizontino', 'Vila Nova']
function club(team) {
  const name = clubs[team.id] ?? promoted.find(c =>
    [team.shortName, team.name].some(n => n?.toLowerCase().includes(c.toLowerCase())))
  if (!name) throw Error('Clube desconhecido: ' + team.name)
  return name
}

export function updates(payload) {
  if (payload.competition?.code !== 'BSA' || !Array.isArray(payload.matches))
    throw Error('Resposta inesperada da API')
  const pending = new Map()
  for (const m of payload.matches) {
    const key = club(m.homeTeam) + '/' + club(m.awayTeam)
    if (pending.has(key) || !Number.isInteger(m.id) ||
        !Number.isInteger(m.matchday) || m.matchday < 1 || m.matchday > 38 ||
        !m.season?.startDate?.startsWith('2027-') || !m.status ||
        !(m.utcDate == null && m.status === 'POSTPONED') &&
        (!m.utcDate || !Number.isFinite(Date.parse(m.utcDate))))
      throw Error('Jogo inválido ou duplicado: ' + key)
    const score = m.score?.fullTime
    const finished = ['FINISHED','AWARDED'].includes(m.status)
    if (finished && ![score?.home,score?.away].every(v => Number.isInteger(v) && v >= 0))
      throw Error('Placar inválido: ' + key)
    pending.set(key, {
      id: m.id, matchday: m.matchday, utcDate: m.utcDate ?? null, status: m.status,
      score: finished ? [score.home, score.away] : null,
    })
  }
  return pending
}

