'use client'
import {createBrowserClient} from '@supabase/ssr'
import {url,key} from './config'

export function browserClient(){
  return url && key ? createBrowserClient(url,key,{auth:{detectSessionInUrl:false}}) : null
}
