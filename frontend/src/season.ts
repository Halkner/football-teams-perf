import { files, plans } from './seasonData'
import { baseUrl } from './platform'
import calendar from '../data/2027/calendar.json'

export type Result = 'V' | 'E' | 'D'
export type Picks = Record<string, Result>
export type Scenario = {
  id: string
  name: string
  picks: Picks
  local?: boolean
  createdAt?: string
  updatedAt?: string
  author?: string
  creatorId?: string
  main?: boolean
  title?: string
}
export function sectionKey(p: Scenario) {
  return p.author ? 'creator:' + (p.creatorId ?? p.id) : p.id === 'archive' ? 'archive' : 'personal'
}

export type Game = {
  home: string
  away: string
  round: number
  date: string
  status: string
  utc?: string | null
  score: number[] | null
  id?: number
}
export type Legacy = {
  teamId: number
  teamShortName: string
  matches: {
    matchId: number
    adversarioId: number
    matchday: number
    date: string
    local: string
    status: string
    golsPro: number
    golsContra: number
  }[]
}
type Fixture = (typeof calendar.matches)[number] & {
  api?: { matchday: number; utcDate: string | null; status: string; score: number[] | null }
}
const old = Object.values(files).filter((t) => t.teamId)
const aliases: Record<number, string> = {
  1766: 'Atlético-MG',
  1768: 'Athletico-PR',
  1780: 'Vasco',
  4287: 'Remo',
}
const names = Object.fromEntries(old.map((t) => [t.teamId, aliases[t.teamId] ?? t.teamShortName]))
const crestFiles: Record<string, string> = {
  Flamengo: 'flamengo.png',
  'Athletico-PR': 'athletico-pr.png',
  'Atlético-MG': 'badges/atletico-mg.svg',
  Bahia: 'badges/bahia.svg',
  Botafogo: 'badges/botafogo.svg',
  Bragantino: 'badges/bragantino.svg',
  Chapecoense: 'badges/chapecoense.svg',
  Corinthians: 'badges/corinthians.svg',
  Coritiba: 'badges/coritiba.svg',
  Cruzeiro: 'badges/cruzeiro.svg',
  Fluminense: 'badges/fluminense.svg',
  Fortaleza: 'badges/fortaleza.svg',
  Grêmio: 'badges/gremio.svg',
  Internacional: 'badges/internacional.svg',
  Juventude: 'badges/juventude.svg',
  Mirassol: 'badges/mirassol.svg',
  Novorizontino: 'badges/novorizontino.svg',
  Palmeiras: 'badges/palmeiras.svg',
  Remo: 'badges/remo.svg',
  Santos: 'badges/santos.svg',
  'São Paulo': 'badges/sao-paulo.svg',
  Vasco: 'badges/vasco.svg',
  'Vila Nova': 'badges/vila-nova.svg',
  Vitória: 'badges/vitoria.svg',
}
export const badges: Record<string, string> = Object.fromEntries(
  Object.entries(crestFiles).map(([team, file]) => [team, baseUrl + file]),
)
const zone = 'America/Sao_Paulo'
const format = new Intl.DateTimeFormat('pt-BR', {
  timeZone: zone,
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})
const archive: Game[] = old.flatMap((t) =>
  t.matches
    .filter((m) => m.local === 'CASA')
    .map((m) => ({
      home: names[t.teamId],
      away: names[m.adversarioId],
      round: m.matchday,
      date: format.format(new Date(m.date)),
      utc: m.date,
      id: m.matchId,
      status: m.status,
      score: m.status === 'FINISHED' ? [m.golsPro, m.golsContra] : null,
    })),
)
const current: Game[] = calendar.matches.map(({ mandante, visitante, rodada, datas, api }: Fixture) => {
  let date = datas.slice(1, -1) + ' · base'
  if (api)
    date =
      !api.utcDate || api.status === 'POSTPONED'
        ? 'A definir'
        : api.status === 'SCHEDULED'
          ? api.utcDate.slice(8, 10) + '/' + api.utcDate.slice(5, 7)
          : format.format(new Date(api.utcDate))
  return {
    home: mandante,
    away: visitante,
    round: api?.matchday ?? rodada,
    date,
    utc: api?.utcDate,
    score: api?.score ?? null,
    status: api?.status ?? 'BASE',
  }
})
export const seasons = { 2026: archive, 2027: current }
export type Year = keyof typeof seasons
export const calendarUpdates: Partial<Record<Year, string | null>> = {}
type IncomingGame = Omit<Game,'date'> & {base?:string}
export function installCalendar(data:Record<Year,{updatedAt:string|null;games:IncomingGame[]}>) {
  for(const year of [2026,2027] as const){
    seasons[year]=data[year].games.map(g=>{
      const date=g.status==='BASE'?g.base+' · base'
        :!g.utc||g.status==='POSTPONED'?'A definir'
        :g.status==='SCHEDULED'?g.utc.slice(8,10)+'/'+g.utc.slice(5,7)
        :format.format(new Date(g.utc))
      return {...g,date}
    })
    calendarUpdates[year]=data[year].updatedAt
  }
}
export const points = { V: 3, E: 1, D: 0 }
export function fixtures(year: Year, team: string) {
  return seasons[year]
    .filter((g) => [g.home, g.away].includes(team))
    .map((g) => {
      const home = g.home === team
      const opponent = home ? g.away : g.home
      const venue = home ? 'CASA' : 'FORA'
      const diff = g.score ? (g.score[0] - g.score[1]) * (home ? 1 : -1) : null
      const result: Result | null = diff === null ? null : diff > 0 ? 'V' : diff < 0 ? 'D' : 'E'
      return {
        ...g,
        opponent,
        venue,
        result,
        key: opponent + '/' + venue,
        label: opponent + (home ? ' (C)' : ' (F)'),
      }
    })
    .sort((a, b) => {
      if (!!a.score !== !!b.score) return a.score ? -1 : 1
      if (a.status === 'POSTPONED' && b.status !== 'POSTPONED') return 1
      if (b.status === 'POSTPONED' && a.status !== 'POSTPONED') return -1
      return a.utc && b.utc ? a.utc.localeCompare(b.utc) : a.round - b.round
    })
}
export type Match = ReturnType<typeof fixtures>[number]
export function historical(team: string, year: Year, games: Match[]): Scenario | undefined {
  if (year !== 2026) return
  const plan = plans.find((p) => names[files['../data/' + p.team + '.json']?.teamId] === team)
  if (!plan) return
  const byId = new Map(plan.projections.map((p) => [p.matchId, p.r]))
  return {
    id: 'archive',
    name: 'Projeção 2026',
    picks: Object.fromEntries(games.map((g) => [g.key, byId.get(g.id!)!])),
  }
}
export function standings(year: Year) {
  const teams = [...new Set(seasons[year].map((g) => g.home))]
  const rows = teams
    .map((team) => {
      let pts = 0,
        wins = 0,
        gd = 0,
        gf = 0,
        played = 0
      const form: Result[] = []
      let draws = 0
      for (const g of fixtures(year, team)) {
        if (!g.score || !g.result) continue
        played++
        form.push(g.result)
        if (g.result === 'E') draws++
        pts += points[g.result]
        if (g.result === 'V') wins++
        const goals = g.score[g.home === team ? 0 : 1]
        gf += goals
        gd += 2 * goals - g.score[0] - g.score[1]
      }
      return { team, pts, wins, gd, gf, played, draws, losses: played - wins - draws,
        form: form.slice(-5), rate: played ? (pts / (played * 3)).toLocaleString('pt-BR',
          { style: 'percent', maximumFractionDigits: 1 }) : '–' }
    })
    .sort(
      (a, b) =>
        b.pts - a.pts ||
        b.wins - a.wins ||
        b.gd - a.gd ||
        b.gf - a.gf ||
        a.team.localeCompare(b.team, 'pt-BR'),
    )
  // O confronto direto só desempata dois clubes e considera os dois jogos.
  const tied = (a: typeof rows[number], b: typeof rows[number]) =>
    a.pts === b.pts && a.wins === b.wins && a.gd === b.gd && a.gf === b.gf
  for (let i = 0; i < rows.length;) {
    let end = i + 1
    while (end < rows.length && tied(rows[i], rows[end])) end++
    if (end === i + 2) {
      const pair = fixtures(year, rows[i].team).filter(g => g.opponent === rows[i+1].team && g.score)
      if (pair.length === 2) {
        const balance = pair.reduce((sum,g) => sum + (g.result === 'V' ? 1 : g.result === 'D' ? -1 : 0), 0)
        const goals = pair.reduce((sum,g) => sum + (g.score![0] - g.score![1]) * (g.venue === 'CASA' ? 1 : -1), 0)
        if ((balance || goals) < 0) [rows[i], rows[i+1]] = [rows[i+1], rows[i]]
      }
    }
    i = end
  }
  return rows
}
export function locked(g: Game) {
  return (
    !!g.score ||
    !['BASE', 'SCHEDULED', 'TIMED', 'POSTPONED'].includes(g.status) ||
    (g.status !== 'POSTPONED' && !!g.utc && Date.parse(g.utc) <= Date.now())
  )
}
export const outcomes = { V: 'Vitória', E: 'Empate', D: 'Derrota' }

export const colors: Record<string, string> = {
  Flamengo: '#de1535',
  Palmeiras: '#00a559',
  Fluminense: '#a52554',
  Cruzeiro: '#2768ff',
  'Athletico-PR': '#fc2644',
  Grêmio: '#30adff',
  Coritiba: '#29ae68',
  Bahia: '#308aff',
  Vitória: '#ec1935',
  Fortaleza: '#3269ff',
  Juventude: '#29ae68',
  'Vila Nova': '#ff3245',
  Bragantino: '#e9244f',
  Mirassol: '#f9cc39',
  Novorizontino: '#ffaa23',
  'São Paulo': '#f82234',
  Internacional: '#ed1934',
}
