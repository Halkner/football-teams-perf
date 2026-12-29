'use server'
import {headers} from 'next/headers'
import {revalidatePath} from 'next/cache'
import {origin,serverClient} from '../../auth/server'
import teams from '../teams.json'

type Command='add'|'remove'|'prefer'|'pin'|'publish'|'unpublish'|'list'
type Input={id?:string|null;email?:string;name?:string;year?:2026|2027;team?:string;previous?:string|null}
const uuid=(id:unknown)=>typeof id==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)
type Result={error?:string;version?:string|null;staff?:{uid:string;byline:string;email:string;preferred:boolean}[];plans?:{version:string;title:string;byline:string;pinned:boolean}[]}
export async function manage(command:Command,input:Input):Promise<Result>{
  const denied={error:'Acesso indisponível. Confira sua sessão e permissões.'}
  if((await headers()).get('origin')!==origin()) return denied
  const client=await serverClient(true)
  if(!client || !(await client.auth.getUser()).data.user) return denied
  const role=(await client.rpc('fc_role')).data
  if(role!=='admin' && !(role==='creator' && ['publish','unpublish'].includes(command))) return denied
  const {id,year,team,previous}=input
  if(command==='list'||command==='pin'){
    if(!year||!team||!teams[year]?.includes(team)) return denied
    if(command==='list'){
      const [staff,plans]=await Promise.all([client.rpc('fc_staff_list'),client.rpc('fc_publications',{p_season:year,p_team:team})])
      if(staff.error||plans.error) return {error:'Falha ao consultar a administração.'}
      return {staff:staff.data,plans:plans.data}
    }
  }
  let result
  if(command==='add'){
    const email=input.email?.trim(),name=input.name?.trim()
    if(!email||!name||name.length>80||email.length>254||!/^\S+@\S+\.\S+$/.test(email)) return {error:'Confira o nome e o e-mail.'}
    result=await client.rpc('fc_add_creator',{p_email:email,p_byline:name})
  }else if(command==='prefer'&&(id===null||uuid(id))) result=await client.rpc('fc_prefer',{p_user:id})
  else if(command==='remove'&&uuid(id)) result=await client.rpc('fc_remove_creator',{p_user:id})
  else if(command==='pin'&&(id===null||uuid(id))&&(previous===null||uuid(previous)))
    result=await client.rpc('fc_pin',{p_team:team,p_season:year,p_version:id,p_previous:previous})
  else if(command==='publish'&&uuid(id)) result=await client.rpc('fc_publish',{p_source:id})
  else if(command==='unpublish'&&uuid(id)) result=await client.rpc('fc_unpublish',{p_version:id})
  else return denied
  if(result.error) return {error:result.error.code==='42501'?denied.error:'Não foi possível concluir. Atualize a página e confira os dados.'}
  revalidatePath('/','layout')
  return {version:command==='publish'?result.data:null}
}
