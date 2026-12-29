import {measured} from '../auth/measured'
import {cookies} from 'next/headers'
import {createServerClient} from '@supabase/ssr'
import {url,key} from './config'

export async function serverClient(writable=false){
  if(!url || !key) return null
  const jar=await cookies()
  return createServerClient(url,key,{global:{fetch:measured},cookies:{
    getAll:()=>jar.getAll(),
    setAll(items){
      if(writable) for(const {name,value,options} of items) jar.set(name,value,options)
    }
  }})
}

export function origin(){
  const host=process.env.VERCEL_ENV==='production'
    ?process.env.VERCEL_PROJECT_PRODUCTION_URL||process.env.VERCEL_URL:process.env.VERCEL_URL
  return new URL(process.env.SITE_URL || (host?'https://'+host:'http://127.0.0.1:3187')).origin
}
