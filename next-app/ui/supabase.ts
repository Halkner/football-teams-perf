import {createBrowserClient} from '@supabase/ssr'
import {url,key} from '../auth/config'
import {handleCallback} from '../generated-ui/src/loginCallback'

// Same PKCE cookies as serverClient. Only the public key belongs in the browser.
export const supabase=url&&key?createBrowserClient(url,key,{
  auth:{detectSessionInUrl:false,flowType:'pkce'}
}):null
export const redirectTo=new URL('/',location.origin).href
// The server callback uses a short status code. The shared login form
// returns a PKCE code to the homepage. Consume either result only once.
async function readLoginResult(){
  const target=new URL(location.href)
  const status=target.searchParams.get('login')
  if((status==='cancelado'||status==='erro')&&!target.searchParams.has('code')&&!target.searchParams.has('error')){
    target.searchParams.delete('login')
    history.replaceState(history.state,'',target.href)
    try{sessionStorage.removeItem('projeta:import')}catch{/* Storage unavailable */}
    return status==='cancelado'?'Login cancelado.':'Não foi possível entrar. Tente novamente.'
  }
  return handleCallback(supabase,redirectTo)
}
export const callbackMessage=readLoginResult()

export async function localOperation<T>(name:string,args:Record<string,unknown>):Promise<T>{
  if(!['127.0.0.1','localhost','[::1]'].includes(location.hostname))
    throw Error('Conexão indisponível.')
  const {preview}=await import('./preview')
  return preview(name,args) as T
}
