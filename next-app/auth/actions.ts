'use server'
import {redirect} from 'next/navigation'
import {serverClient,origin} from './server'
import {destination} from './config'
import {googleLoginClientId,googleLoginHref} from './google-login'

export async function login(target:string){
  const client=await serverClient(true)
  const next=destination(target)
  if(!client) redirect(next+'?login=indisponivel')
  if(googleLoginClientId()) redirect(googleLoginHref(next==='/admin'?'admin':next==='/minhas'?'library':'account',next))
  const callback=new URL('/auth/callback',origin())
  callback.searchParams.set('next',next)
  const {data,error}=await client.auth.signInWithOAuth({
    provider:'google',options:{redirectTo:callback.href,skipBrowserRedirect:true}
  })
  if(error || !data.url) redirect(next+'?login=erro')
  redirect(data.url)
}

export async function logout(){
  const client=await serverClient(true)
  if(client){
    const {error}=await client.auth.signOut({scope:'local'})
    if(error) redirect('/minhas?login=saida')
  }
  redirect('/')
}
