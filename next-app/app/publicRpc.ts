import {measured} from '../auth/measured'
import {cache} from 'react'
import {url,key} from '../auth/config'
import {fixtures,points,type Year} from './season'
import teams from './teams.json'

export const useRpc=process.env.PROJETA_PUBLIC_RPC==='1'
type Common={version:string;title:string;team:string;season:Year;byline:string}
type Summary=Common & {wins:number;draws:number;is_main:boolean}
type Detail=Common & {creator_id:string|null;picks:Record<string,keyof typeof points>}
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/
type Published=Detail & Summary & {losses:number}
const missing=Symbol('missing RPC')
async function request<T>(rpc:string,args:object):Promise<T[]|typeof missing|undefined>{
  if(!url||!key)return
  try{
    const response=await measured(url+'/rest/v1/rpc/'+rpc,{method:'POST',cache:'no-store',
      headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify(args),
      signal:AbortSignal.timeout(5000)})
    if(response.status===404&&(await response.json()).code==='PGRST202')return missing
    if(!response.ok)return
    const rows=await response.json()
    if(Array.isArray(rows))return rows
  }catch{return}
}

// Temporary compatibility with installations through 007. Only public views,
// never retry a denied request or turn an unavailable service into an empty list.
const byTeam=cache(async(team:string,season:Year)=>{
  const rows=await request<Omit<Detail,'team'|'season'>>('fc_publications',{p_team:team,p_season:season})
  if(!Array.isArray(rows))return
  return rows.map((p,index):Published=>{
    const picks=Object.values(p.picks)
    const count=(r:string)=>picks.filter(value=>value===r).length
    return {...p,team,season,wins:count('V'),draws:count('E'),losses:count('D'),is_main:index===0}
  })
})
const catalog=cache(async()=>{
  const years=[2027,2026] as const
  const lists=await Promise.all(years.map(async season=>{
    const rows=await request<{team:string;version:string;published_at:string}>('fc_catalog',{p_season:season})
    if(!Array.isArray(rows)||rows.some(row=>!teams[season].includes(row.team)||!uuid.test(row.version)))return
    return rows.map(row=>({...row,season}))
  }))
  if(!lists[0]||!lists[1])return
  return [...lists[0],...lists[1]].sort((a,b)=>b.published_at.localeCompare(a.published_at))
})
async function legacy(rpc:string,args:Record<string,unknown>){
  const offset=Number(args.p_offset)||0
  if(rpc==='fc_team_page')return (await byTeam(String(args.p_team),args.p_season as Year))?.slice(offset,offset+13)
  const index=await catalog()
  if(!index)return
  if(rpc==='fc_public_plan'){
    const entry=index.find(row=>row.version===args.p_version)
    if(!entry)return []
    return (await byTeam(entry.team,entry.season))?.filter(row=>row.version===entry.version)
  }
  if(rpc!=='fc_creator_page')return
  const clubs=Array.from(new Map(index.map(p=>[p.season+'/'+p.team,p])).values())
  const found=new Map<string,Published>()
  for(let i=0;i<clubs.length;i+=4){
    const groups=await Promise.all(clubs.slice(i,i+4).map(p=>byTeam(p.team,p.season)))
    for(const rows of groups){
      if(!rows)return
      for(const row of rows)if(row.creator_id===args.p_creator)found.set(row.version,row)
    }
  }
  return index.flatMap(p=>found.get(p.version)??[]).slice(offset,offset+13)
}
async function read<T extends Common>(rpc:string,args:Record<string,unknown>):Promise<T[]|undefined>{
  const response=await request<T>(rpc,args)
  const data=response===missing?await legacy(rpc,args):response
  if(data?.every(p=>uuid.test(p.version)&&teams[p.season]?.includes(p.team)))return data as T[]
}
export const teamPage=cache(async(team:string,year:Year,page:number)=>{
  const data=await read<Summary & {creator_id:string|null;losses:number}>('fc_team_page',
    {p_team:team,p_season:year,p_offset:(page-1)*12,p_limit:13})
  if(!data || data.some(p=>p.team!==team || p.season!==year ||
    (p.creator_id!==null && !/^[a-f0-9]{64}$/.test(p.creator_id)) ||
    ![p.wins,p.draws,p.losses].every(n=>Number.isInteger(n)&&n>=0) ||
    p.wins+p.draws+p.losses>38)) return undefined
  return data.map(p=>({id:p.version,name:p.title,author:p.byline,creatorId:p.creator_id,
    total:p.wins*3+p.draws,counts:[p.wins,p.draws,p.losses],main:p.is_main}))
})
export const creatorPage=cache(async(id:string,page:number)=>{
  const data=await read<Summary>('fc_creator_page',{p_creator:id,p_offset:(page-1)*12,p_limit:13})
  return data?.map(p=>({id:p.version,name:p.title,author:p.byline,team:p.team,year:p.season,
    total:p.wins*3+p.draws,main:p.is_main}))
})
export const publicPlan=cache(async(id:string)=>{
  if(!uuid.test(id)) return null
  const data=await read<Detail>('fc_public_plan',{p_version:id})
  if(!data) return undefined
  const p=data[0]
  if(!p || p.version!==id) return null
  let total=0
  const rows=(await fixtures(p.season,p.team)).map(g=>{
    const delta=points[p.picks[g.key]]
    total+=delta??0
    return {round:g.round,opponent:g.opponent,points:delta,total}
  })
  return {id,name:p.title,author:p.byline,creatorId:p.creator_id,team:p.team,year:p.season,rows,total}
})
