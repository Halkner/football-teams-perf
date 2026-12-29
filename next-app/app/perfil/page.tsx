import RouteFailure from '../../ui/RouteFailure'
import {ArrowLeft} from 'lucide-react'
import Link from 'next/link'
import {serverClient} from '../../auth/server'
import Form from './Form'

export const dynamic='force-dynamic'
export default async function Profile(){
  const client=await serverClient()
  const user=client && (await client.auth.getUser()).data.user
  const result=client && user && await client.rpc('fc_author_profile')
  if(!user)return <RouteFailure kind="login"/>
  if(!result||result.error)return <RouteFailure kind="offline"/>
  if(!result.data)return <RouteFailure kind="restricted"/>
  return <>
    <span hidden data-open-profile="true"/>
    <Link href="/minhas"><ArrowLeft aria-hidden="true" size={17}/>Minhas projeções</Link>
    <h1>Meu perfil público</h1>
    <h2>{result.data.name}</h2><p>Estes dados aparecem nas suas publicações.</p>
    <Form profile={result.data}/>
  </>
}
