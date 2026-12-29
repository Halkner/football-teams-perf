import ProjectionStatus from '../../../generated-ui/src/ProjectionStatus'
import {ArrowLeft} from 'lucide-react'
import AuthorInfo from '../../AuthorInfo'
import {Suspense} from 'react'
import RouteFailure from '../../../ui/RouteFailure'
import {publication} from '../../publication'
import Link from 'next/link'
import {notFound} from 'next/navigation'
import TeamPicker from '../../TeamPicker'
import {Results} from '../../Cards'

import Chart from '../../Chart'
export async function generateMetadata({params}:{params:Promise<{id:string}>}){
  const plan=await publication((await params).id)
  if(plan===null) notFound()
  if(!plan) return {title:'Projeção indisponível'}
  const publicPath='/projecao/'+plan.id
  const title=plan.name+' · '+plan.team+' '+plan.year+' | Projeta FC'
  const description=plan.author+' prevê '+plan.total+' pontos para '+plan.team+' no Brasileirão de '+plan.year+'.'
  return {title,description,authors:[{name:plan.author}],alternates:{canonical:publicPath},
    openGraph:{title,description,url:publicPath,images:[publicPath+'/imagem']}}
}
export default async function Detail({params}:{params:Promise<{id:string}>}){
  const plan=await publication((await params).id)
  if(plan===null) notFound()
  if(!plan) return <RouteFailure kind="offline"/>
  return <><span hidden data-public-version={plan.id} data-team={plan.team} data-year={plan.year}/><TeamPicker compact team={plan.team} year={plan.year as 2026|2027}/><Link prefetch={false} href={'/equipes/'+encodeURIComponent(plan.team)+'/'+plan.year}><ArrowLeft aria-hidden="true" size="17"/>Voltar às projeções</Link>
    <h2 className="byline">{plan.creatorId?<Link prefetch={false} href={'/criador/'+plan.creatorId}>{plan.author}</Link>:plan.author}</h2><h3>{plan.name}</h3><div className="pc-badges"><ProjectionStatus visibility="published" /></div>
    <div className="totals"><strong>{plan.total} pts</strong><Results counts={[3,1,0].map(v=>plan.rows.filter(g=>g.points===v).length)}/></div>
    <Suspense fallback={null}><AuthorInfo version={plan.id}/></Suspense>
    <section><h2>Evolução dos pontos</h2><Chart key={plan.id} rows={plan.rows} base={{id:plan.id,year:plan.year as 2026|2027,personal:false,label:plan.team+' · '+plan.name}}/></section></>
}

export const dynamic = 'force-dynamic'
