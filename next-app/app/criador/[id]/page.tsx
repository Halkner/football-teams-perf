import {ArrowRight} from 'lucide-react'
import AuthorInfo from '../../AuthorInfo'
import {Suspense} from 'react'
import {creatorPage,useRpc} from '../../publicRpc'
import {publications} from '../../publication'
import {notFound} from 'next/navigation'
import Link from 'next/link'
import {creatorId,teamPath} from '../../plan'
import Unavailable from '../../Unavailable'
type Props={params:Promise<{id:string}>;searchParams:Promise<{pagina?:string}>}
async function byCreator({params,searchParams}:Props){
  const {id}=await params
  if(!/^[a-f0-9]{64}$/.test(id)) notFound()
  const page=Number((await searchParams).pagina??1)
  if(!Number.isSafeInteger(page)||page<1||page>100000) notFound()
  if(useRpc) return {id,page,plans:await creatorPage(id,page)}
  const plans=(await publications())?.filter(p=>p.creatorId===id)
  if(plans && !plans.length && id!==creatorId) notFound()
  return {id,plans,page}
}
export async function generateMetadata(props:Props){
  const {id,plans}=await byCreator(props)
  return {title:(plans?.[0]?.author??'Criador')+' | Projeta FC',alternates:{canonical:'/criador/'+id}}
}
export default async function Profile(props:Props){
  const {plans,page}=await byCreator(props)
  if(!plans) return <Unavailable/>
  return <><Link prefetch={false} href={useRpc && plans[0]?'/equipes/'+encodeURIComponent(plans[0].team)+'/'+plans[0].year:useRpc?'/':teamPath}>Ver equipe</Link>
    {!plans.length ? <p>Nenhuma projeção publicada.</p> : <h1>{plans[0].author}</h1>}
    {plans[0]&&<Suspense fallback={null}><AuthorInfo version={plans[0].id} profile/></Suspense>}
    {plans.slice(0,12).map(plan=><article key={plan.id}><small>{plan.team} · {plan.year}{plan.main?' · Principal':''}</small><h2>{plan.name}</h2>
      <strong>{plan.total} pts</strong><Link prefetch={false} href={'/projecao/'+plan.id}>Ver detalhes<ArrowRight aria-hidden="true" size="16"/></Link></article>)}
    <nav>{page>1 && <Link prefetch={false} href={'?pagina='+(page-1)}>Anterior</Link>}
      {plans.length>12 && <Link prefetch={false} href={'?pagina='+(page+1)}>Próxima</Link>}</nav></>
}
export const dynamic = 'force-dynamic'
