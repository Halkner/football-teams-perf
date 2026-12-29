'use server'
import {serverClient} from '../auth/server'
import {publication,publications} from './publication'
import {useRpc} from './publicRpc'
import {fixtures,points,type Year} from './season'
import teams from './teams.json'

export type Option={id:string;title:string;byline:string|null;team:string;personal:boolean}
export async function choices(year:Year,page:number):Promise<Option[]|null>{
  if((year!==2026 && year!==2027)||!Number.isInteger(page)||page<0||page>10000) return null
  if(!useRpc) return (await publications())?.filter(p=>p.year===year).map(p=>({
    id:p.id,title:p.name,team:p.team,byline:p.author,personal:false
  }))??null
  const client=await serverClient()
  if(!client) return null
  const {data,error}=await client.rpc('fc_comparison_page',{p_season:year,p_offset:page*30})
  return error?null:data
}

export async function comparison(year:Year,id:string,personal:boolean){
  if((year!==2026&&year!==2027)||typeof id!=='string'||id.length>36) return null
  if(!personal){
    const plan=await publication(id)
    if(plan?.year!==year) return null
    return {label:plan.team+' · '+plan.author+' · '+plan.name,rows:plan.rows}
  }
  const client=await serverClient()
  const user=client && (await client.auth.getUser()).data.user
  if(!client||!user||!/^[a-f0-9-]{36}$/.test(id)) return null
  const {data}=await client.from('projections').select('team,season,name,predictions(opponent,venue,result)')
    .eq('user_id',user.id).eq('id',id).eq('season',year).maybeSingle()
  if(!data||data.season!==year||!teams[year].includes(data.team)) return null
  const picks=new Map<string,keyof typeof points>()
  for(const p of data.predictions) picks.set(p.opponent+'/'+p.venue,p.result)
  let total=0
  const rows=(await fixtures(year,data.team)).map(g=>{
    const result=picks.get(g.key)
    total+=result?points[result]:0
    return {round:g.round,opponent:g.opponent,total,points:result?points[result]:undefined}
  })
  return {label:data.team+' · Minha · '+data.name,rows}
}
