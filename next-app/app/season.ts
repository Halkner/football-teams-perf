import {calendar} from './calendar'
import 'server-only'
import teams from './teams.json'
import {notFound} from 'next/navigation'

type Result='V'|'E'|'D'
export type Game={home:string;away:string;id?:number;round:number;utc:string|null;status:string;score:number[]|null;base?:string}
export type Year=2026|2027
export async function season(year:Year):Promise<Game[]>{
  const remote=await calendar()
  if(remote)return remote[year].games
  return year===2026?require('./matches2026.json'):require('./matches2027.json')
}
export function seasonYear(value:string):Year{
  if(value!=='2026' && value!=='2027') notFound()
  return value==='2026'?2026:2027
}
export type TeamProps={params:Promise<{team:string;year:string}>}
export async function readTeam(params:TeamProps['params']){
  const raw=await params
  const year=seasonYear(raw.year)
  let team:string
  try {team=decodeURIComponent(raw.team).normalize('NFC')} catch {notFound()}
  if(!teams[year].includes(team)) notFound()
  return {team,year,path:'/equipes/'+encodeURIComponent(team)+'/'+year}
}
const format=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})
export function when(g:Game){
  if(g.status==='BASE') return g.base+' · provisório'
  if(!g.utc || g.status==='POSTPONED') return 'A definir'
  if(g.status==='SCHEDULED') return g.utc.slice(8,10)+'/'+g.utc.slice(5,7)
  return format.format(new Date(g.utc))
}
export function historicalPicks(team:string):Record<string,Result>|undefined{
  return require('./history.json')[team]
}
export const points = { V: 3, E: 1, D: 0 }
export async function fixtures(year: Year, team: string) {
  return teamGames(await season(year),team)
}
export function teamGames(games:Game[],team:string){
  return games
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
export async function standings(year: Year) {
  const games=await season(year)
  const teams = [...new Set(games.map((g) => g.home))]
  const rows = teams
    .map((team) => {
      let pts = 0,
        wins = 0,
        gd = 0,
        gf = 0,
        played = 0
      const form: Result[] = []
      let draws = 0
      for (const g of teamGames(games, team)) {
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
      const pair = teamGames(games, rows[i].team).filter(g => g.opponent === rows[i+1].team && g.score)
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

export function locked(g:Game){
  return !!g.score || !['BASE','SCHEDULED','TIMED','POSTPONED'].includes(g.status) ||
    (g.status!=='POSTPONED' && !!g.utc && Date.parse(g.utc)<=Date.now())
}
