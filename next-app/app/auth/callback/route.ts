import {NextResponse,type NextRequest} from 'next/server'
import {serverClient,origin} from '../../../auth/server'
import {destination} from '../../../auth/config'

export async function GET(request:NextRequest){
  const params=request.nextUrl.searchParams
  const target=new URL(destination(params.get('next')),origin())
  const code=params.get('code')
  let status=params.get('error')==='access_denied'?'cancelado':'erro'
  if(!params.has('error') && code && code.length<=2048){
    const client=await serverClient(true)
    if(client){
      const {error}=await client.auth.exchangeCodeForSession(code)
      if(!error) status=''
    }
  }
  if(status) target.searchParams.set('login',status)
  return NextResponse.redirect(target,{status:303,headers:{
    'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'
  }})
}
