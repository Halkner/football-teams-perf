import {ArrowRight} from 'lucide-react'
import {CircleUserRound,BadgeCheck} from 'lucide-react'
import Badge from './Badge'
import {publications} from './publication'
import Link from 'next/link'
import {teamPage,useRpc} from './publicRpc'
import type {Year} from './season'
import Unavailable from './Unavailable'
export async function Cards({team='Flamengo',year=2027,page=1}:{team?:string;year?:Year;page?:number}={}){
  const path='/equipes/'+encodeURIComponent(team)+'/'+year
  const plans=useRpc ? await teamPage(team,year,page) : (await publications())?.map(p=>({
    ...p,trend:p.rows.map(g=>g.points),counts:[3,1,0].map(points=>p.rows.filter(g=>g.points===points).length)
  }))
  if(!plans) return <Unavailable/>
  if(!plans.length) return <><p>Nenhuma projeção publicada.</p>{page>1 && <Link href={path}>Primeira página</Link>}</>
  return <><h2 className="creator-heading">Projeções dos criadores <small>{plans.length>12?'12+':plans.length}</small></h2>
    <div className="legend"><span>⭐ Principal é o destaque da equipe.</span><span><BadgeCheck size={16}/> Criador autorizado pelo Projeta FC.</span></div>
    <div className="public-grid">{plans.slice(0,12).map((plan,i)=>{
      const primary=useRpc?plan.main:i===0
      return <article key={plan.id} className={'projection-card'+(primary?' primary':'')}>
        <div className="person"><CircleUserRound size={20}/>
          {plan.creatorId?<Link prefetch={false} href={'/criador/'+plan.creatorId}>{plan.author}<BadgeCheck size={16}/></Link>:plan.author}
          {primary&&<small>★ Projeção principal</small>}
        </div>
        <h3>{plan.name}</h3><strong>{plan.total} <em>pts</em></strong>
        {'trend' in plan && Array.isArray(plan.trend)?<Trend values={plan.trend} id={plan.id}/>:
          <div className="distribution">{plan.counts.map((n,i)=><i key={i} style={{flex:n}}/>)}</div>}
        <Results counts={plan.counts}/>
        <div className="foot"><small>{useRpc?'Publicada':'Simulação local'}</small>
          <Link className="pc-open" prefetch={false} href={'/projecao/'+plan.id}>Ver detalhes<ArrowRight aria-hidden="true" size="16"/></Link></div>
      </article>
    })}</div>
    {page>1 && <Link prefetch={false} href={path+'?pagina='+(page-1)}>Anterior</Link>}
    {plans.length>12 && <Link prefetch={false} href={path+'?pagina='+(page+1)}>Próxima</Link>}</>
}


export function TeamHeader({team='Flamengo',year=2027}={}){
  const path='/equipes/'+encodeURIComponent(team)+'/'+year
  return <><small>BRASILEIRÃO SÉRIE A / {year}</small>
    <h1><Link prefetch={false} href={path}><Badge team={team} size={46}/> {team}</Link></h1></>
}

export function Results({counts}:{counts:number[]}){
  return <div className="results">{counts.map((n,i)=><span key={i}><b>{n}</b> {['vitórias','empates','derrotas'][i]}</span>)}</div>
}
function Trend({values,id}:{values:number[];id:string}){
  let total=0
  const scale=48/Math.max(1,values.reduce((a,b)=>a+b,0))
  const line='0,52 '+values.map((v,i)=>((i+1)*196/values.length)+','+(52-scale*(total+=v))).join(' ')
  return <svg aria-hidden="true" className="trend" viewBox="0 0 202 56">
    <linearGradient id={'fade'+id} x2="0" y2="1"><stop stopColor="currentColor" stopOpacity=".28"/><stop offset="1" stopColor="currentColor" stopOpacity="0"/></linearGradient>
    <path d="M0 14H196 M0 32H196 M0 50H196" stroke="#344257" strokeDasharray="3 4"/>
    <polygon points={line+' 196,56 0,56'} fill={'url(#fade'+id+')'}/>
    <polyline points={line} fill="none" stroke="currentColor" strokeWidth="2.4"/>
    <circle cx="196" cy={52-scale*total} r="3" fill="currentColor"/>
  </svg>
}
