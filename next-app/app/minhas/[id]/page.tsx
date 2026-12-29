import ProjectionStatus from '../../../generated-ui/src/ProjectionStatus'
import RouteFailure from '../../../ui/RouteFailure'
import {ArrowLeft} from 'lucide-react'
import Chart from '../../Chart'
import Editor from '../Editor'
import Link from 'next/link'
import {notFound} from 'next/navigation'
import {serverClient} from '../../../auth/server'
import {fixtures,seasonYear,points,locked} from '../../season'
import teams from '../../teams.json'

export const dynamic='force-dynamic'
type Props={params:Promise<{id:string}>;searchParams:Promise<{pagina?:string}>}
export default async function Picks({params,searchParams}:Props){
  const {id}=await params
  const page=Number((await searchParams).pagina)
  const back=<Link prefetch={false} href={page>1&&page<=100000&&Number.isInteger(page)?'/minhas?pagina='+page:'/minhas'}><ArrowLeft aria-hidden="true" size="17"/>Minhas projeções</Link>
  if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)) notFound()
  const client=await serverClient()
  const user=client && (await client.auth.getUser()).data.user
  if(!client || !user) return <RouteFailure kind="login"/>
  const {data,error}=await client.from('projections').select('team,season,name,created_at,updated_at,predictions(opponent,venue,result)')
    .eq('id',id).eq('user_id',user.id).maybeSingle()
  if(error) return <RouteFailure kind="offline"/>
  if(!data) return <RouteFailure kind={error?"offline":"missing"}/>
  const year=seasonYear(String(data.season))
  if(!teams[year].includes(data.team)) notFound()
  const picks=new Map<string,keyof typeof points>()
  for(const p of data.predictions) picks.set(p.opponent+'/'+p.venue,p.result)
  const games=(await fixtures(year,data.team))
  let total=0
  const rows=games.map(g=>{
    const pick=picks.get(g.key)
    total+=pick?points[pick]:0
    return {round:g.round,opponent:g.opponent,total}
  })
  return <><span hidden data-personal-id={id} data-team={data.team} data-year={year}/>{back}<h1>{data.name}</h1><p>{data.team} · {year} · Versão privada</p><div className="pc-badges"><ProjectionStatus visibility="private" /></div>
    <section><h2>Evolução dos pontos</h2>
      <Chart key={id} rows={rows} base={{id,year,personal:true,label:data.team+' · '+data.name}}/>
    </section>
    <Editor draftKey={['projeta','draft',user.id,year,data.team,id,'edit'].join(':')} id={id} team={data.team} year={year} edited={!!data.updated_at} expected={data.updated_at??data.created_at} name={data.name}
      initial={Object.fromEntries(picks)} games={games.map(g=>({
        key:g.key,venue:g.venue,locked:locked(g),label:'R'+g.round+' · '+g.home+' × '+g.away
      }))}/></>
}
