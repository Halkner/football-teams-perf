import 'server-only'
import {cache} from 'react'
import {unstable_cache} from 'next/cache'
import {url,key} from '../auth/config'
import teams from './teams.json'
import type {Game,Year} from './season'

export type Calendar=Record<Year,{updatedAt:string|null;games:Game[]}>
const load=unstable_cache(async()=>{
  const response=await fetch(url+'/rest/v1/rpc/fc_calendar',{
    headers:{apikey:key!},signal:AbortSignal.timeout(3500),cache:'no-store'
  })
  if(response.status===404)return null
  if(!response.ok)throw Error('Calendário HTTP '+response.status)
  const data:Calendar=await response.json()
  for(const year of [2026,2027] as const){
    const games=data[year].games
    if(games.length!==380||new Set(games.map(g=>g.home+'/'+g.away)).size!==380||
      games.some(g=>g.home===g.away||!teams[year].includes(g.home)||!teams[year].includes(g.away)||
        !Number.isInteger(g.round)||g.round<1||g.round>38||
        (g.utc!==null&&!Number.isFinite(Date.parse(g.utc)))||
        (g.score!==null&&(g.score.length!==2||!g.score.every(Number.isInteger)))))
      throw Error('Calendário incompleto')
  }
  return data
},['fc-calendar-v1',url??'local'],{revalidate:300})

export const calendar=cache(async()=>{
  if(!url||!key)return null
  try{return await load()}catch(error){
    console.warn('Usando calendário local:',error instanceof Error?error.message:'falha de leitura')
    return null
  }
})
