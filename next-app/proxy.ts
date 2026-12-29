import {NextResponse,type NextRequest} from 'next/server'
import {createServerClient} from '@supabase/ssr'
import {url,key} from './auth/config'
import {googleLoginClientId,googleLoginPath} from './auth/google-login'

const development=process.env.NODE_ENV==='development'
const supabaseOrigin=url ? ' '+new URL(url).origin : ''

function contentSecurityPolicy(nonce:string,googleLogin:boolean){
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development?" 'unsafe-eval'":''}`,
    "style-src 'self' 'unsafe-inline'"+(googleLogin?' https://accounts.google.com/gsi/style':''),
    "img-src 'self' data: blob: https://lh3.googleusercontent.com"+supabaseOrigin,
    "font-src 'self'",
    "connect-src 'self'"+supabaseOrigin+(googleLogin?' https://accounts.google.com/gsi/':''),
    ...(googleLogin?['frame-src https://accounts.google.com/gsi/']:[]),
    "form-action 'self' https://accounts.google.com"+supabaseOrigin,
    "base-uri 'none'",
    "object-src 'none'",
    "frame-ancestors 'none'",
  ].join('; ')
}

export async function proxy(request:NextRequest){
  const personal=/^\/(?:minhas|admin|perfil)(?:\/|$)/.test(request.nextUrl.pathname)
  const googleLogin=request.nextUrl.pathname===googleLoginPath && Boolean(googleLoginClientId())
  const nonce=Buffer.from(crypto.randomUUID()).toString('base64')
  const policy=contentSecurityPolicy(nonce,googleLogin)
  function forward(){
    // The request header lets Next attach the matching nonce to its rendered scripts.
    const headers=new Headers(request.headers)
    headers.set('Content-Security-Policy',policy)
    if(googleLogin) headers.set('x-nonce',nonce)
    return NextResponse.next({request:{headers}})
  }
  let response=forward()
  if(personal && url && key && request.method==='GET'){
    const client=createServerClient(url,key,{cookies:{
      getAll:()=>request.cookies.getAll(),
      setAll(items,headers){
        for(const {name,value} of items) request.cookies.set(name,value)
        response=forward()
        for(const {name,value,options} of items) response.cookies.set(name,value,options)
        for(const [name,value] of Object.entries(headers)) response.headers.set(name,value)
      }
    }})
    await client.auth.getClaims()
  }
  const header=development?'Content-Security-Policy-Report-Only':'Content-Security-Policy'
  response.headers.set(header,policy)
  if(personal) response.headers.set('Cache-Control','private, no-store')
  if(googleLogin){
    response.headers.set('Cache-Control','private, no-store')
    response.headers.set('Referrer-Policy','strict-origin-when-cross-origin')
    response.headers.set('Cross-Origin-Opener-Policy','same-origin-allow-popups')
  }
  return response
}
export const config={
  // Exclude fetch-only endpoints and immutable assets. The nonce belongs to HTML documents.
  matcher:['/((?!api/|_next/|badges/|projecao/[^/]+/imagem/?$|.*\\.(?:css|ico|png|svg|webp|xml|txt)$).*)'],
}
