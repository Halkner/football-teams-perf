import RouteFailure from '../../../ui/RouteFailure'
import {ArrowLeft} from 'lucide-react'
import DeviceEditor from '../DeviceEditor'
import Link from 'next/link'
import {notFound} from 'next/navigation'
import {serverClient} from '../../../auth/server'
import {fixtures,locked,seasonYear,season as loadSeason,teamGames} from '../../season'
import teams from '../../teams.json'
import Editor from '../Editor'

export const dynamic='force-dynamic'
type Query={searchParams:Promise<{clube?:string;copia?:string;local?:string;resume?:string}>}
export default async function NewPlan({searchParams}:Query){
  const back=<Link prefetch={false} href="/minhas"><ArrowLeft aria-hidden="true" size="17"/>Minhas projeções</Link>
  const client=await serverClient()
  const user=client && (await client.auth.getUser()).data.user
  const {clube,copia,local:requestedLocal,resume}=await searchParams
  const local=(!user&&!copia&&!requestedLocal)?'new':requestedLocal
  if((!client || !user)&&(!local||copia)) return <RouteFailure kind="login"/>
  if(!clube&&!copia){
    const calendars={2026:await loadSeason(2026),2027:await loadSeason(2027)}
    return <><span hidden data-new-team="Flamengo" data-use-selection="true" data-year="2027" data-local={local} data-signed-in={!!user}/>{back}<h1>Nova projeção</h1>
    <form className="profile-form">
      {local && <input type="hidden" name="local" value="new"/>}
      <label>Equipe e temporada
        <select name="clube" defaultValue="2027/Flamengo">
          {([2027,2026] as const).map(year=><optgroup key={year} label={String(year)}>
            {teams[year].filter(team=>teamGames(calendars[year],team).some(g=>!locked(g))).map(team=>
              <option value={year+'/'+team} key={team}>{team} · {year}</option>)}
          </optgroup>)}
        </select>
      </label>
      <button className="pc-open">Escolher palpites</button>
    </form></>
  }
  let [season,team]=String(clube).split('/')
  let name=''
  const initial:Record<string,string>={}
  if(copia&&client&&user){
    if(typeof copia!=='string'||!/^[a-f0-9-]{36}$/.test(copia)) notFound()
    const {data,error}=await client.from('projections').select('name,team,season,predictions(opponent,venue,result)')
      .eq('user_id',user.id).eq('id',copia).maybeSingle()
    if(!data) return <RouteFailure kind={error?"offline":"missing"}/>
    team=data.team
    season=String(data.season)
    name=data.name.slice(0,72)+' (cópia)'
    for(const p of data.predictions) initial[p.opponent+'/'+p.venue]=p.result
  }
  const year=seasonYear(season)
  if(!teams[year].includes(team)) notFound()
  const games=(await fixtures(year,team)).map(g=>({
    key:g.key,venue:g.venue,locked:locked(g),label:'R'+g.round+' · '+g.home+' × '+g.away
  }))
  if(local && typeof local==='string') return <><span hidden data-new-team={team} data-year={year} data-local={local} data-signed-in={!!user} data-resume={resume}/>{back}<h1>{team} · {year}</h1>
    <DeviceEditor key={local+team+year} resume={resume==='copy'||resume==='edit'?resume:undefined} local={local} year={year} team={team} games={games} loginAvailable={!!client} signedIn={!!user}/></>
  for(const g of games) if(g.locked) delete initial[g.key]
  return <><span hidden data-new-team={team} data-year={year} data-copy={copia}/>{back}<h1>{copia?'Duplicar projeção':'Nova projeção'}</h1>
    <p>{team} · {year} · Apenas jogos ainda disponíveis podem receber palpites.</p>
    {games.every(g=>g.locked)?<p>Não há jogos disponíveis.</p>:
      <Editor draftKey={['projeta','draft',user!.id,year,team,copia??'new',copia?'copy':'edit'].join(':')} id={null} expected="" team={team} year={year} name={name} initial={initial} games={games}/>}
  </>
}
