import ProjectionStatus from '../../generated-ui/src/ProjectionStatus'
import {ArrowRight} from 'lucide-react'
import Publish from './Publish'
import Link from 'next/link'
import Badge from '../Badge'
import type {serverClient} from '../../auth/server'

type Plan={id:string;title:string;team:string;season:number;wins:number;draws:number;losses:number;version:string|null;synced:boolean|null}
type Client=NonNullable<Awaited<ReturnType<typeof serverClient>>>
export default async function Plans({client,page,publish}:{client:Client;page:number;publish:boolean}){
  const {data,error}=await client.rpc('fc_my_plans_page',{p_offset:(page-1)*12,p_limit:13})
  if(error || !Array.isArray(data)) return <p role="alert">Falha ao carregar suas projeções.
    <a href={'/minhas?pagina='+page}>Tentar novamente</a></p>
  const plans:Plan[]=data
  return <>
    {!plans.length && <p>{page===1?'Você ainda não salvou projeções nesta conta.':'Nenhuma projeção nesta página.'}</p>}
    <div className="my-plans">{plans.slice(0,12).map(plan=>
      <article key={plan.id}>
        <small><Badge team={plan.team}/> {plan.team} · {plan.season}</small>
        <h2>{plan.title}</h2>
        <strong>{plan.wins*3+plan.draws} pts</strong>
        <p>{plan.wins+plan.draws+plan.losses} de 38 palpites</p>
        <div className="pc-badges">
          <ProjectionStatus visibility="private" />
          {plan.version && <ProjectionStatus visibility="published" />}
        </div>
        {plan.version && <p>{plan.synced?'Sincronizada':'Alterações pendentes'}</p>}
        <Link prefetch={false} href={'/minhas/'+plan.id+'?pagina='+page}>Ver meus palpites<ArrowRight aria-hidden="true" size="16"/></Link>
        {plan.version && <Link prefetch={false} href={'/projecao/'+plan.version}>Ver publicação</Link>}
        {publish&&<Publish plan={plan}/> }
      </article>)}</div>
    <nav>
      {page>1 && <Link prefetch={false} href={'/minhas?pagina='+(page-1)}>Anterior</Link>}
      {plans.length>12 && <Link prefetch={false} href={'/minhas?pagina='+(page+1)}>Próxima</Link>}
    </nav>
  </>
}
